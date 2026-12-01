import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateOddsResearch } from "../src/lib/set-factory-odds-research";

const source="https://baseballcardpedia.com/index.php/1997_Ultra";
test("published pack odds require source and proper rate",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({
    id:"1997_Ultra_Football_blitzkrieg",isBase:false,oddsPerPack:12,
    oddsResearch:{status:"PUBLISHED",sourceUrl:source,
      evidence:"Series One wax source reports 1:6 packs.",packFormat:"Series One hobby wax"},
  }));
  assert.throws(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:6,
    oddsResearch:{status:"PUBLISHED",evidence:"Manufacturer 1:6",packFormat:"Hobby packs"},
  }),/sourceUrl/);
  assert.throws(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:null,
    oddsResearch:{status:"PUBLISHED",sourceUrl:source,evidence:"Manufacturer 1:6",packFormat:"Hobby packs"},
  }),/positive integer/);
});

test("estimated pack odds must explain rationale and format",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:72,
    oddsResearch:{status:"ESTIMATED",evidence:"Separate series one in six packs.",
      estimateMethod:"Series One rate 1:36 and 50% Series One/Two pack mix.",packFormat:"Mixed Series One/Two hobby"},
  }));
  assert.throws(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:72,
    oddsResearch:{status:"ESTIMATED",evidence:"Unconfirmed pack odds",packFormat:"Standard hobby"},
  }),/estimateMethod/);
});

test("promo, mail-in, factory-set and external issues stay out of standard packs",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({
    id:"1997_Ultra_Football_dan_marino_auto",isBase:false,oddsPerPack:null,
    oddsResearch:{status:"EXCLUDED",evidence:"Mail-in autograph, never inside regular wax.",
      packFormat:"No pack: redemption-only"},
  }));
  assert.throws(()=>validateOddsResearch({
    id:"promo",isBase:false,oddsPerPack:1,
    oddsResearch:{status:"EXCLUDED",evidence:"Never a pack-inserted collectible",
      packFormat:"Not in standard packs"},
  }),/oddsPerPack null/);
});

test("base sets do not require insert odds research",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({id:"base",isBase:true,oddsPerPack:null,oddsResearch:null}));
});

test("unreleased audit has unique IDs, positive modeled odds and explicit exclusions",()=>{
  const file=join(process.cwd(),"data/set-factory/odds-research/unreleased-odds-2026-12-01.json");
  const review=JSON.parse(readFileSync(file,"utf8")) as {
    rows:Array<{productSetId:string;oddsPerPack:number|null;classification:string;sourceUrl:string|null;evidence:string}>;
  };
  assert.equal(review.rows.length,363);
  assert.equal(new Set(review.rows.map(r=>r.productSetId)).size,363);
  for(const row of review.rows) {
    assert.ok(row.evidence.length>=8,row.productSetId);
    if(row.classification==="EXCLUDED") {
      assert.equal(row.oddsPerPack,null,row.productSetId);
    } else {
      assert.ok(Number.isSafeInteger(row.oddsPerPack),row.productSetId);
      assert.ok((row.oddsPerPack??0)>=2,row.productSetId+" not one-per-pack"); 
      if(row.classification==="PUBLISHED") {
        assert.ok(row.sourceUrl?.startsWith("http"),row.productSetId);
      }
    }
  }
  assert.equal(review.rows.find(r=>r.productSetId==="2000_Ultra_Football_masterpiece")?.oddsPerPack,5221);
  assert.equal(review.rows.find(r=>r.productSetId==="1992_Pinnacle_Baseball_team_2000")?.classification,"EXCLUDED");
  assert.equal(review.rows.find(r=>r.productSetId==="2002_Topps_Baseball_Draft_Picks")?.classification,"EXCLUDED");
});
