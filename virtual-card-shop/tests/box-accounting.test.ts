import assert from "node:assert/strict";
import test from "node:test";
import { allocateBoxLedger, type BoxSourceLot } from "../src/lib/box-accounting";
import { projectBoxCashOut } from "../src/lib/box-valuation";
import { calculateGradedValueCents } from "../src/lib/grading";

const time = (day: number, hour=0) => new Date(Date.UTC(2026,10,day,hour));
const mkLot = (boxId:number,cardId:number,qty:number,day:number,bookValueCents=200):BoxSourceLot => ({
  id: boxId*10+cardId,ripBoxId:boxId,cardId,quantity:qty,
  bookValueCents,firstPulledAt:time(day),boxCreatedAt:time(day),
});
const get = (result: ReturnType<typeof allocateBoxLedger>,boxId:number,cardId:number) => {
  const entry=result.get(boxId+":"+cardId);
  assert.ok(entry,"missing source lot "+boxId+":"+cardId);
  return entry;
};

test("Rashard Lewis: most recent 1998-99 Brilliants box gets Nov 29 raw shop sale",()=>{
  const result=allocateBoxLedger(
    [mkLot(156,13635,1,8),mkLot(1079,13635,1,14),mkLot(1365,13635,1,29)],
    [{id:2033,cardId:13635,grade:0,quantity:1,salePriceCents:149,
      saleType:"SHOP",createdAt:time(29,1)}],[],
  );
  assert.equal(get(result,1365,13635).soldQuantity,1);
  assert.equal(get(result,1365,13635).realizedCents,149);
  assert.equal(get(result,1365,13635).remainingPulledQuantity,0);
  assert.equal(get(result,156,13635).soldQuantity,0);
  assert.equal(get(result,1079,13635).soldQuantity,0);
});

test("historical sales cannot be assigned to a box acquired afterward",()=>{
  const result=allocateBoxLedger([mkLot(10,1,1,8),mkLot(11,1,1,20)],
    [{id:1,cardId:1,grade:0,quantity:1,salePriceCents:250,
      saleType:"SHOP",createdAt:time(10)}],[]);
  assert.equal(get(result,10,1).realizedCents,250);
  assert.equal(get(result,11,1).realizedCents,0);
});

test("Bryce Drew active auction is RESERVED not sold or cash realized",()=>{
  const result=allocateBoxLedger([mkLot(156,13631,2,8),mkLot(1365,13631,2,29)],[],
    [{id:2007,cardId:13631,grade:0,quantity:1,status:"ACTIVE",createdAt:time(29,1)}]);
  const latest=get(result,1365,13631);
  assert.equal(latest.listedQuantity,1);
  assert.equal(latest.soldQuantity,0);
  assert.equal(latest.realizedCents,0);
  assert.equal(latest.remainingPulledQuantity,2);
  assert.equal(latest.listedValueCents,200);
  assert.equal(latest.availableValueCents,200);
  assert.equal(get(result,156,13631).listedQuantity,0);
});

test("graded VCS 9 sale cannot consume a newer raw card or a VCS 8 slab",()=>{
  const lots=[mkLot(100,77,1,8),mkLot(200,77,1,15),mkLot(300,77,1,29)];
  const grading=[
    {ripBoxId:100,cardId:77,quantity:1,feePaidCents:100,revealed:true,results:[{grade:9,quantity:1}]},
    {ripBoxId:200,cardId:77,quantity:1,feePaidCents:100,revealed:true,results:[{grade:8,quantity:1}]},
  ];
  const result=allocateBoxLedger(lots,[
    {id:3,cardId:77,grade:9,quantity:1,salePriceCents:800,saleType:"SHOP",createdAt:time(29,1)},
  ],[],grading);
  assert.equal(get(result,100,77).soldQuantity,1);
  assert.equal(get(result,100,77).realizedCents,800);
  assert.equal(get(result,200,77).soldQuantity,0);
  assert.equal(get(result,300,77).soldQuantity,0);
});

test("sold auction converts reservation into proceeds only after settlement",()=>{
  const lot=mkLot(19,7,1,8);
  const auction={id:22,cardId:7,grade:0,quantity:1,status:"COLLECTED",
    createdAt:time(10),collectedAt:time(12)};
  const sale={id:23,cardId:7,grade:0,quantity:1,salePriceCents:425,
    saleType:"AUCTION",auctionId:22,createdAt:time(12)};
  const result=allocateBoxLedger([lot],[sale],[auction]);
  assert.equal(get(result,19,7).soldQuantity,1);
  assert.equal(get(result,19,7).realizedCents,425);
  assert.equal(get(result,19,7).listedQuantity,0);
  assert.equal(get(result,19,7).remainingValueCents,0);
});

test("unsold collected auction releases inventory without inventing cash",()=>{
  const result=allocateBoxLedger([mkLot(19,7,1,8)],[],
    [{id:22,cardId:7,grade:0,quantity:1,status:"COLLECTED",
      createdAt:time(10),collectedAt:time(12)}]);
  assert.equal(get(result,19,7).soldQuantity,0);
  assert.equal(get(result,19,7).listedQuantity,0);
  assert.equal(get(result,19,7).availableValueCents,200);
});

