import test from "node:test";
import assert from "node:assert/strict";
import { NINTENDO_PRODUCT_ID, nintendoScratchSlots } from "../src/lib/nintendo-collation";
const keys = ["Super_Mario_Bros","Super_Mario_Bros_2","Legend_of_Zelda","Zelda_II","Punch_Out","Double_Dragon"];
const sets = [{id:NINTENDO_PRODUCT_ID+"_Base",isBase:true,isInsert:false,oddsPerPack:null}, ...keys.map(k=>({id:NINTENDO_PRODUCT_ID+"_"+k+"_Scratch_Offs",isBase:false,isInsert:true,oddsPerPack:2}))];
test("Nintendo always yields three distinct game slots and two sticker slots; each game marginal is one half",()=>{
  const counts = new Map<string,number>();
  let trials=0;
  // Exhaust every possible Fisher-Yates random index sequence (6!).
  for(let a=0;a<6;a++)for(let b=0;b<5;b++)for(let c=0;c<4;c++)for(let d=0;d<3;d++)for(let e=0;e<2;e++){
    const values=[(a+.5)/6,(b+.5)/5,(c+.5)/4,(d+.5)/3,(e+.5)/2];
    const slots=nintendoScratchSlots(sets,5,()=>values.shift()!);
    assert.equal(slots.length,3);
    assert.equal(new Set(slots.map(s=>s.setId)).size,3);
    assert.equal(5-slots.reduce((n,s)=>n+s.count,0),2);
    for(const s of slots)counts.set(s.setId,(counts.get(s.setId)??0)+1);
    trials++;
  }
  assert.equal(trials,720);
  for(const s of sets.slice(1))assert.equal(counts.get(s.id),360);
});
test("Nintendo fails closed for missing games, invalid odds or wrong pack size",()=>{
  assert.throws(()=>nintendoScratchSlots(sets.slice(0,-1),5));
  assert.throws(()=>nintendoScratchSlots(sets,4));
  assert.throws(()=>nintendoScratchSlots(sets.map((s,i)=>i===1?{...s,oddsPerPack:3}:s),5));
});
