"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AnalyticsTabs from "@/components/analytics/AnalyticsTabs";
import { BOX_CASH_MODEL } from "@/lib/box-valuation";

type BoxRow = {
  id:number;productId:string;productName:string;
  product:{boxImageUrl:string|null;packImageUrl:string|null};
  purchasePriceCents:number;packsPurchased:number;packsOpened:number;
  isClosed:boolean;createdAt:string;totalPulledCards:number;totalPullValueCents:number;
  remainingInventoryValueCents:number;realizedCents:number;gradingFeeCents:number;
  soldCards:number;listedCards:number;cashStillNeededCents:number;
  totalPositionCents:number;profitCents:number;roiPct:number|null;
  estimatedRemainingCashCents:number;estimatedCashPositionCents:number;estimatedCashProfitCents:number;
  topCard:null|{id:number;player:string;bookValueCents:number};
};
type ApiData = {
  ok:boolean;error?:string;
  active:BoxRow[];completed:BoxRow[];
  matchedActive:number;matchedCompleted:number;
  totals:{
    completedBoxes:number;activeBoxes:number;costCents:number;positionCents:number;
    profitCents:number;realizedCents:number;estimatedCashPositionCents:number;
    estimatedCashProfitCents:number;cashRoiPct:number|null;roiPct:number|null;
    profitablePct:number|null;bestBox:null|{id:number;roiPct:number|null};
  };
  productPerformance:Array<{
    productId:string;productName:string;boxes:number;profitCents:number;
    roiPct:number|null;profitablePct:number|null;
  }>;
};
type SortKey="date"|"roi"|"profit"|"position"|"cash"|"cost";
const money=(cents:number)=>(cents/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
const signed=(cents:number)=>(cents>0?"+":"")+money(cents);
const pct=(n:number|null)=>n==null?"—":(n>0?"+":"")+n.toFixed(1)+"%";

function BoxCard({box}:{box:BoxRow}) {
  const progress=box.packsPurchased>0 ? Math.min(100,Math.round(box.packsOpened/box.packsPurchased*100)) : 0;
  const art=box.product.boxImageUrl||box.product.packImageUrl;
  return (
    <Link href={"/analytics/boxes/"+box.id} className="analytics-box-card boxPortfolioCard">
      <div className="analytics-box-art">
        {art?<img src={art} alt="" loading="lazy" decoding="async"/>:<strong>VCS</strong>}
      </div>
      <div className="boxPortfolioCardMain">
        <div className="analytics-box-title">{box.productName}<span className="boxPortfolioId"> #{box.id}</span></div>
        <div className="analytics-box-sub">{box.packsOpened}/{box.packsPurchased} packs
          {box.topCard?" · Top: "+box.topCard.player+" "+money(box.topCard.bookValueCents):""}
        </div>
        <div className="boxPortfolioActivity">
          <span>{box.soldCards} sold</span>
          {box.listedCards>0?<span>{box.listedCards} at auction</span>:null}
          <span>{money(box.realizedCents)} earned</span>
        </div>
        {!box.isClosed?<div className="analytics-progress" role="progressbar" aria-label="Packs opened"
          aria-valuenow={box.packsOpened} aria-valuemin={0} aria-valuemax={box.packsPurchased}>
          <span style={{width:progress+"%"}}/>
        </div>:null}
      </div>
      <div className="analytics-box-metrics">
        <div><div className="analytics-mini-label">Cost</div><div className="analytics-mini-value">{money(box.purchasePriceCents)}</div></div>
        <div><div className="analytics-mini-label">Cash-out est.</div><div className="analytics-mini-value">{money(box.estimatedCashPositionCents)}</div></div>
        <div><div className="analytics-mini-label">Est. cash P/L</div>
          <div className={"analytics-mini-value "+(box.estimatedCashProfitCents>=0?"analytics-positive":"analytics-negative")}>{signed(box.estimatedCashProfitCents)}</div></div>
      </div>
    </Link>
  );
}
function More({onClick,remaining}:{onClick:()=>void;remaining:number}) {
  return <button type="button" className="boxPortfolioMore" onClick={onClick}>Show more · {remaining} remaining</button>;
}

export default function BoxesClient() {
  const [data,setData]=useState<ApiData|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [searchText,setSearchText]=useState("");
  const [sort,setSort]=useState<SortKey>("date");
  const [activeLimit,setActiveLimit]=useState(8);
  const [completedLimit,setCompletedLimit]=useState(12);
  const [showProducts,setShowProducts]=useState(false);

  // One compact snapshot, one database load. Searches, sorting and show-more
  // never repeat the expensive provenance reconstruction.
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      try {
        const response=await fetch("/api/analytics/boxes?all=1",{
          cache:"no-store",signal:controller.signal,
        });
        const json=await response.json() as ApiData;
        if(!response.ok||!json?.ok)throw new Error(json?.error??"Couldn't load boxes.");
        if(!controller.signal.aborted)setData(json);
      } catch(err) {
        if(!controller.signal.aborted)setError(err instanceof Error?err.message:"Couldn't load boxes.");
      } finally {
        if(!controller.signal.aborted)setLoading(false);
      }
    }
    void load();
    return ()=>controller.abort();
  },[]);

  const visible=useMemo(()=>{
    const needle=searchText.trim().toLowerCase();
    const matches=(row:BoxRow)=>!needle ||
      [row.productName,row.productId,String(row.id),"#"+row.id,"box #"+row.id]
        .some(s=>s.toLowerCase().includes(needle));
    const active=(data?.active??[]).filter(matches);
    const completed=(data?.completed??[]).filter(matches).sort((a,b)=>{
      if(sort==="cash")return b.estimatedCashProfitCents-a.estimatedCashProfitCents;
      if(sort==="roi")return (b.roiPct??-Infinity)-(a.roiPct??-Infinity);
      if(sort==="profit")return b.profitCents-a.profitCents;
      if(sort==="position")return b.totalPositionCents-a.totalPositionCents;
      if(sort==="cost")return b.purchasePriceCents-a.purchasePriceCents;
      return new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime();
    });
    return {
      active:active.slice(0,activeLimit),completed:completed.slice(0,completedLimit),
      matchedActive:active.length,matchedCompleted:completed.length,
    };
  },[data,searchText,sort,activeLimit,completedLimit]);

  return (
    <main className="analytics-suite-page boxPortfolioPage">
      <div className="analytics-suite-shell">
        <AnalyticsTabs/>
        <header className="analytics-masthead boxPortfolioHead">
          <div>
            <div className="analytics-eyebrow">Rip performance</div>
            <h1 className="analytics-heading">Box Portfolio</h1>
            <p className="analytics-subtitle">Track cash earned, what remains, and what a sell-out might return.</p>
          </div>
          <Link href="/shop" className="vcs-button vcs-button-primary vcs-button-compact">Buy boxes</Link>
        </header>

        <div className="boxPortfolioControls">
          <label htmlFor="boxPortfolioSearch" className="boxPortfolioSearchLabel">Find a box</label>
          <div className="boxPortfolioInputRow">
            <input id="boxPortfolioSearch" type="search" value={searchText}
              onChange={event=>{setSearchText(event.target.value);setActiveLimit(8);setCompletedLimit(12);}}
              placeholder="Search year, product, sport or box #"
              autoComplete="off"/>
            <label htmlFor="boxPortfolioSort">Sort</label>
            <select id="boxPortfolioSort" value={sort} onChange={event=>{setSort(event.target.value as SortKey);setCompletedLimit(12);}}>
              <option value="date">Newest</option>
              <option value="cash">Cash P/L</option>
              <option value="roi">Book ROI</option>
              <option value="profit">Book profit</option>
              <option value="position">Book position</option>
              <option value="cost">Cost</option>
            </select>
          </div>
        </div>

        {error?<div className="vcs-notice vcs-notice-danger" role="alert">{error}</div>:null}
        {!data && loading ? <div className="vcs-state vcs-state-loading">
          <span className="vcs-state-mark"/><div className="vcs-state-body">
            <div className="vcs-state-title">Loading your boxes…</div>
          </div></div> : data ? (
          <>
            <section className="boxPortfolioHighlights" aria-label="Completed box performance">
              <div><span>Completed</span><strong>{data.totals.completedBoxes.toLocaleString()}</strong></div>
              <div><span>Cash earned</span><strong>{money(data.totals.realizedCents)}</strong></div>
              <div><span>Cash-out estimate</span><strong>{money(data.totals.estimatedCashPositionCents)}</strong></div>
              <div><span>Est. cash profit</span><strong className={data.totals.estimatedCashProfitCents>=0?"analytics-positive":"analytics-negative"}>
                {signed(data.totals.estimatedCashProfitCents)}</strong></div>
            </section>
            <div className="boxPortfolioSubstats">
              <span>Est. cash ROI <b>{pct(data.totals.cashRoiPct)}</b></span>
              <span>Book value <b>{money(data.totals.positionCents)}</b></span>
              <span>Active <b>{data.totals.activeBoxes}</b></span>
              <span>Shop {Math.round(BOX_CASH_MODEL.shopRate*100)}% · Auction {Math.round(BOX_CASH_MODEL.auctionRate*100)}%</span>
            </div>

            <section className="analytics-section analytics-panel analytics-panel-pad">
              <div className="analytics-section-head">
                <div><h2 className="analytics-section-title">Open boxes</h2>
                  <div className="analytics-section-copy">{visible.matchedActive} matching · Continue opening packs or review potential cash-out.</div>
                </div>
              </div>
              <div className="analytics-box-grid">
                {visible.active.map(box=><BoxCard box={box} key={box.id}/>)}
                {!visible.active.length?<div className="analytics-empty">No open boxes match your search.</div>:null}
              </div>
              {visible.matchedActive>visible.active.length?
                <More remaining={visible.matchedActive-visible.active.length} onClick={()=>setActiveLimit(v=>v+12)}/>:null}
            </section>

            <section className="analytics-section analytics-panel analytics-panel-pad">
              <div className="analytics-section-head">
                <div><h2 className="analytics-section-title">Completed boxes</h2>
                  <div className="analytics-section-copy">{visible.matchedCompleted} matching · Cash-out uses shop for unlisted cards and auction rates for listed cards.</div>
                </div>
              </div>
              <div className="analytics-box-grid">
                {visible.completed.map(box=><BoxCard box={box} key={box.id}/>)}
                {!visible.completed.length?<div className="analytics-empty">No completed boxes match your search.</div>:null}
              </div>
              {visible.matchedCompleted>visible.completed.length?
                <More remaining={visible.matchedCompleted-visible.completed.length} onClick={()=>setCompletedLimit(v=>v+12)}/>:null}
            </section>

            <section className="analytics-section analytics-panel boxPortfolioProducts">
              <button type="button" className="boxPortfolioDisclosure" aria-expanded={showProducts}
                onClick={()=>setShowProducts(v=>!v)}>
                Product performance · {data.productPerformance.length} products
                <span aria-hidden="true">{showProducts?"−":"+"}</span>
              </button>
              {showProducts?<div className="analytics-product-list">
                {data.productPerformance.map(product=>(
                  <div className="analytics-product-row" key={product.productId}>
                    <div><div className="analytics-box-title">{product.productName}</div>
                      <div className="analytics-box-sub">{product.boxes} completed box{product.boxes===1?"":"es"}</div></div>
                    <div><div className="analytics-mini-label">Book ROI</div>
                      <div className="analytics-mini-value">{pct(product.roiPct)}</div></div>
                    <div><div className="analytics-mini-label">Profitable by book</div>
                      <div className="analytics-mini-value">{pct(product.profitablePct)}</div></div>
                    <div><div className="analytics-mini-label">Book P/L</div>
                      <div className="analytics-mini-value">{signed(product.profitCents)}</div></div>
                  </div>
                ))}
              </div>:null}
            </section>
            <p className="boxPortfolioDisclosureNote">Cash-out figures are estimates based on historical sale-to-value ratios, not guaranteed buyers or proceeds. Unrevealed grading uses raw value until the grade is known. Purchase and actual grading fees are included in estimated profit.</p>
          </>
        ) : null}
      </div>
    </main>
  );
}
