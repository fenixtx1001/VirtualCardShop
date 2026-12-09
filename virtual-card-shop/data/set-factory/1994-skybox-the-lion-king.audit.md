# 1994 SkyBox The Lion King Series 1 & 2 — validation hold (2026-12-08)

**NOT AN IMPORTABLE MANIFEST. Do not apply to production until validation gates pass.**
Owner explicitly requires one product and one 170-card base ProductSet; series metadata must control pack eligibility. The provisional research CSV contains 212 unique (setKey, cardNumber) entries, 170 numbered base cards (01–90 Series 1, 91–170 Series 2) and 42 pack-distributed inserts across seven collector-facing families. Titles cross-reconciled with Cardboard Connection and LKFL; some direct TCDB pages unavailable; punctuation and row-by-row TCDB confirmation remain pending. Preserve series and subset separately in metadata on final import.

## Research matrix
| Family | Numbers | Series | Standard/hobby | Walmart | Jumbo |
|---|---|---|---|---|---|
| Base | 01–90 | 1 | eligible | eligible | eligible |
| Base | 91–170 | 2 | eligible | eligible | eligible |
| Embossed Foil | F1–F9 | 1 | 1:12 | unresolved | unresolved |
| Lenticulars | L1–L2 | 1 | 1:180 | unresolved | unresolved |
| Pop-Ups | P1–P5 | 1 | 1:24 | unresolved | unresolved |
| Color-Ins | C1–C5 | 1 | excluded | 1:1 | excluded |
| Thermographics | T1–T9 | 2 | 1:9 | 1:20 | unresolved |
| Foil Border | FB1–FB2 | 2 | 1:90 | 1:200 | unresolved |
| Pop-Ups | P6–P10 | 2 | 1:24 | 1:50 | unresolved |
| Activity | A1–A5 | 2 | excluded | 1:1 | excluded |

Physical standard boxes 36 × 8 both series; jumbo 24 × 16 documented by Beckett and Heritage (Series 2 physical box). S1 Walmart wrapper reports five cards + one coloring card. S2 Walmart size and individual chase odds for S1 Walmart and both jumbo series need primary evidence. Do not extrapolate. S2 unnumbered title/promo reportedly pack-issued one per pack per LKFL, excluded from numbered 170 checklist per owner instruction; establish whether it occupies advertised card count before finalizing collation. Exclude Australia-only promos, Coca-Cola/AMC, Disney Store album puzzle, dealer sheets, case topper LK, Super Bowl promo, other non-pack issues, Widevision tin, and nonstandard distributions. No invented back variants.

## Implementation blocker
Current src/app/api/rip/open/route.ts independently rolls every non-base set with positive oddsPerPack and selects from all base cards in the product. Product has a single cardsPerPack and packsPerBox; ProductSet a single oddsPerPack. No format/series-aware sealed inventory or pack choice established. Adding these rates globally would cause cross-series pulls and incorrect Walmart exclusives. Do not add a second product/base set, average rates, or mark unknown rates published. Need format/series selection at purchase, persisted in sealed inventory and rip boxes; filter all base and insert pools before rolling, enforce exclusive and guaranteed slots, adapt expected-value/pricing and odds display, validate pack size, odds and simulations for each supported format. The current source CSV is staged as research only; do not run generic importer against it. No live DB writes.

## Market research (not approved prices)
PriceCharting ungraded F1 Simba $2.23, F8 Timon $3.49; TCDB member-submitted raw medians FB1 $14.40 and FB2 $15.54, #70 Scar $1.99. These are guide signals, not independent multiple-sale verification. Exact issue comps, tier defaults and all-card pricing remain pending. Authentic scans and packaging harvest pending; no fabricated or substituted images.

## Sources
- https://www.tcdb.com/Checklist.cfm/sid/80445/1994-SkyBox-The-Lion-King-Series-1-and-2
- https://www.tcdb.com/Checklist.cfm/sid/80445/1994-SkyBox-The-Lion-King-Series-1-and-2?PageIndex=2
- https://www.tcdb.com/Inserts.cfm/sid/80445/1994-SkyBox-The-Lion-King-Series-1-2
- https://www.tcdb.com/Checklist.cfm/sid/105307/1994-SkyBox-The-Lion-King-Series-1
- https://www.tcdb.com/Checklist.cfm/sid/105952/1994-SkyBox-The-Lion-King-Series-1-and-2-Color-Ins
- https://www.cardboardconnection.com/1994-skybox-lion-king-trading-cards
- https://lionkingforlife.com/card-name-checklist.html
- https://opg.beckett.com/non-sports/1994/skybox-the-lion-king
- https://sports.ha.com/itm/non-sport-cards/unopened-packs-display-boxes/1994-skybox-the-lion-king-series-1-and-2-factory-sealed-box-lot-of-6/a/152624-42347.s
- https://apacktobenamedlater.blogspot.com/2022/05/1994-skybox-lion-king.html
- https://www.steelcitycollectibles.com/i/1994-skybox-lion-king-series-2-16-pack-lot
- https://www.pricecharting.com/console/1994-skybox-the-lion-king-series-1-%26-2-embossed-foil
- https://www.tcdb.com/Prices.cfm/sid/105304/1994-SkyBoxTheLionKingSeries1%262-FoilBorder
