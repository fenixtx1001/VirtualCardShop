import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { SPACE_JAM,SPACE_JAM_BASE,rollSpaceJamPack,spaceJamEligible,summarizeSpaceJam,validateSpaceJamBaseImages } from "../src/lib/space-jam";
const bundle=JSON.parse(readFileSync("data/set-factory/1996-97-upper-deck-space-jam.bundle.json","utf8"));
const cards=parse(readFileSync("data/set-factory/1996-97-upper-deck-space-jam.cards.csv","utf8"),{columns:true}).map((r:any)=>({productSetId:SPACE_JAM+"_"+r.setKey,cardNumber:r.cardNumber,bookValue:Number(r.bookValue)})) as {productSetId:string;cardNumber:string;bookValue:number}[];
const sets=bundle.productSets.map((s:any)=>({id:s.id,isBase:s.kind==="BASE",isInsert:s.kind==="INSERT",oddsPerPack:s.oddsPerPack}));
test("203 unique priced cards and exact series ranges",()=>{
 assert.equal(cards.length,203);assert.equal(new Set(cards.map(c=>c.productSetId+"/"+c.cardNumber)).size,203);
 assert.ok(cards.every(c=>c.bookValue>0&&Number.isInteger(c.bookValue*4)));
 assert.equal(cards.filter(c=>spaceJamEligible(c,1)).length,113);
 assert.equal(cards.filter(c=>spaceJamEligible(c,2)).length,90);
 assert.ok(cards.every(c=>spaceJamEligible(c,1)!==spaceJamEligible(c,2)));
 assert.equal(spaceJamEligible({productSetId:SPACE_JAM_BASE,cardNumber:"106"},2),false);
 assert.equal(spaceJamEligible({productSetId:SPACE_JAM+"_Promo",cardNumber:"SJ1"},1),false);
 assert.equal(spaceJamEligible({productSetId:SPACE_JAM+"_Scratchers",cardNumber:"SC10"},1),false);
});
test("120,000 virtual packs: exact slots, eligibility, conditional odds and EV",()=>{
 let seed=123456789;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const totals=new Map<string,number>();const formats=new Map<string,number>();const counts=new Map<string,number>();
 let total=0;
 const pick=(pool:typeof cards,n:number)=>{const a=[...pool];const out=[];for(let i=0;i<n;i++)out.push(...a.splice(Math.floor(rnd()*a.length),1));return out;};
 const pools=[undefined,cards.filter(c=>spaceJamEligible(c,1)),cards.filter(c=>spaceJamEligible(c,2))];
 for(let i=0;i<120000;i++){
  const p=rollSpaceJamPack(sets,8,rnd); const pool=pools[p.series]!;
  counts.set(p.name,(counts.get(p.name)??0)+1);
  const n=p.inserts.reduce((s,r)=>s+r.count,0);
  const pulled=[...pick(pool.filter(c=>c.productSetId===SPACE_JAM_BASE),p.cardsPerPack-n),...p.inserts.flatMap(r=>pick(pool.filter(c=>c.productSetId===r.setId),r.count))];
  assert.equal(pulled.length,p.cardsPerPack);assert.ok(pulled.every(c=>spaceJamEligible(c,p.series)));
  assert.equal(new Set(pulled.map(c=>c.productSetId+"/"+c.cardNumber)).size,p.cardsPerPack);
  const guarantee=p.series===1?"Marvins_Flip_Clips":"Cosmic_Showdown_Stick_Ons";
  assert.equal(pulled.filter(c=>c.productSetId===SPACE_JAM+"_"+guarantee).length,p.name.endsWith("Value-Added")?2:1);
  for(const r of p.inserts){const k=p.name+"/"+r.setId;totals.set(k,(totals.get(k)??0)+1);}
  for(const rule of p.rules)formats.set(p.name+"/"+rule.setId,rule.odds);
  total+=pulled.reduce((s,c)=>s+c.bookValue,0);
 }
 for(const [key,odds] of formats){const format=key.split("/")[0],n=counts.get(format)!;const observed=(totals.get(key)??0)/n;assert.ok(Math.abs(observed-1/odds)<Math.max(.005,4*Math.sqrt((1/odds)*(1-1/odds)/n)),key);}
 const expected=summarizeSpaceJam(cards); assert.ok(Math.abs(total/120000-expected.evPerPack)<.15);
 assert.ok(Math.abs(expected.evPerPack-10.34197048611111)<1e-9);
 assert.ok(Math.abs((counts.get("Series 2")??0)/120000-.5)<.01);
});
test("release gate requires each of 105 front/back pairs",()=>{
 const base=cards.filter(c=>c.productSetId===SPACE_JAM_BASE).map(c=>({...c,frontImageUrl:"front"+c.cardNumber,backImageUrl:"back"+c.cardNumber}));
 validateSpaceJamBaseImages(base);
 assert.throws(()=>validateSpaceJamBaseImages(base.slice(0,-1)));
 assert.throws(()=>validateSpaceJamBaseImages(base.map((c,i)=>i===0?{...c,backImageUrl:null}:c)));
 assert.throws(()=>validateSpaceJamBaseImages(base.map((c,i)=>i===0?{...c,backImageUrl:c.frontImageUrl}:c)));
});
