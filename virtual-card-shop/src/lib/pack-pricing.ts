import { SIGNATURE_1998, SIGNATURE_HITS, SIGNATURE_TOTAL, SIGNATURE_PROOF_ODDS, signatureId, validateSignatureSets } from "./donruss-signature-1998";
import { TOPPS_2001, summarizeTopps2001Hobby, validateTopps2001Sets } from "./topps-2001";
import { CONTENDERS_2000, CONTENDERS_BASE_GROUPS, contendersWeight } from "./contenders-2000";
import { EX_CENTURY_1999, exCenturyWeight } from "./ex-century-1999";
import { DONRUSS_PREFERRED_1997, summarizePreferredTin, validatePreferredSets } from "./donruss-preferred-1997";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { hasWeightedBase, weightedBaseMean } from "./base-collation";
type PricingDb = Pick<Prisma.TransactionClient,"product"|"card">;

export const PACK_EV_TARGET_RATIO = 2;
export const PACK_PRICE_INCREMENT_CENTS = 5;

export type ProductPackPricing = {
  productId: string;
  released: boolean;
  autoPackPricing: boolean;
  cardsPerPack: number;
  avgBaseValue: number;
  expectedInsertsPerPack: number;
  evPerPack: number;
  packPriceCents: number;
  packPriceDollars: number;
  evPerDollar: number | null;
  inserts: Array<{
    productSetId: string;
    oddsPerPack: number;
    pHit: number;
    avgInsertValue: number;
    insertCardCount: number;
  }>;
};