test("two-copy sale distributes money and quantities newest box first",()=>{
  const result=allocateBoxLedger([mkLot(10,7,1,8),mkLot(11,7,1,10)],
    [{id:2,cardId:7,grade:0,quantity:2,salePriceCents:333,
      saleType:"SHOP",createdAt:time(29)}],[]);
  assert.equal(get(result,10,7).soldQuantity,1);
  assert.equal(get(result,11,7).soldQuantity,1);
  assert.equal(get(result,10,7).realizedCents + get(result,11,7).realizedCents,333);
});

test("pending grading is held inventory, not a sale, and fee counts once",()=>{
  const result=allocateBoxLedger([mkLot(5,7,1,8)],[],[],
    [{ripBoxId:5,cardId:7,quantity:1,feePaidCents:100,revealed:false,results:[]}]);
  const line=get(result,5,7);
  assert.equal(line.soldQuantity,0);
  assert.equal(line.realizedCents,0);
  assert.equal(line.pendingGradingQuantity,1);
  assert.equal(line.pendingGradingValueCents,200);
  assert.equal(line.feePaidCents,100);
});

test("no box origin for a graded sale means no fabricated source or proceeds",()=>{
  const result=allocateBoxLedger([mkLot(6,7,1,8)],[
    {id:42,cardId:7,grade:10,quantity:1,salePriceCents:2500,saleType:"SHOP",createdAt:time(29)},
  ],[]);
  assert.equal(get(result,6,7).realizedCents,0);
  assert.equal(get(result,6,7).soldQuantity,0);
});


test("a grading reveal replaces the raw card value with its exact VCS graded value",()=>{
  const raw=2000; // hypothetical $20 ungraded card; not any real pending result
  const grade=8;
  const link={ripBoxId:42,cardId:9,quantity:1,feePaidCents:150,
    results:[{grade,quantity:1}]};
  const pending=allocateBoxLedger([mkLot(42,9,1,29,raw)],[],[],[
    {...link,revealed:false},
  ]);
  const revealed=allocateBoxLedger([mkLot(42,9,1,29,raw)],[],[],[
    {...link,revealed:true},
  ]);
  const before=get(pending,42,9);
  const after=get(revealed,42,9);
  const expectedGradedValue=calculateGradedValueCents({
    rawBookValueCents:raw,grade,gradeability:"COMMON",
  });
  assert.equal(before.remainingValueCents,raw);
  assert.equal(before.pendingGradingValueCents,raw);
  assert.equal(after.remainingValueCents,expectedGradedValue);
  assert.equal(after.pendingGradingValueCents,0);
  assert.equal(after.gradedHeldByGrade[grade],1);
  assert.equal(after.feePaidCents,150);
  assert.equal(projectBoxCashOut({
    availableValueCents:0,listedValueCents:0,pendingGradingValueCents:raw,
    realizedCents:0,purchasePriceCents:3500,gradingFeeCents:150,
  }).estimatedRemainingCashCents,Math.round(raw*.7));
  assert.equal(projectBoxCashOut({
    availableValueCents:after.remainingValueCents,listedValueCents:0,pendingGradingValueCents:0,
    realizedCents:0,purchasePriceCents:3500,gradingFeeCents:150,
  }).estimatedRemainingCashCents,Math.round(expectedGradedValue*.7));
});

test("cash-out excludes unsold book premium and counts realized cash exactly once",()=>{
  const input={
    availableValueCents:10000,listedValueCents:4000,pendingGradingValueCents:3000,
    realizedCents:149,purchasePriceCents:5900,gradingFeeCents:450,
  };
  const projected=projectBoxCashOut(input);
  assert.equal(projected.estimatedRemainingCashCents,Math.round(13000*.7+4000*.83));
  assert.equal(projected.estimatedCashPositionCents,projected.estimatedRemainingCashCents+149);
  assert.equal(projected.estimatedCashProfitCents,projected.estimatedCashPositionCents-6350);
  assert.equal(projected.cashStillNeededCents,6201);
});

test("zero unsold and pending cards means only actual cash affects profit",()=>{
  const result=projectBoxCashOut({
    availableValueCents:0,listedValueCents:0,pendingGradingValueCents:0,
    realizedCents:1500,purchasePriceCents:1000,gradingFeeCents:150,
  });
  assert.equal(result.estimatedRemainingCashCents,0);
  assert.equal(result.estimatedCashPositionCents,1500);
  assert.equal(result.estimatedCashProfitCents,350);
});

test("shop-only and auction-only scenarios bound blended current-listing estimate",()=>{
  const result=projectBoxCashOut({
    availableValueCents:10000,listedValueCents:10000,pendingGradingValueCents:0,
    realizedCents:0,purchasePriceCents:12000,gradingFeeCents:0,
  });
  assert.equal(result.shopOnlyRemainingCents,14000);
  assert.equal(result.auctionOnlyRemainingCents,16600);
  assert.equal(result.estimatedRemainingCashCents,15300);
});
