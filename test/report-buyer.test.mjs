import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate,sales,refresh} from '../buyer/core.mjs'
const q={label:'100 Series',year:2007,market:'US',region:'Northeast',miles:165000,condition:'stock / clean / documented',ask:25900}
test('cohort',()=>{const r=evaluate(q);assert.deepEqual([r.count,r.median,r.low,r.high,r.gap],[5,23800,19100,26100,2100]);assert.equal(r.items.length,13)})
for(const diff of [{miles:0},{miles:1000},{condition:'unknown'},{ask:-1},{market:'CA'},{label:'100LC'},{label:'FJ Cruiser'},{year:2008},{year:2006},{region:'Other'},{label:'100 Series 105'},{label:'Toyota 100'}])test(JSON.stringify(diff),()=>assert.equal(evaluate({...q,...diff}).median,undefined))
for(const diff of [{usd:null},{basis:'CAD'},{date:'2026-12-14'},{outcome:'bid'},{vehicle:2},{series:'J105'}])test(JSON.stringify(diff),()=>assert.equal(evaluate(q,[{...sales[0],...diff},...sales.slice(1,5)]).median,undefined))
test('ask never changes median',()=>assert.equal(evaluate({...q,ask:1}).median,23800))
test('events',()=>assert.equal(new Set(['rank','price','gone','sold','text','unknown'].map(refresh)).size,6))

test('conflicting repost blocks both prices',()=>assert.equal(evaluate(q,[...sales,{...sales[0],usd:14000}]).count,4))
test('stable order',()=>assert.equal(evaluate(q,sales.toReversed()).median,23800))
