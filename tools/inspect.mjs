#!/usr/bin/env node
// Copy this file alongside a BDF edition. No installation or network required.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const help=`Breathmark · BDF 0.3 (also reads 0.1 and 0.2)
Usage: node inspect.mjs FILE (list | --name TEXT | --pattern ID) [--json]
Search a name or alias, then follow a pattern to other versions:
  node inspect.mjs breathmark.json list
  node inspect.mjs breathmark.json --name "Box breathing"`;
const normalize = s=>s.toUpperCase().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/gu,' ');
function lookup(items){
 const map=new Map(items.map(x=>[x.id,x]));
 return id=>{ if(!map.has(id)) throw Error(`Missing record: ${id}`);return map.get(id); };
}
function main(args){
 if(['--help','-h'].includes(args[0])) {console.log(help); return 0;}
 if(args[0]==='--version'){console.log(`BDF 0.3 · ${fileURLToPath(import.meta.url)}`);return 0;}
 const json=args.at(-1)==='--json';if(json) args.pop();
 const [file,op,text]=args;
 if(!(op==='list' && args.length===2 || ['--pattern','--name'].includes(op)&&args.length===3&&normalize(text))){console.error(help);return 2;}
 const path=resolve(file);
 const b=JSON.parse(readFileSync(path,'utf8'));
 if(!['0.1','0.2','0.3'].includes(b.formatVersion)||!['fixture','catalog'].includes(b.mode)) throw Error('Expected BDF 0.1, 0.2 or 0.3 catalog or fixture');
 const technique=lookup(b.techniques),passage=lookup(b.passages),source=lookup(b.sources),pattern=lookup(b.patterns);
 const rows=[];
 for(const rx of b.prescriptions){
   const t=technique(rx.techniqueId),p=passage(rx.passageId),s=source(p.sourceId);
   const patternIds=rx.stages?rx.stages.map(s=>s.patternId):rx.patternId?[rx.patternId]:[];
   patternIds.forEach(pattern);
   const names=t.names.filter(n=>!n.prescriptionId||n.prescriptionId===rx.id).map(n=>n.text);
   if(op==='--pattern'&&!patternIds.includes(text)) continue;
   if(op==='--name'&&!names.some(n=>normalize(n).includes(normalize(text)))) continue;
   rows.push({id:rx.id,techniqueId:t.id,names,lineages:t.lineages,settings:t.settings,patternIds,staged:!!rx.stages,observed:rx.regulation==='observed',notShown:(rx.omissions||[]).map(o=>o.description),locator:p.locator,source:s.title,url:s.url});
 }
 if(!rows.length){console.error(`No matches in ${path}. Try list.`);return 2;}
 if(json) console.log(JSON.stringify(rows));
 else {
  console.log(`${path} · ${b.edition} (${b.mode})`);
  for(const r of rows) console.log(`${r.names.join(' / ')} · ${[...r.lineages,...r.settings].join(', ')} · ${r.id} · ${r.patternIds.length?(r.staged?'stages: ':'')+r.patternIds.map(x=>'--pattern '+x).join(', then '):'no sequence recorded'}${r.notShown.length?' (partial)':''}\n  ${r.source} · ${r.locator} · ${r.url}`);
 }
 return 0;
}
try{process.exitCode=main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
