import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import formats from 'ajv-formats';
const read = path => JSON.parse(readFileSync(path,'utf8'));
for(const v of ['0.1','0.2','0.3']) test(`BDF ${v} example conforms; missing provenance and invented timing fail`,()=>{
 const ajv = new Ajv(); formats(ajv);
 const check = ajv.compile(read(`format/${v}/bundle.schema.json`));
 const b = read(`fixtures/${v}/example.json`);
 assert(check(b),ajv.errorsText(check.errors));
 for(const [i,invalid] of read(`fixtures/${v}/rejected.json`).entries()){
   const bad=structuredClone(b);bad.prescriptions[0]=invalid;
   assert(!check(bad),`invalid prescription ${i}`);
 }
});
