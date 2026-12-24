import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

function sandbox(t,path){
 const cwd=mkdtempSync(join(tmpdir(),'bm-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 copyFileSync('tools/inspect.mjs',join(cwd,'inspect.mjs'));
 copyFileSync(path,join(cwd,'data.json'));
 const invoke=(...args)=>spawnSync(process.execPath,['inspect.mjs',...args],{cwd,encoding:'utf8',env:{}});
 const query=(...args)=>{
  const res=invoke('data.json',...args,'--json');
  assert.equal(res.status,0,res.stderr);return JSON.parse(res.stdout);
 };
 return {cwd,invoke,query};
}
test('offline CLI: both directions, context and version scoping',t=>{
 const {invoke,query,cwd}=sandbox(t,'fixtures/0.3/example.json');
 assert.deepEqual(query('--pattern','pat-four').map(r=>r.id),['rx-a','rx-b','rx-c']);
 assert.equal(query('--name','prana demo').length,3);
 assert.deepEqual(query('--name','Variant C').map(r=>r.id),['rx-c']);
 assert.deepEqual(query('--pattern','pat-sample-hold').map(r=>[r.id,r.staged,r.notShown.length]),[['rx-rounds',true,1]]);
 assert.equal(query('--name','Watching demo')[0].observed,true);
 assert.deepEqual(query('--name','Blank demo')[0].patternIds,[]);
 assert.equal(invoke().status,2);
 assert.equal(invoke('data.json','--pattern','absent').status,2);
 writeFileSync(join(cwd,'data.json'),'{"formatVersion":"9.9"}');
 assert.equal(invoke('data.json','list').status,1);
});
test('catalog: all records round trip with original locators',t=>{
 const file='dist/breathmark.json', data=JSON.parse(readFileSync(file));
 assert.equal(data.mode,'catalog');assert(data.prescriptions.length>=2);
 const {query}=sandbox(t,file);
 for(const rx of data.prescriptions){
  const tech=data.techniques.find(x=>x.id===rx.techniqueId);
  const name=tech.names.find(n=>n.role==='preferred').text;
  const row=query('--name',name).find(x=>x.id===rx.id);
  assert.equal(row.locator,data.passages.find(p=>p.id===rx.passageId).locator);
  for(const id of rx.stages?rx.stages.map(s=>s.patternId):rx.patternId?[rx.patternId]:[]) assert.deepEqual(query('--pattern',id).find(x=>x.id===rx.id),row);
 }
});

for(const v of ['0.1','0.2']) test(`the CLI still reads a ${v} edition`,t=>{
 const {query}=sandbox(t,`fixtures/${v}/example.json`);
 assert.deepEqual(query('--pattern','pat-four').map(r=>r.id),['rx-a','rx-b','rx-c']);
});
