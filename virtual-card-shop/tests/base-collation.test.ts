import test from "node:test";
import assert from "node:assert/strict";
import { baseWeight, hasWeightedBase, pickWeightedBase, weightedBaseMean } from "../src/lib/base-collation";

const id = "1999_Topps_Baseball";
function suffix(n: number) {
  let s = "";
  while (n) { n--; s = String.fromCharCode(97+n%26)+s; n = Math.floor(n/26); }
  return s;
}
const cards = Array.from({length:463},(_,i)=>i+1).filter(n=>n!==7).flatMap(n=> {
  const count=n===220?70:n===461?66:1;
  return Array.from({length:count},(_,i)=>({cardNumber:String(n)+(count===1?"":suffix(i+1)),bookValue:count===1?1:100}));
});
const sum=(pool:typeof cards)=>pool.reduce((s,c)=>s+baseWeight(id,c.cardNumber),0);
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-10, `${a} != ${b}`);
test("both complete series each have total weight 1",()=>{
  assert.equal(cards.length,596);
  near(sum(cards.filter(c=>parseInt(c.cardNumber)<=242)),1);
  near(sum(cards.filter(c=>parseInt(c.cardNumber)>242)),1);
});
test("home-run families have one normal card's weight per series",()=>{
  near(sum(cards.filter(c=>parseInt(c.cardNumber)===220)),1/241);
  near(sum(cards.filter(c=>parseInt(c.cardNumber)===461)),1/221);
  near(sum(cards.filter(c=>[220,461].includes(parseInt(c.cardNumber))))/sum(cards),(1/241+1/221)/2);
});
test("weighted EV uses the same profile",()=>{
  near(weightedBaseMean(id,cards),1+99*(1/241+1/221)/2);
});
test("unique draws, deterministic boundaries, no mutation",()=>{
  const a=pickWeightedBase(id,cards,11,()=>0);
  assert.equal(a.length,11);
  assert.equal(new Set(a.map(c=>c.cardNumber)).size,11);
  assert.equal(a[0].cardNumber,"1");
  assert.equal(cards.length,596);
  assert.equal(pickWeightedBase(id,cards,1,()=>0.9999999)[0].cardNumber,"463");
});
test("unlisted products preserve uniform probabilities",()=>{
  assert.equal(hasWeightedBase("other"),false);
  assert.equal(baseWeight("other","unusual"),1);
  near(weightedBaseMean("other",[{cardNumber:"1",bookValue:2},{cardNumber:"2",bookValue:4}]),3);
});
test("invalid opted-in base numbers rejected",()=>{
  for (const bad of ["7","0","464","foo"]) assert.throws(()=>baseWeight(id,bad));
});
