import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv/dist/2020.js';
import formats from 'ajv-formats';
const read = path => JSON.parse(readFileSync(path,'utf8'));
test('BDF example conforms; missing provenance and invented timing fail',()=>{
 const ajv = new Ajv(); formats(ajv);
 const check = ajv.compile(read('format/0.1/bundle.schema.json'));
 const b = read('fixtures/0.1/example.json');
 assert(check(b),ajv.errorsText(check.errors));
 for(const [i,invalid] of read('fixtures/0.1/rejected.json').entries()){
   const bad=structuredClone(b);bad.prescriptions[0]=invalid;
   assert(!check(bad),`invalid prescription ${i}`);
 }
});
