# 1998 Bowman Chrome Baseball — Set Factory validation hold

Status: research only; NOT an import manifest. Do not apply, merge as a completed set, or release.

## Live catalog inspection
Read-only Neon inspection found no 1998 Bowman Chrome product. Existing released paper product `1998_Bowman_Base_Baseball` has 441 base cards and its own parallel/insert sets. Preserve those cards, prices, and images; never copy paper scans into Chrome. GitHub default branch search found no existing 1998 Bowman Chrome bundle.

## Intended collector scope
One unreleased MLB product, proposed ID `1998_Bowman_Chrome_Baseball`. Four cards per pack, 24 packs per box. Six 441-card checklists (base plus five distinct parallels), two 50-card reprint checklists, total 2,746. S1: 221 x 6 + 25 x 2 = 1,376; S2: 220 x 6 + 25 x 2 = 1,370. Numbered base and parallel rows 1–221 S1, 222–441 S2. Reprints use the issue's own numbers 1–50; odds apply to odd S1 / even S2 in each finish. Keep all eight complete collector checklists together; parallel and insert sets map to isInsert=true, isBase=false. Exclude unnumbered proofs, aftermarket stamps and non-pack items.

| Checklist | Count | S1 odds | S2 odds |
|---|---:|---:|---:|
| Base | 441 | remaining slots | remaining slots |
| International | 441 | 1:4 | 1:4 |
| Refractors | 441 | 1:12 | 1:12 |
| International Refractors | 441 | 1:24 | 1:24 |
| Golden Anniversary /50 | 441 | 1:164 | 1:133 (VCS estimate) |
| Golden Anniversary Refractors /5 | 441 | 1:1279 | 1:1022 (VCS estimate) |
| Bowman Rookie Reprints | 50 | 1:12 | 1:12 |
| Bowman Rookie Reprint Refractors | 50 | 1:36 | 1:36 |

TCDB and BaseballCardPedia list common rates 164 and 1279 across the set; Beckett, Radicards and Steel City Collectibles' Series 2 listing support the series-specific alternatives above. Original wrapper fronts confirm four cards and the four insert families in both series, not the printed odds on the back; 24 packs corroborated by dealer/auction listings. 1:1072 appears in the football issue; do not use as baseball evidence. If adopting equal series selection (a VCS modeling choice, not a historical fact), mixed display denominators are round(2/(1/164+1/133)) = 147 and round(2/(1/1279+1/1022)) = 1136; use actual conditional rates in the rip engine, not mixed display denominators. Odds remain estimates where original wrapper backs have not been verified.

## Identity spot checks
- 134 Troy Glaus RC — Anaheim Angels.
- 181 Jimmy Rollins RC — Philadelphia Phillies.
- 185 Magglio Ordonez RC — Chicago White Sox. UER: front photo depicts Mario Valdez. Keep the subject identity Ordonez; error in variant metadata; do not create corrected card.
- 221 Orlando Hernandez RC — New York Yankees.
- Reprint subjects are not true 1998 rookie cards simply because original designs were rookies.
- Maintain distinct International map, Refractor, International Refractor, Golden Anniversary /50 and Golden Anniversary Refractor /5 finishes; no proofs in the /5 price comps.

## Required before apply
1. Reconcile every base/parallel row (player, team, subset, rookie designation, error notes) and every numbered reprint row against source checklists. Paper base can be an identity cross-check only. Full row reconciliation not yet performed.
2. Implement and test product-specific series selection and conditional hit eligibility, including EV and pack opening. Existing precedent: src/lib/topps-2001.ts, scripts/import-2001-topps-baseball.ts, tests/topps-2001.test.ts; generic import documentation says series is informational by default. Do not assume metadata alone affects collation. Every four-card pack must choose one series and cap hits at four, fill remaining slots from eligible base; box should not mix series if modeling original sealed boxes. Test empty pools, exact numbered ranges/parity, all hit extremes, mixed EV and no cross-series eligibility.
3. Tier missing players and seed six-tier defaults via established policy, price each exact card/finish with thin-evidence notes. Review genuine /5 raw sales separately from /50, proofs, counterfeit stamps and graded premiums. No per-card pricing pass completed.
4. Generate complete idempotent import bundle, run dry-run and tests, then apply using established workflow. Verify actual live set/card totals, images untouched, release=false, odds and eligible pools. Do not apply until validation passes.
5. Current session has GitHub and read-only catalog inspection but no checked-out repository/runtime for executing the documented npm importer; no catalog writes, release, deployment, or import performed.

## Sources
- https://www.tcdb.com/ViewSet.cfm/sid/1120/1998-Bowman-Chrome
- https://www.tcdb.com/Inserts.cfm/sid/1120/1998-Bowman-Chrome
- https://www.tcdb.com/Rookies.cfm/sid/1120/1998-Bowman-Chrome---Bowman-Rookie-Reprints
- https://www.tcdb.com/Checklist.cfm/sid/1120/1998-Bowman-Chrome?PageIndex=2
- https://www.tcdb.com/Packaging.cfm/sid/1120/1998-Bowman-Chrome
- https://www.baseballcardpedia.com/index.php/1998_Bowman_Chrome
- https://opg.beckett.com/baseball/1998/bowman-chrome-golden-anniversary
- https://opg.beckett.com/baseball/1998/bowman-chrome-golden-anniversary-refractors
- https://www.radicards.com/baseball/1998-bowman-chrome-golden-anniversary-refractor-baseball-cards/
- https://www.steelcitycollectibles.com/i/1998-bowman-chrome-series-2-baseball-hobby-box
- https://pastimesports.ca/products/1998-topps-bowman-chrome-1-mlb-hobby-box
- https://opg.beckett.com/football/1998/bowman-chrome-golden-anniversary-refractors
