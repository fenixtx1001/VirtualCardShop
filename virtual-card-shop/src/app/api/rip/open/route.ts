// src/app/api/rip/open/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/current-user";
import { syncPrestigeProgressForProductSets } from "@/lib/prestige";
import {
  buildSetPrestigeSnapshot,
  isNeededForNextPrestige,
  type SetPrestigeSnapshot,
} from "@/lib/prestige-pack-progress";
import { openedPackCostBasisCents } from "@/lib/analytics-math";
import { syncDailyPortfolioSnapshot, trySyncPackPortfolioDelta } from "@/lib/portfolio";
import { bookValueToCents } from "@/lib/grading";
import { collectorQuantity, readyQuantity } from "@/lib/collection-quantity";
import { serverTimingHeader } from "@/lib/performance-timing";

import { hasWeightedBase, pickWeightedBase } from "@/lib/base-collation";
import { NINTENDO_PRODUCT_ID, nintendoScratchSlots } from "@/lib/nintendo-collation";

import { EX_CENTURY_1999, exCenturyMiddle, exCenturyPick } from "@/lib/ex-century-1999";

import { CONTENDERS_2000, contendersSlots, contendersPick, contendersWeight } from "@/lib/contenders-2000";

import { TOPPS_2001, rollTopps2001HobbyPack, topps2001Eligible } from "@/lib/topps-2001";

import { DONRUSS_PREFERRED_1997, validatePreferredSets, preferredPools, drawPreferredTin } from "@/lib/donruss-preferred-1997";

type Body = { productId?: string };

const RAW_GRADE = 0;

function pickUnique<T>(arr: T[], n: number) {
  if (n <= 0) return [];
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(n, copy.length));
}

function addToQtyMap(map: Map<number, number>, cardId: number, quantity: number) {
  map.set(cardId, (map.get(cardId) ?? 0) + quantity);
}

type PulledCard = {
  id: number;
  productSetId: string | null;
  cardNumber: string;
  player: string;
  team: string | null;
  subset: string | null;
  variant: string | null;
  frontImageUrl: string | null;
  backImageUrl: string | null;
  bookValue: number;
  productSet: {
    id: string;
    name: string | null;
    isBase: boolean;
    oddsPerPack: number | null;
  } | null;
};

type EnrichedCard = {
  id: number;
  productSetId: string | null;
  productSetName: string | null;
  productSetOddsPerPack: number | null;
  cardNumber: string;
  player: string;
  team: string | null;
  subset: string | null;
  variant: string | null;
  frontImageUrl: string | null;
  backImageUrl: string | null;
  isInsert: boolean;
  bookValue: number;
  ownedBefore: number;
  ownedAfter: number;
  collectionAfter: number;
  auctionAfter: number;
  gradingAfter: number;
  rawReadyAfter: number;
  ripBoxId: number | null;

  prestigeTargetLevel: number | null;
  isNeededForNextPrestige: boolean;
  hitNextPrestigeWithThisCard: boolean;
};

