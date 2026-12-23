import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const bytes=readFileSync('dist/breathmark.json');
const bundle=JSON.parse(bytes);
async function local(t){
 const server=createServer((req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname;
   const file=resolve('dist','.'+path+(path.endsWith('/')?'index.html':''));
   const type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'}[extname(file)];
   if(type&&file.startsWith(resolve('dist/breathing')+'/')){
    try {const body=readFileSync(file);res.setHeader('Content-Type',type);res.end(body);return;}catch{}
   }
   res.writeHead(404).end();
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 return `http://127.0.0.1:${server.address().port}/breathing/`;
}
test('published edition, routes and sources agree with portable data',async t=>{
 const base=process.env.BM_URL||await local(t);
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:360,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const data=await page.request.get(base+'breathmark.json');assert.equal(data.status(),200);
 assert((await data.body()).equals(bytes),'download must match export');
 assert.equal(bundle.mode,'catalog');
 assert(bundle.techniques.some(t=>t.settings.includes('clinical'))&&bundle.techniques.some(t=>t.lineages.length));
 const check=async path=>{
   assert.equal((await page.goto(base+path)).status(),200,path);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);
   assert.doesNotMatch(await page.locator('body').innerText(),/Sample data|Synthetic A|Prāṇa demo/i);
 };
 await check('');
 for(const tech of bundle.techniques){
   const path=`techniques/${tech.id}/`;
   await check(path);
   const links=await page.locator('a').evaluateAll(items=>items.map(i=>i.href));
   for(const rx of bundle.prescriptions.filter(x=>x.techniqueId===tech.id)){
    const p=bundle.passages.find(x=>x.id===rx.passageId);
    const s=bundle.sources.find(x=>x.id===p.sourceId);
    assert(links.includes(new URL(s.url).href),s.url);
    assert((await page.locator('body').textContent()).includes(p.locator),p.locator);
    for(const link of p.guruLinks||[]) assert(links.includes(link.url),link.url);
    for(const id of rx.stages?rx.stages.map(x=>x.patternId):rx.patternId?[rx.patternId]:[])assert(links.includes(`${base}patterns/${id}/`),rx.id);
   const phases=bundle.patterns.find(x=>x.id===rx.patternId)?.phases||[];
   if(phases.some((q,i)=>i&&q.action===phases[i-1].action))assert(await page.locator('.version-block [data-join]').count()>0,`${rx.id}: repeated action must stay visible`);
   }
 }
 for(const pat of bundle.patterns) await check(`patterns/${pat.id}/`);
 await page.setViewportSize({width:1440,height:960});await check('');
 assert.equal(await page.locator('.card svg.breath-line').count(),bundle.techniques.length,'every technique has a figure');
 const link=page.locator('a.card-title').first();await link.click({timeout:4000});
 assert(page.url().includes('/techniques/'));await page.goBack();assert.equal(page.url(),base);
 assert.deepEqual(errors,[]);
});
