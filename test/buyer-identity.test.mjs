import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {landCruiserChat} from "../src/land-cruiser.mjs";
const corpus=JSON.parse(readFileSync(new URL("../fixtures/land-cruiser.json", import.meta.url)));
const ask=(label,year=2007)=>landCruiserChat({question:"Was AHC available on a "+year+" US "+label+"?",market:"us",corpus});
for(const label of ["FJ Cruiser","FJ-Cruiser","FJCruiser","LX470","HZJ105","100 series Lexus LX470","100LC","100 LC","LC100 J200","UZJ100 J250","UZJ100 HDJ100","LC100 105 Series","J105"]){
 test("no factory citation for "+label,()=>{
 const a=ask(label);
 assert.ok(["clarification_needed","out_of_scope"].includes(a.status));
 assert.equal(a.citations.length,0);
 });
}
for (const name of ["100 Series","100-series","LC100","LC 100","J100","Land Cruiser 100","UZJ100"]){
 test(name+" respects market/year and chassis granularity",()=>{
 const a=ask(name);
 assert.equal(a.status,"supported");
 assert.equal(a.vehicles[0].seriesId,"J100");
 assert.equal(a.vehicles[0].chassisId,name==="UZJ100"?"UZJ100":undefined);
 assert.equal(ask(name,2024).status,"clarification_needed");
 });
}