export async function POST(req: Request) {
  const startedAt = Date.now();
  try {
    const body = (await req.json().catch(() => ({}))) as Body;
    const productId = (body.productId ?? "").trim();

    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const user = await requireUser();

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { productSets: true },
    });

    if (!product) {
      return NextResponse.json({ error: `Product not found: ${productId}` }, { status: 404 });
    }

    const cardsPerPack = product.cardsPerPack ?? 15;
    const packPriceCents = product.packPriceCents ?? 0;

    const baseSets = product.productSets.filter((ps) => ps.isBase);
    if (baseSets.length === 0) {
      return NextResponse.json(
        { error: "No Base ProductSet found for this product." },
        { status: 400 }
      );
    }

    const baseSetIds = baseSets.map((s) => s.id);

    const insertSets = product.productSets.filter(
      (ps) => !ps.isBase && ps.oddsPerPack && ps.oddsPerPack > 0
    );

    const result = await prisma.$transaction(async (tx) => {
      const inv = await tx.sealedInventory.findUnique({
        where: { userId_productId: { userId: user.id, productId } },
      });

      if (!inv || inv.packsOwned <= 0) {
        throw new Error("You do not own any packs of this product.");
      }

      const openRipBoxes = await tx.ripBox.findMany({
        where: {
          userId: user.id,
          productId,
          isClosed: false,
        },
        select: {
          id: true,
          packsPurchased: true,
          packsOpened: true,
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });

      const trackedPacksRemaining = openRipBoxes.reduce((sum, box) => {
        return sum + Math.max(0, box.packsPurchased - box.packsOpened);
      }, 0);

      const loosePacksBefore = Math.max(0, inv.packsOwned - trackedPacksRemaining);
      const ripBoxForThisPack =
        loosePacksBefore > 0
          ? null
          : openRipBoxes.find((box) => box.packsOpened < box.packsPurchased) ?? null;

      const openedPackBasis = openedPackCostBasisCents(
        inv.costBasisCents,
        inv.packsOwned
      );

      await tx.sealedInventory.update({
        where: { userId_productId: { userId: user.id, productId } },
        data: {
          packsOwned: { decrement: 1 },
          costBasisCents: { decrement: openedPackBasis },
        },
      });

      const fixedPreferred1997 = productId === DONRUSS_PREFERRED_1997;
      if (fixedPreferred1997) validatePreferredSets(product.productSets, cardsPerPack);

      const fixedNintendo = productId === NINTENDO_PRODUCT_ID;
      const insertsToPull: { setId: string; count: number }[] = fixedNintendo ? nintendoScratchSlots(product.productSets, cardsPerPack) : [];

      const fixedSPAuthentic1998 = productId === "1998_SP_Authentic_Football";
      const spAutoIds = ["Players_Ink_Green", "Players_Ink_Silver", "Players_Ink_Gold"].map(s => productId + "_" + s);
      if (fixedSPAuthentic1998) {
        if (cardsPerPack !== 5 || spAutoIds.some(id => !insertSets.some(s => s.id === id))) throw new Error("SP Authentic autograph pools missing");
        if (Math.random() < 1 / 23) {
          const finish = Math.random();
          const index = finish < .90 ? 0 : finish < .97 ? 1 : 2;
          insertsToPull.push({setId: spAutoIds[index], count: 1});
        }
      }
      const fixedEXCentury1999 = productId === EX_CENTURY_1999;
      const exMiddle = fixedEXCentury1999 ? exCenturyMiddle(insertSets) : null;
      if (exMiddle?.setId) insertsToPull.push({setId:exMiddle.setId,count:1});
      const fixedContenders2000 = productId === CONTENDERS_2000;
      const contenders = fixedContenders2000 ? contendersSlots(insertSets) : null;
      if (contenders) for(const setId of contenders.insertIds) insertsToPull.push({setId,count:1});
      const topps2001 = productId === TOPPS_2001
        ? rollTopps2001HobbyPack(product.productSets, cardsPerPack)
        : null;
      if (topps2001) insertsToPull.push(...topps2001.inserts);
      const fixedSPxHockey1996 = productId === "1996_97_Upper_Deck_SPx_Hockey";
      if (fixedSPxHockey1996) {
        const expected = [
          ["Gold", 7], ["Holoview_Heroes", 24], ["Great_Futures", 75],
          ["Gretzky_Tribute", 95], ["Gretzky_Tribute_Autograph", 1297],
        ] as const;
        if (cardsPerPack !== 1 || baseSets.length !== 1 ||
            baseSets[0].id !== productId + "_Base" || insertSets.length !== expected.length ||
            expected.some(([key, odds]) => !insertSets.some(s =>
              s.id === productId + "_" + key && s.oddsPerPack === odds))) {
          throw new Error("1996-97 SPx Hockey one-card pool configuration invalid.");
        }
        // A single categorical roll preserves every published pool probability.
        // The remaining probability is the base card, never an extra slot.
        let r = Math.random();
        for (const [key, odds] of expected) {
          r -= 1 / odds;
          if (r < 0) {
            insertsToPull.push({setId: productId + "_" + key, count: 1});
            break;
          }
        }
      }
      for (const s of fixedNintendo || fixedEXCentury1999 || fixedContenders2000 || topps2001 || fixedPreferred1997 || fixedSPxHockey1996 ? [] : insertSets) {
        if (fixedSPAuthentic1998 && spAutoIds.includes(s.id)) continue;
        const n = s.oddsPerPack ?? 0;
        if (n > 0) {
          const hit = Math.floor(Math.random() * n) === 0;
          if (hit) insertsToPull.push({ setId: s.id, count: 1 });
        }
      }

      // The unified Pokémon TV catalog has nine independently rolled insert families.
      // Never return more than eight cards; retain guaranteed and rarer hits first.
      if (productId === "1999_Topps_Pokemon_TV_Animation_Edition_Series_1" &&
          insertsToPull.length > cardsPerPack) {
        const oddsBySet = new Map(insertSets.map(s => [s.id, s.oddsPerPack ?? 1]));
        insertsToPull.sort((a, b) => {
          const oa = oddsBySet.get(a.setId) ?? 1;
          const ob = oddsBySet.get(b.setId) ?? 1;
          return oa === 1 ? (ob === 1 ? 0 : -1) : ob === 1 ? 1 : ob - oa;
        });
        insertsToPull.splice(cardsPerPack);
      }

      // Keep the five-card limit even on exceptionally rare simultaneous hits.
      if (fixedSPAuthentic1998 && insertsToPull.length > cardsPerPack) {
        const ordinary = insertsToPull.findIndex(x=>x.setId === productId+"_Maximum_Impact");
        if (ordinary < 0) throw new Error("SP Authentic unexpected insert overflow");
        insertsToPull.splice(ordinary, 1);
      }
      const totalInserts = insertsToPull.reduce((a, b) => a + b.count, 0);
      const baseNeeded = Math.max(0, cardsPerPack - totalInserts);

      const baseQueryIds = fixedPreferred1997 ? product.productSets.map((set) => set.id) : baseSetIds;
      const packCards = await tx.card.findMany({
        where: { productSetId: { in: baseQueryIds } },
        select: {
          id: true,
          productSetId: true,
          cardNumber: true,
          player: true,
          team: true,
          subset: true,
          variant: true,
          frontImageUrl: true,
          backImageUrl: true,
          bookValue: true,
          productSet: {
            select: {
              id: true,
              name: true,
              isBase: true,
              oddsPerPack: true,
            },
          },
        },
      });

      const preferred = fixedPreferred1997 ? drawPreferredTin(preferredPools(packCards)) : null;
      const allBaseCards = preferred ? preferred.base : packCards;
      const baseCards = topps2001
        ? allBaseCards.filter((card) => topps2001Eligible(card, topps2001.series))
        : allBaseCards;
      if (topps2001 && baseCards.length !== (topps2001.series === 1 ? 405 : 385)) {
        throw new Error("2001 Topps base pool is incomplete for the selected series.");
      }

      if (!preferred && baseCards.length < baseNeeded) {
        throw new Error(
          `Not enough base cards to build a pack. Need ${baseNeeded}, found ${baseCards.length}.`
        );
      }

      const chooseBase = (pool: PulledCard[], count: number) => hasWeightedBase(productId) ? pickWeightedBase(productId, pool, count) : pickUnique(pool, count);
      // 1993-94 Finest uses a single jumbo VCS SKU; preserve its two division slots.
      // A Refractor replaces one ordinary base card (documented VCS estimate).
      const fixedFinest1993 = productId === "1993-94_Finest_Base_Basketball";
      const finestDivision = (card: PulledCard) => {
        const n = Number(card.cardNumber);
        return Number.isInteger(n) && n >= 90 && n <= 129;
      };
      if (fixedFinest1993 && (cardsPerPack !== 14 || baseNeeded < 2 ||
          baseCards.filter(finestDivision).length !== 40 ||
          baseCards.length !== 220)) {
        throw new Error("1993-94 Finest jumbo pool configuration invalid.");
      }
      const exRegular = fixedEXCentury1999 ? baseCards.filter(c=>Number(c.cardNumber)>=1 && Number(c.cardNumber)<=90 && c.subset==="Regular") : [];
      const exProspects = fixedEXCentury1999 ? baseCards.filter(c=>Number(c.cardNumber)>=91 && Number(c.cardNumber)<=120 && c.subset==="Prospects") : [];
      if (fixedEXCentury1999 && (cardsPerPack!==3 || baseCards.length!==120 || exRegular.length!==90 || exProspects.length!==30 || !exMiddle)) throw new Error("E-X Century base pool invalid");
      const contendersRegular= fixedContenders2000 ? baseCards.filter(c=>c.subset==="Regular"&&contendersWeight(c)>0):[];
      const contendersGroup= contenders?.baseGroup ? baseCards.filter(c=>c.subset===contenders.baseGroup&&contendersWeight(c)>0):[];
      if(fixedContenders2000&&(cardsPerPack!==5||baseCards.length!==197||contendersRegular.length!==100||!contenders||(contenders.baseGroup&&!contendersGroup.length)))throw new Error("Contenders base pool invalid");
      const chosenBase = preferred ? preferred.base : fixedContenders2000
        ? [...pickUnique(contendersRegular,baseNeeded-(contenders?.baseGroup?1:0)),...pickUnique(contendersGroup,contenders?.baseGroup?1:0)]
        : fixedEXCentury1999
        ? [...pickUnique(exRegular, baseNeeded-(exMiddle?.prospect?1:0)),...pickUnique(exProspects,exMiddle?.prospect?1:0)]
        : fixedFinest1993
        ? [...pickUnique(baseCards.filter(card => !finestDivision(card)), baseNeeded - 2),
           ...pickUnique(baseCards.filter(finestDivision), 2)]
        : chooseBase(baseCards, baseNeeded);

      const chosenInserts: PulledCard[] = preferred?.inserts ?? [];

      for (const ins of insertsToPull) {
        const insertCards = await tx.card.findMany({
          where: { productSetId: ins.setId },
          select: {
            id: true,
            productSetId: true,
            cardNumber: true,
            player: true,
            team: true,
            subset: true,
            variant: true,
            frontImageUrl: true,
            backImageUrl: true,
            bookValue: true,
            productSet: {
              select: {
                id: true,
                name: true,
                isBase: true,
                oddsPerPack: true,
              },
            },
          },
        });

        const pool = topps2001
          ? insertCards.filter((card) => topps2001Eligible(card, topps2001.series))
          : insertCards;
        if (topps2001 && !pool.length) {
          throw new Error("2001 Topps insert pool is empty for the selected series.");
        }
        if (pool.length === 0) continue;

        const taken = new Set<number>([...chosenBase, ...chosenInserts].map((c) => c.id));
        const filtered = pool.filter((c) => !taken.has(c.id));
        if (filtered.length === 0) continue;

        const pick = fixedContenders2000 ? contendersPick(filtered) : fixedEXCentury1999 ? exCenturyPick(ins.setId,filtered) : pickUnique(filtered, 1)[0];
        if (pick && fixedSPAuthentic1998 && spAutoIds.includes(ins.setId) && pick.cardNumber === "AW") {
          // The known AW-X exchange voucher substitutes for Wadsworth signed fulfillment.
          const voucher = await tx.card.findFirst({where:{productSetId:productId+"_Players_Ink_Redemption",cardNumber:"AW-X"},select:{id:true,productSetId:true,cardNumber:true,player:true,team:true,subset:true,variant:true,frontImageUrl:true,backImageUrl:true,bookValue:true,productSet:{select:{id:true,name:true,isBase:true,oddsPerPack:true}}}});
          if (!voucher) throw new Error("SP Authentic AW-X voucher missing");
          chosenInserts.push(voucher);
        } else if (pick) chosenInserts.push(pick);
      }

      const pulled: PulledCard[] = fixedEXCentury1999 && chosenInserts.length===1
        ? [chosenBase[0],chosenInserts[0],chosenBase[1]]
        : fixedEXCentury1999 && exMiddle?.prospect
          ? [chosenBase[0],chosenBase[2],chosenBase[1]]
          : [...chosenBase, ...chosenInserts];
      if (topps2001 && (pulled.length !== cardsPerPack ||
          chosenInserts.length !== topps2001.inserts.length ||
          new Set(pulled.map((card) => card.id)).size !== cardsPerPack ||
          pulled.some((card) => !topps2001Eligible(card, topps2001.series)))) {
        throw new Error("2001 Topps pack collation failed.");
      }

      if (fixedEXCentury1999 && (pulled.length!==3 || new Set(pulled.map(c=>c.id)).size!==3 ||
          chosenInserts.length!==(exMiddle?.setId?1:0) ||
          chosenBase.filter(c=>c.subset==="Prospects").length!==(exMiddle?.prospect?1:0) ||
          chosenBase.filter(c=>c.subset==="Regular").length!==2+(exMiddle?.prospect||exMiddle?.setId?0:1)))
        throw new Error("E-X Century three-card collation failed");

      if(fixedContenders2000&&(pulled.length!==5||new Set(pulled.map(c=>c.id)).size!==5||pulled.some(c=>contendersWeight(c)<=0)||chosenInserts.length!==contenders?.insertIds.length||chosenBase.filter(c=>c.subset!=="Regular").length!==(contenders?.baseGroup?1:0)))throw new Error("Contenders five-card collation failed");

      if (fixedFinest1993) {
        const mainId = productId + "_Main_Attraction";
        const refId = productId + "_Refractors";
        const refs = chosenInserts.filter(c => c.productSetId === refId).length;
        if (pulled.length !== 14 || chosenBase.filter(finestDivision).length !== 2 ||
            chosenBase.filter(c => !finestDivision(c)).length !== 11 - refs ||
            refs > 1 || chosenInserts.filter(c => c.productSetId === mainId).length !== 1 ||
            chosenInserts.length !== refs + 1 || new Set(pulled.map(c => c.id)).size !== 14) {
          throw new Error("1993-94 Finest jumbo pack collation failed.");
        }
      }

      if (fixedNintendo && (chosenBase.length !== 2 || chosenInserts.length !== 3 || pulled.length !== 5)) {
        throw new Error("Nintendo pack collation failed: incomplete sticker or scratch-off pool.");
      }

      if (pulled.length < cardsPerPack) {
        const taken = new Set<number>(pulled.map((c) => c.id));
        const remainingBase = baseCards.filter((c) => !taken.has(c.id));
        const need = cardsPerPack - pulled.length;
        pulled.push(...chooseBase(remainingBase, need));
      }

      if (fixedSPxHockey1996 && (pulled.length !== 1 ||
          chosenInserts.length !== insertsToPull.length ||
          (insertsToPull.length === 1 && pulled[0].productSetId !== insertsToPull[0].setId) ||
          (insertsToPull.length === 0 && pulled[0].productSetId !== productId + "_Base"))) {
        throw new Error("1996-97 SPx Hockey one-card collation failed.");
      }

      if (fixedSPAuthentic1998 && (pulled.length !== 5 || new Set(pulled.map(c=>c.id)).size !== 5 || pulled.filter(c=>spAutoIds.includes(c.productSetId ?? "") || c.productSetId === productId+"_Players_Ink_Redemption").length > 1 || pulled.some(c=>spAutoIds.includes(c.productSetId ?? "") && c.cardNumber === "AW"))) throw new Error("SP Authentic collation failed");

      const productSetIdsTouched = Array.from(
        new Set(pulled.map((c) => String(c.productSetId ?? "").trim()).filter(Boolean))
      );

      const setSnapshots = new Map<string, SetPrestigeSnapshot>();

      for (const productSetId of productSetIdsTouched) {
        const cardsInSet = await tx.card.findMany({
          where: { productSetId },
          select: { id: true },
          orderBy: { id: "asc" },
        });

        // Snapshot every copy still owned BEFORE this pack, including ones
        // in grading mailers. This is the same effective ownership used for
        // award eligibility by computeProductSetLevel() and Prestige summary.
        const [ownershipsInSet, unrevealedGradingInSet] = await Promise.all([
          tx.cardOwnership.findMany({
            where: {
              userId: user.id,
              quantity: { gt: 0 },
              card: { productSetId },
            },
            select: { cardId: true, quantity: true },
          }),
          tx.gradingOrder.findMany({
            where: {
              userId: user.id,
              quantity: { gt: 0 },
              revealedAt: null,
              card: { productSetId },
            },
            select: { cardId: true, quantity: true },
          }),
        ]);

        setSnapshots.set(
          productSetId,
          buildSetPrestigeSnapshot(cardsInSet, ownershipsInSet, unrevealedGradingInSet)
        );
      }

      const enriched: EnrichedCard[] = [];
      const pulledCountByCardId = new Map<number, number>();

      for (const c of pulled) {
        const previousPulledThisPack = pulledCountByCardId.get(c.id) ?? 0;

        const beforeQtyFromSnapshot =
          c.productSetId && setSnapshots.has(c.productSetId)
            ? (setSnapshots.get(c.productSetId)!.beforeQtyByCardId.get(c.id) ?? 0)
            : 0;

        const ownedBefore = beforeQtyFromSnapshot + previousPulledThisPack;

        const ownership = await tx.cardOwnership.upsert({
          where: {
            userId_cardId_grade: {
              userId: user.id,
              cardId: c.id,
              grade: RAW_GRADE,
            },
          },
          create: {
            userId: user.id,
            cardId: c.id,
            grade: RAW_GRADE,
            quantity: 1,
            gradedAt: null,
          },
          update: {
            quantity: { increment: 1 },
          },
          select: { quantity: true },
        });

        const totalPulledForCardThisPack = previousPulledThisPack + 1;
        pulledCountByCardId.set(c.id, totalPulledForCardThisPack);

        const ownedAfter = beforeQtyFromSnapshot + totalPulledForCardThisPack;
        const isInsert = !(c.productSet?.isBase ?? true);

        enriched.push({
          id: c.id,
          productSetId: c.productSetId,
          productSetName: c.productSet?.name ?? null,
          productSetOddsPerPack: c.productSet?.oddsPerPack ?? null,
          cardNumber: c.cardNumber,
          player: c.player,
          team: c.team,
          subset: c.subset,
          variant: c.variant,
          frontImageUrl: c.frontImageUrl,
          backImageUrl: c.backImageUrl,
          isInsert,
          bookValue: c.bookValue,
          ownedBefore,
          ownedAfter,
          collectionAfter: ownedAfter,
          auctionAfter: 0,
          gradingAfter: 0,
          rawReadyAfter: ownedAfter,
          ripBoxId: ripBoxForThisPack?.id ?? null,
          prestigeTargetLevel: null,
          isNeededForNextPrestige: false,
          hitNextPrestigeWithThisCard: false,
        });

        void ownership.quantity;
      }

      if (ripBoxForThisPack) {
        const quantityByCardId = new Map<number, number>();

        for (const pulledCard of pulled) {
          addToQtyMap(quantityByCardId, pulledCard.id, 1);
        }

        for (const [cardId, quantity] of quantityByCardId.entries()) {
          await tx.ripBoxCard.upsert({
            where: {
              ripBoxId_cardId: {
                ripBoxId: ripBoxForThisPack.id,
                cardId,
              },
            },
            create: {
              ripBoxId: ripBoxForThisPack.id,
              cardId,
              quantity,
            },
            update: {
              quantity: { increment: quantity },
            },
          });
        }

        const packsOpenedAfter = ripBoxForThisPack.packsOpened + 1;

        await tx.ripBox.update({
          where: { id: ripBoxForThisPack.id },
          data: {
            packsOpened: { increment: 1 },
            isClosed: packsOpenedAfter >= ripBoxForThisPack.packsPurchased,
          },
        });
      }

      for (const [productSetId, snapshot] of setSnapshots.entries()) {
        const indicesForSet = enriched
          .map((card, index) => ({ card, index }))
          .filter(({ card }) => card.productSetId === productSetId);

        if (indicesForSet.length === 0) continue;

        const remainingMissing = new Set<number>(snapshot.missingForNextPrestigeBefore);
        let milestoneAssigned = false;

        for (const { card, index } of indicesForSet) {
          const beforeQty = card.ownedBefore;
          const afterQty = card.ownedAfter;
          const target = snapshot.nextPrestigeLevel;

          const thisCardWasNeeded = isNeededForNextPrestige(
            beforeQty,
            afterQty,
            target,
            remainingMissing.has(card.id)
          );

          if (!thisCardWasNeeded) {
            continue;
          }

          enriched[index].prestigeTargetLevel = target;
          enriched[index].isNeededForNextPrestige = true;

          remainingMissing.delete(card.id);

          if (!milestoneAssigned && remainingMissing.size === 0) {
            enriched[index].hitNextPrestigeWithThisCard = true;
            milestoneAssigned = true;
          }
        }
      }

      if (productSetIdsTouched.length > 0) {
        await syncPrestigeProgressForProductSets({
          tx,
          userId: user.id,
          productSetIds: productSetIdsTouched,
        });
      }

      // The pulled cards and consumed sealed cost basis are known exactly.
      // Update the current portfolio snapshot atomically when it is consistent.
      // Fall back to the existing complete valuation if it is not.
      const collectionDeltaCents = pulled.reduce(
        (total, card) => total + bookValueToCents(card.bookValue), 0
      );
      const incremented = await trySyncPackPortfolioDelta(tx, user.id, {
        collectionDeltaCents,
        sealedDeltaCents: -openedPackBasis,
      });
      if (!incremented) await syncDailyPortfolioSnapshot(tx, user.id);

      // Resolve the actual collector-facing quantities after the pack has
      // been opened. Auction reservations are effectively out of possession;
      // pending grading copies still count in the collection.
      const pulledIds = [...new Set(enriched.map(card => card.id))];
      const [ownershipNow, gradingNow] = await Promise.all([
        tx.cardOwnership.findMany({
          where: { userId: user.id, cardId: { in: pulledIds }, quantity: { gt: 0 } },
          select: { cardId: true, grade: true, quantity: true, auctionLockedQuantity: true },
        }),
        tx.gradingOrder.findMany({
          where: {
            userId: user.id, cardId: { in: pulledIds }, quantity: { gt: 0 },
            status: { in: ["PENDING", "READY"] },
          },
          select: { cardId: true, quantity: true },
        }),
      ]);
      const held = new Map<number, number>();
      const listed = new Map<number, number>();
      const rawReady = new Map<number, number>();
      const pending = new Map<number, number>();
      for (const row of ownershipNow) {
        const count = collectorQuantity(row.quantity, row.auctionLockedQuantity);
        held.set(row.cardId, (held.get(row.cardId) ?? 0) + count);
        listed.set(row.cardId, (listed.get(row.cardId) ?? 0) +
          Math.min(row.quantity, row.auctionLockedQuantity));
        if (row.grade === RAW_GRADE) {
          rawReady.set(row.cardId, (rawReady.get(row.cardId) ?? 0) +
            readyQuantity(row.quantity, row.auctionLockedQuantity));
        }
      }
      for (const row of gradingNow) {
        pending.set(row.cardId, (pending.get(row.cardId) ?? 0) + row.quantity);
      }
      for (const row of enriched) {
        row.collectionAfter = (held.get(row.id) ?? 0) + (pending.get(row.id) ?? 0);
        row.auctionAfter = listed.get(row.id) ?? 0;
        row.gradingAfter = pending.get(row.id) ?? 0;
        row.rawReadyAfter = rawReady.get(row.id) ?? 0;
      }

      return {
        cards: enriched,
        ripBoxId: ripBoxForThisPack?.id ?? null,
        usedLoosePack: !ripBoxForThisPack,
      };
    });

    return NextResponse.json({
      ok: true,
      productId,
      packImageUrl: product.packImageUrl ?? null,
      packPriceCents,
      cardsPerPack,
      ripBoxId: result.ripBoxId,
      usedLoosePack: result.usedLoosePack,
      cards: result.cards,
    }, { headers: { "Server-Timing": serverTimingHeader(startedAt, "open_pack") } });
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string };
    const status = err?.status ?? (err?.message === "Unauthorized" ? 401 : 500);
    return NextResponse.json({ error: err?.message ?? "Open pack failed" }, { status });
  }
}