function num(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function automaticPackPriceCents(evPerPack: number) {
  if (!Number.isFinite(evPerPack) || evPerPack <= 0) return 0;

  const exactCents = (evPerPack / PACK_EV_TARGET_RATIO) * 100;

  return Math.max(
    PACK_PRICE_INCREMENT_CENTS,
    Math.round(exactCents / PACK_PRICE_INCREMENT_CENTS) *
      PACK_PRICE_INCREMENT_CENTS
  );
}

export async function calculateProductPackPricing(
  productId: string, db:PricingDb=prisma
): Promise<ProductPackPricing | null> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      released: true,
      autoPackPricing: true,
      cardsPerPack: true,
      packPriceCents: true,
      productSets: {
        select: {
          id: true,
          isBase: true,
          isInsert: true,
          oddsPerPack: true,
        },
      },
    },
  });

  if (!product) return null;

  const setIds = product.productSets.map((set) => set.id);

  const grouped =
    setIds.length > 0
      ? await db.card.groupBy({
          by: ["productSetId"],
          where: {
            productSetId: {
              in: setIds,
            },
          },
          _avg: {
            bookValue: true,
          },
          _count: {
            _all: true,
          },
        })
      : [];

  const stats = new Map<string, { avg: number; count: number }>();

  for (const row of grouped) {
    if (!row.productSetId) continue;

    stats.set(row.productSetId, {
      avg: num(row._avg.bookValue),
      count: num(row._count._all),
    });
  }

  const cardsPerPack =
    typeof product.cardsPerPack === "number" && product.cardsPerPack > 0
      ? product.cardsPerPack
      : 15;

  const baseSets = product.productSets.filter((set) => set.isBase);

  const insertSets = product.productSets.filter(
    (set) => !set.isBase && (set.oddsPerPack ?? 0) > 0
  );

  let baseCount = 0;
  let baseValueTotal = 0;

  for (const baseSet of baseSets) {
    const stat = stats.get(baseSet.id) ?? {
      avg: 0,
      count: 0,
    };

    baseCount += stat.count;
    baseValueTotal += stat.avg * stat.count;
  }

  let avgBaseValue = hasWeightedBase(productId)
    ? weightedBaseMean(productId, await db.card.findMany({where: {productSetId: {in: baseSets.map(s => s.id)}}, select: {cardNumber: true, bookValue: true}}))
    : baseCount > 0 ? baseValueTotal / baseCount : 0;

  let evPerPack = cardsPerPack * avgBaseValue;
  let expectedInsertsPerPack = 0;

  let inserts = insertSets.map((insertSet) => {
    const oddsPerPack = insertSet.oddsPerPack ?? 0;
    const pHit = oddsPerPack > 0 ? 1 / oddsPerPack : 0;

    const stat = stats.get(insertSet.id) ?? {
      avg: 0,
      count: 0,
    };

    const avgInsertValue =
      stat.count > 0 ? stat.avg : avgBaseValue;

    expectedInsertsPerPack += pHit;
    evPerPack += pHit * (avgInsertValue - avgBaseValue);

    return {
      productSetId: insertSet.id,
      oddsPerPack,
      pHit,
      avgInsertValue,
      insertCardCount: stat.count,
    };
  });

  // Match the dedicated 1993-94 Finest jumbo slot collation.
  if (productId === "1993-94_Finest_Base_Basketball" && cardsPerPack === 14) {
    const cards = await db.card.findMany({where:{productSetId:{in:baseSets.map(s=>s.id)}}, select:{cardNumber:true,bookValue:true}});
    const division = cards.filter(c=>Number(c.cardNumber)>=90 && Number(c.cardNumber)<=129);
    const regular = cards.filter(c=>!(Number(c.cardNumber)>=90 && Number(c.cardNumber)<=129));
    const ref = inserts.find(s=>s.productSetId===productId+"_Refractors");
    const main = inserts.find(s=>s.productSetId===productId+"_Main_Attraction");
    if (regular.length===180 && division.length===40 && ref && main) {
      const mean=(a:typeof cards)=>a.reduce((sum,c)=>sum+num(c.bookValue),0)/a.length;
      evPerPack=(11-ref.pHit)*mean(regular)+2*mean(division)+ref.pHit*ref.avgInsertValue+main.avgInsertValue;
    }
  }

  // Match the shared Player's Ink roll, not three independent finish rolls.
  if (productId === "1998_SP_Authentic_Football") {
    const autoIds=["Players_Ink_Green","Players_Ink_Silver","Players_Ink_Gold"].map(k=>productId+"_"+k);
    const voucher=await db.card.findMany({where:{productSetId:productId+"_Players_Ink_Redemption",cardNumber:"AW-X"},select:{bookValue:true}});
    const finishes=await db.card.findMany({where:{productSetId:{in:autoIds}},select:{productSetId:true,cardNumber:true,bookValue:true}});
    if (voucher.length===1) {
      for (const [i,id] of autoIds.entries()) {
        const entry=inserts.find(s=>s.productSetId===id);
        const pool=finishes.filter(c=>c.productSetId===id);
        if (!entry || !pool.length) continue;
        evPerPack-=entry.pHit*(entry.avgInsertValue-avgBaseValue);
        expectedInsertsPerPack-=entry.pHit;
        entry.pHit=[.90,.07,.03][i]/23;
        entry.avgInsertValue=pool.reduce((sum,c)=>sum+num(c.cardNumber==="AW"?voucher[0].bookValue:c.bookValue),0)/pool.length;
        evPerPack+=entry.pHit*(entry.avgInsertValue-avgBaseValue);
        expectedInsertsPerPack+=entry.pHit;
      }
    }
  }

  // The E-X Century middle slot is categorical: 50% prospects, insert
  // probabilities are marginal, and the remaining probability is ordinary base.
  if (productId === EX_CENTURY_1999) {
    const cards=await db.card.findMany({where:{productSetId:{in:setIds}},select:{productSetId:true,cardNumber:true,bookValue:true}});
    const baseIds=new Set(baseSets.map(s=>s.id));
    const regular=cards.filter(c=>c.productSetId&&baseIds.has(c.productSetId)&&Number(c.cardNumber)<=90);
    const prospects=cards.filter(c=>c.productSetId&&baseIds.has(c.productSetId)&&Number(c.cardNumber)>90);
    if(regular.length===90&&prospects.length===30){
      const mean=(pool:typeof cards)=>pool.reduce((sum,c)=>sum+num(c.bookValue),0)/pool.length;
      const ordinary=mean(regular);
      evPerPack=2.5*ordinary+.5*mean(prospects);
      for(const entry of inserts){
        const pool=cards.filter(c=>c.productSetId===entry.productSetId);
        if(!pool.length)continue;
        const total=pool.reduce((sum,c)=>sum+exCenturyWeight(entry.productSetId,c.cardNumber),0);
        entry.avgInsertValue=pool.reduce((sum,c)=>sum+num(c.bookValue)*exCenturyWeight(entry.productSetId,c.cardNumber),0)/total;
        evPerPack+=entry.pHit*(entry.avgInsertValue-ordinary);
      }
    }
  }

  if(productId===CONTENDERS_2000){
    const cards=await db.card.findMany({where:{productSetId:{in:setIds}},select:{productSetId:true,cardNumber:true,subset:true,variant:true,bookValue:true}});
    const baseIds=new Set(baseSets.map(s=>s.id));
    const base=cards.filter(c=>c.productSetId&&baseIds.has(c.productSetId)&&contendersWeight(c)>0);
    const mean=(pool:typeof cards,weighted=false)=>{
      const weight=(c:typeof cards[number])=>weighted?contendersWeight(c):1;
      const total=pool.reduce((sum,c)=>sum+weight(c),0);
      if(!total)throw new Error("Contenders empty pricing pool");
      return pool.reduce((sum,c)=>sum+num(c.bookValue)*weight(c),0)/total;
    };
    const ordinary=mean(base.filter(c=>c.subset==="Regular"));
    evPerPack=cardsPerPack*ordinary;
    for(const g of CONTENDERS_BASE_GROUPS)evPerPack+=g.rate*(mean(base.filter(c=>c.subset===g.name))-ordinary);
    for(const entry of inserts){
      const pool=cards.filter(c=>c.productSetId===entry.productSetId&&contendersWeight(c)>0);
      entry.avgInsertValue=mean(pool,true);
      entry.insertCardCount=pool.length;
      evPerPack+=entry.pHit*(entry.avgInsertValue-ordinary);
    }
  }

  if (productId === TOPPS_2001) {
    validateTopps2001Sets(product.productSets, cardsPerPack);
    const cards = await db.card.findMany({
      where: { productSetId: { in: [...baseSets, ...insertSets].map((set) => set.id) } },
      select: { productSetId: true, cardNumber: true, variant: true, bookValue: true },
    });
    ({ avgBaseValue, evPerPack, expectedInsertsPerPack, inserts } = summarizeTopps2001Hobby(cards));
  }

  if (productId === DONRUSS_PREFERRED_1997) {
    validatePreferredSets(product.productSets, cardsPerPack);
    const cards = await db.card.findMany({
      where: { productSetId: { in: setIds } },
      select: { productSetId: true, cardNumber: true, variant: true, bookValue: true },
    });
    ({ avgBaseValue, evPerPack, expectedInsertsPerPack, inserts } = summarizePreferredTin(cards));
  }

  if (productId === SIGNATURE_1998) {
    validateSignatureSets(product.productSets, cardsPerPack);
    if (baseCount!==140) throw new Error("Signature Series base pricing pool incomplete");
    const proof=inserts.find(s=>s.productSetId===signatureId("Signature_Proofs"));
    if (!proof || proof.insertCardCount!==140) throw new Error("Signature Series proof pricing pool incomplete");
    proof.pHit=1/SIGNATURE_PROOF_ODDS;
    evPerPack=4*avgBaseValue+proof.pHit*(proof.avgInsertValue-avgBaseValue);
    expectedInsertsPerPack=1+proof.pHit;
    for (const h of SIGNATURE_HITS) {
      const entry=inserts.find(s=>s.productSetId===signatureId(h.key));
      if (!entry || entry.insertCardCount!==h.count) throw new Error("Signature Series hit pricing pool incomplete");
      entry.pHit=h.weight/SIGNATURE_TOTAL;
      evPerPack+=entry.pHit*entry.avgInsertValue;
    }
  }

  const packPriceCents = product.autoPackPricing
    ? automaticPackPriceCents(evPerPack)
    : product.packPriceCents ?? 0;

  const packPriceDollars = packPriceCents / 100;

  return {
    productId: product.id,
    released: product.released,
    autoPackPricing: product.autoPackPricing,
    cardsPerPack,
    avgBaseValue,
    expectedInsertsPerPack,
    evPerPack,
    packPriceCents,
    packPriceDollars,
    evPerDollar:
      packPriceDollars > 0
        ? evPerPack / packPriceDollars
        : null,
    inserts,
  };
}

export async function repriceProduct(productId: string, db:PricingDb=prisma) {
  const pricing = await calculateProductPackPricing(productId,db);

  if (!pricing) return null;

  if (pricing.autoPackPricing) {
    await db.product.update({
      where: {
        id: productId,
      },
      data: {
        packPriceCents: pricing.packPriceCents,
      },
    });
  }

  return pricing;
}

export async function repriceProducts(productId?: string) {
  const ids = productId
    ? [{ id: productId }]
    : await prisma.product.findMany({
        select: {
          id: true,
        },
        orderBy: {
          id: "asc",
        },
      });

  const items: ProductPackPricing[] = [];

  for (const row of ids) {
    const pricing = await repriceProduct(row.id);

    if (pricing) {
      items.push(pricing);
    }
  }

  return items;
}  