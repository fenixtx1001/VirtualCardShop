import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current-user";
import { getBoxPortfolioRows } from "@/lib/box-portfolio-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limit = (value: string | null, fallback: number) => {
  const n = Number(value);
  return value != null && Number.isFinite(n) ? Math.max(1,Math.min(100,Math.floor(n))) : fallback;
};

/**
 * Portfolio calculations remain global, but only the requested box cards are
 * returned. Searching works across both open and completed boxes and the
 * per-section limits avoid rendering hundreds of cards on mobile.
 */
export async function GET(req: Request) {
  try {
    const user=await requireUser();
    const url=new URL(req.url);
    const q=(url.searchParams.get("q")??"").trim().toLowerCase().slice(0,100);
    const activeLimit=limit(url.searchParams.get("activeLimit"),8);
    const completedLimit=limit(url.searchParams.get("completedLimit"),12);
    const sort=url.searchParams.get("sort")??"date";
    const all=url.searchParams.get("all")==="1";

    const rows=await getBoxPortfolioRows(user.id);
    const allCompleted=rows.filter(row=>row.isClosed);
    const allActive=rows.filter(row=>!row.isClosed);

    const totals=allCompleted.reduce((acc,row)=>{
      acc.completedBoxes++;
      acc.costCents+=row.purchasePriceCents;
      acc.positionCents+=row.totalPositionCents;
      acc.profitCents+=row.profitCents;
      acc.realizedCents+=row.realizedCents;
      acc.estimatedCashPositionCents+=row.estimatedCashPositionCents;
      acc.estimatedCashProfitCents+=row.estimatedCashProfitCents;
      acc.gradingFeeCents+=row.gradingFeeCents;
      if(row.profitCents>0)acc.profitableBoxes++;
      return acc;
    },{
      completedBoxes:0,profitableBoxes:0,costCents:0,
      positionCents:0,profitCents:0,realizedCents:0,
      estimatedCashPositionCents:0,estimatedCashProfitCents:0,gradingFeeCents:0,
    });
    const top=allCompleted.reduce<typeof allCompleted[number]|null>(
      (best,row)=>row.roiPct!=null && (!best || (row.roiPct??-Infinity)>(best.roiPct??-Infinity))?row:best,null
    );
    const productMap=new Map<string,{
      productId:string;productName:string;boxes:number;profitableBoxes:number;
      costCents:number;positionCents:number;profitCents:number;
    }>();
    for(const row of allCompleted) {
      const entry=productMap.get(row.productId)??{
        productId:row.productId,productName:row.productName,
        boxes:0,profitableBoxes:0,costCents:0,positionCents:0,profitCents:0,
      };
      entry.boxes++;
      entry.costCents+=row.purchasePriceCents;
      entry.positionCents+=row.totalPositionCents;
      entry.profitCents+=row.profitCents;
      if(row.profitCents>0)entry.profitableBoxes++;
      productMap.set(row.productId,entry);
    }
    const productPerformance=[...productMap.values()].map(item=>({
      ...item,
      roiPct:item.costCents>0?100*item.profitCents/item.costCents:null,
      profitablePct:item.boxes>0?100*item.profitableBoxes/item.boxes:null,
    })).sort((a,b)=>(b.roiPct??-Infinity)-(a.roiPct??-Infinity));

    const search=(row:typeof rows[number])=>
      !q || [String(row.id),"#"+row.id,"box #"+row.id,row.productName,row.productId]
        .some(value=>value.toLowerCase().includes(q));
    const matchingActive=allActive.filter(search);
    const matchingCompleted=allCompleted.filter(search).sort((a,b)=>{
      if(sort==="roi")return (b.roiPct??-Infinity)-(a.roiPct??-Infinity);
      if(sort==="profit")return b.profitCents-a.profitCents;
      if(sort==="cash")return b.estimatedCashProfitCents-a.estimatedCashProfitCents;
      if(sort==="position")return b.totalPositionCents-a.totalPositionCents;
      if(sort==="cost")return b.purchasePriceCents-a.purchasePriceCents;
      return b.createdAt.getTime()-a.createdAt.getTime();
    });

    return NextResponse.json({
      ok:true,
      totals:{
        ...totals,activeBoxes:allActive.length,
        roiPct:totals.costCents>0?100*totals.profitCents/totals.costCents:null,
        cashRoiPct:totals.costCents>0?100*totals.estimatedCashProfitCents/totals.costCents:null,
        profitablePct:totals.completedBoxes>0?100*totals.profitableBoxes/totals.completedBoxes:null,
        bestBox:top?{id:top.id,productName:top.productName,roiPct:top.roiPct,profitCents:top.profitCents}:null,
      },
      active:all?matchingActive:matchingActive.slice(0,activeLimit),
      completed:all?matchingCompleted:matchingCompleted.slice(0,completedLimit),
      matchedActive:matchingActive.length,
      matchedCompleted:matchingCompleted.length,
      productPerformance,
    },{
      headers:{"Cache-Control":"private, no-store"},
    });
  } catch(error:unknown) {
    const message=error instanceof Error?error.message:"Failed to load box analytics";
    return NextResponse.json({ok:false,error:message},
      {status:message==="Unauthorized"?401:500});
  }
}
