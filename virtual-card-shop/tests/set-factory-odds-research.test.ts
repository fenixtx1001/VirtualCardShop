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

test("VCS-only pack odds intentionally include real non-pack cards",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({
    id:"1997_Ultra_Football_dan_marino_auto",isBase:false,oddsPerPack:12000,
    oddsResearch:{status:"VCS_ONLY",sourceUrl:source,
      evidence:"Physical mail-in autograph, print run 100.",
      originalDistribution:"Lucky 13 mail-in redemption; never originally pack-inserted.",
      estimateMethod:"Virtual 1:12000 super-rare chase based on 100-copy print run.",
      packFormat:"VCS standard packs (virtual inclusion)"},
  }));
  assert.throws(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:12000,
    oddsResearch:{status:"VCS_ONLY",evidence:"Mail-in redemption card",
      estimateMethod:"Virtual very rare chase card",packFormat:"VCS standard pack"},
  }),/originalDistribution/);
  assert.throws(()=>validateOddsResearch({
    id:"test",isBase:false,oddsPerPack:12000,
    oddsResearch:{status:"VCS_ONLY",evidence:"Mail-in redemption card",
      originalDistribution:"Original redemption-only issue",packFormat:"VCS standard pack"},
  }),/estimateMethod/);
});

test("non-card objects need explicit exclusion reason",()=>{
  assert.doesNotThrow(()=>validateOddsResearch({
    id:"1996_Ultra_Football_dealer_promo_sheet",isBase:false,oddsPerPack:null,
    oddsResearch:{status:"EXCLUDED",evidence:"Three-up promotional display sheet, not single card",
      packFormat:"No standard pack: display sheet",excludedBecause:"NON_CARD"},
  }));
  assert.throws(()=>validateOddsResearch({
    id:"promo",isBase:false,oddsPerPack:1,
    oddsResearch:{status:"EXCLUDED",evidence:"Three-up sheet not single card",
      packFormat:"Not in standard packs",excludedBecause:"NON_CARD"},
  }),/oddsPerPack null/);
  assert.throws(()=>validateOddsResearch({
    id:"promo",isBase:false,oddsPerPack:null,
    oddsResearch:{status:"EXCLUDED",evidence:"Nonstandard distribution only",
      packFormat:"Not in standard packs"},
  }),/excludedBecause/);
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

test("VCS-only supplementary research includes 64 authentic card groups, excludes just three non-card objects",()=>{
  const file=join(process.cwd(),"data/set-factory/odds-research/virtual-nonpack-odds-2026-12-01.json");
  const patch=JSON.parse(readFileSync(file,"utf8")) as {
    rows:Array<{productSetId:string;productId:string;oddsPerPack:number|null;
      classification:string;originalDistribution:string;estimateMethod:string|null;originKind:string;}>;
  };
  const originalFile=join(process.cwd(),"data/set-factory/odds-research/unreleased-odds-2026-12-01.json");
  const original=JSON.parse(readFileSync(originalFile,"utf8")) as {
    rows:Array<{productSetId:string;classification:string;}>;
  };
  const originals=original.rows.filter(x=>x.classification==="EXCLUDED");
  assert.equal(patch.rows.length,67);
  assert.deepEqual(new Set(patch.rows.map(x=>x.productSetId)),new Set(originals.map(x=>x.productSetId)));
  let withOdds=0,notCards=0;
  for(const row of patch.rows){
    assert.ok(row.originalDistribution.length>=8,row.productSetId);
    if(row.classification==="EXCLUDED"){
      notCards++;
      assert.equal(row.oddsPerPack,null,row.productSetId);
      assert.equal(row.originKind,"NON_CARD",row.productSetId);
    }else{
      withOdds++;
      assert.equal(row.classification,"VCS_ONLY",row.productSetId);
      assert.ok(Number.isSafeInteger(row.oddsPerPack),row.productSetId);
      assert.ok((row.oddsPerPack??0)>=2,row.productSetId);
      assert.ok((row.estimateMethod??"").length>=12,row.productSetId);
    }
  }
  assert.equal(withOdds,64);
  assert.equal(notCards,3);
  assert.equal(patch.rows.find(r=>r.productSetId==="1997_Ultra_Football_lucky_13_dan_marino_autograph")?.oddsPerPack,12000);
  assert.equal(patch.rows.find(r=>r.productSetId==="1992_Pinnacle_Baseball_team_2000")?.oddsPerPack,18);
  assert.equal(patch.rows.find(r=>r.productSetId==="2000_Ultra_Football_base_aftermarket")?.oddsPerPack,20000);
});
