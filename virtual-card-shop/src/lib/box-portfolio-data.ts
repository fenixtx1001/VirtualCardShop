import { prisma } from "@/lib/prisma";
import { loadBoxAccounting, loadLotsForBoxCards } from "@/lib/box-accounting-loader";
import { projectBoxCashOut } from "@/lib/box-valuation";
import type { BoxSourceLot } from "@/lib/box-accounting";

// Let PostgreSQL aggregate tens of thousands of unchanged pulls. Replay only
// cards with sale / auction / grading activity (about 10% of source rows).
type Aggregate = {
  boxId: number;
  totalPulledCards: bigint;
  totalPullValueCents: bigint;
  topCardId: number | null;
  topCardQty: number | null;
};
type Adjustment = {
  remainingDiff:number; availableDiff:number; realized:number; listed:number;
  pending:number; fees:number; sold:number; listedQty:number;
};
const cash = (x:unknown) => Math.round(Number(x??0)*100);
const zero=():Adjustment=>({
  remainingDiff:0,availableDiff:0,realized:0,listed:0,pending:0,
  fees:0,sold:0,listedQty:0,
});

export async function getBoxPortfolioRows(userId:string) {
  const [boxes,aggregateRows,sales,auctions,gradings] = await Promise.all([
    prisma.ripBox.findMany({
      where:{userId},orderBy:[{createdAt:"desc"},{id:"desc"}],
      select:{
        id:true,productId:true,purchasePriceCents:true,packsPurchased:true,
        packsOpened:true,isClosed:true,createdAt:true,
        product:{select:{id:true,year:true,brand:true,sport:true,boxImageUrl:true,packImageUrl:true}},
      },
    }),
    prisma.$queryRaw<Aggregate[]>`
      SELECT rbc."ripBoxId" AS "boxId",
             SUM(rbc.quantity)::bigint AS "totalPulledCards",
             COALESCE(SUM(ROUND(c."bookValue"*100)::bigint * rbc.quantity),0)::bigint AS "totalPullValueCents",
             (ARRAY_AGG(c.id ORDER BY c."bookValue" DESC NULLS LAST,c.id))[1] AS "topCardId",
             (ARRAY_AGG(rbc.quantity ORDER BY c."bookValue" DESC NULLS LAST,c.id))[1] AS "topCardQty"
      FROM "RipBoxCard" rbc
      JOIN "RipBox" rb ON rb.id=rbc."ripBoxId"
      JOIN "Card" c ON c.id=rbc."cardId"
      WHERE rb."userId"=${userId}
      GROUP BY rbc."ripBoxId"
    `,
    prisma.cardSaleHistory.findMany({where:{sellerUserId:userId},select:{cardId:true},distinct:["cardId"]}),
    prisma.auction.findMany({where:{sellerUserId:userId},select:{cardId:true},distinct:["cardId"]}),
    prisma.ripBoxGradingOrder.findMany({where:{ripBox:{userId}},select:{cardId:true},distinct:["cardId"]}),
  ]);
  const sums = new Map(aggregateRows.map(x=>[x.boxId,x]));
  const eventIds=[...new Set([...sales,...auctions,...gradings].map(x=>x.cardId))];
  const topIds=[...new Set(aggregateRows.flatMap(x=>x.topCardId == null ? [] : [x.topCardId]))];
  const [topCards,sourceLots] = await Promise.all([
    topIds.length ? prisma.card.findMany({
      where:{id:{in:topIds}},
      select:{id:true,player:true,team:true,cardNumber:true,subset:true,variant:true,bookValue:true,frontImageUrl:true},
    }):Promise.resolve([]),
    eventIds.length ? loadLotsForBoxCards(userId,eventIds) : Promise.resolve([] as BoxSourceLot[]),
  ]);
  const topById=new Map(topCards.map(x=>[x.id,x]));
  const ledger=await loadBoxAccounting(userId,sourceLots,eventIds);
  const diffs=new Map<number,Adjustment>();
  for(const lot of sourceLots) {
    const line=ledger.get(lot.ripBoxId+":"+lot.cardId);
    if(!line)continue;
    const d=diffs.get(lot.ripBoxId)??zero();
    const base=lot.bookValueCents*lot.quantity;
    d.remainingDiff+=line.remainingValueCents-base;
    d.availableDiff+=line.availableValueCents-base;
    d.realized+=line.realizedCents;
    d.listed+=line.listedValueCents;
    d.pending+=line.pendingGradingValueCents;
    d.fees+=line.feePaidCents;
    d.sold+=line.soldQuantity;
    d.listedQty+=line.listedQuantity;
    diffs.set(lot.ripBoxId,d);
  }
  return boxes.map(box=>{
    const a=sums.get(box.id);
    const d=diffs.get(box.id)??zero();
    const pullValue=Number(a?.totalPullValueCents??0);
    const remainingInventoryValueCents=Math.max(0,pullValue+d.remainingDiff);
    const availableValueCents=Math.max(0,pullValue+d.availableDiff);
    const listedValueCents=d.listed;
    const pendingGradingValueCents=d.pending;
    const realizedCents=d.realized;
    const gradingFeeCents=d.fees;
    const totalPositionCents=remainingInventoryValueCents+realizedCents;
    const profitCents=totalPositionCents-box.purchasePriceCents-gradingFeeCents;
    const cashOut=projectBoxCashOut({
      availableValueCents,listedValueCents,pendingGradingValueCents,
      realizedCents,gradingFeeCents,purchasePriceCents:box.purchasePriceCents,
    });
    const topCard=a?.topCardId?topById.get(a.topCardId):null;
    return {
      ...box,
      productName:[box.product.year,box.product.brand,box.product.sport].filter(Boolean).join(" ")||"Product",
      totalPulledCards:Number(a?.totalPulledCards??0),
      totalPullValueCents:pullValue,
      remainingInventoryValueCents,realizedCents,gradingFeeCents,
      listedValueCents,availableValueCents,pendingGradingValueCents,
      soldCards:d.sold,listedCards:d.listedQty,
      totalPositionCents,profitCents,
      roiPct:box.purchasePriceCents>0?100*profitCents/box.purchasePriceCents:null,
      ...cashOut,
      breakEvenCents:Math.max(0,box.purchasePriceCents+gradingFeeCents-totalPositionCents),
      topCard:topCard?{
        id:topCard.id,player:topCard.player,team:topCard.team,cardNumber:topCard.cardNumber,
        subset:topCard.subset,variant:topCard.variant,bookValueCents:cash(topCard.bookValue),
        frontImageUrl:topCard.frontImageUrl,quantity:a?.topCardQty ?? 0,
      }:null,
    };
  });
}
