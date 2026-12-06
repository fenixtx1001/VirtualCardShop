# Status update — superseded by complete draft

The original audit below is retained as historical research. PR #176 implemented weighted base selection and matching per-slot EV and Vercel reports its production deployment READY. The complete candidate bundle and CSV now replace the earlier partial CSV as import source. Record Numbers Gold has an explicit 1:5514 illustrative hobby-equivalent estimate; conflicting non-modeled HTA odds remain documented, not fabricated. Master checklist completion requires all 596 versions. Individual row/scan and owner pricing review remain outstanding. Use the new `.bundle.json` and `.cards.csv`, not the historical partial CSV.

---

# 1999 Topps Baseball — blocked Set Factory research audit

**NOT IMPORTABLE. Do not merge or import as a finalized product.** Paper flagship only. Chrome and Traded excluded. Existing older draft branch preserved. Production import withheld on explicit owner instruction to stop on unresolved discrepancies.

## Base and packaging
- Series 1 #1–242, #7 retired: 241 printed numbers, 310 physical versions.
- Series 2 #243–463: 221 printed numbers, 286 physical versions.
- Master checklist: 462 printed numbers, 596 versions, 460 ordinary rows plus 70 McGwire #220 and 66 Sosa #461. No extra generic #220/#461. Suffixes are catalog identifiers, not printed numbers.
- 27 rookie-bearing cards, 42 rookie subjects. Subject-level RC mapping: 206 Alex Escobar; 207 Peter Bergeron; 212 Chuck Abbott; both depicted players on 213–219; 368 Kerry Ligtenberg; 425 Kit Pellow; 428 Micah Bowie and Phil Norton; 429 Jack Cressend; 430 Mike Zywica; 433 Mickey Lopez; 434 Jose Fernandez; 435 Doug Mientkiewicz; 436 Roosevelt Brown; 437 A.J. Burnett; both depicted players on 438–444. Complete independent ordinary-base row audit still pending.
- Standard hobby 11 cards/pack, 36 packs/box; retail 11 cards/pack, 20 packs/box; HTA 40 cards/pack, 10 packs/box (published configuration). Proposed VCS regular hobby model: 11 cards, 36 packs, 50/50 series weighting.
- A complete transcribed candidate base passed structural checks (596 unique IDs, 27 rookie-bearing rows, 42 RC subjects), but was not persisted because the original branch already existed. No claim of saved full base file. The attached partial CSV preserves the HR and Ryan families only.

## Physical odds and proposed combined hobby odds
All numeric denominators mean 1:N per pack. Physical columns list hobby / retail / HTA, respectively; — denotes not applicable or not issued in that series. Unknown means not verified. These are research values, NOT approved live odds. For exclusive-series sets, double hobby denominator for equal series weighting; for both series use harmonic mean.

| Set | Cards | Series 1 H/R/HTA | Series 2 H/R/HTA | Proposed VCS |
|---|---:|---|---|---:|
| MVP Promotion | 416 | 515 / 515 / 142 or 242 | 504 / 504 / 139 | 509 |
| Nolan Ryan Commemorative Reprints | 27 | 18 / 18 / 5 | 18 / 18 / 5 | 18 |
| Nolan Ryan Finest Reprints | 27 | 72 / 72 / 16 | 72 / 72 / 16 | 72 |
| Nolan Ryan Finest Refractors | 27 | 288 / 288 / 76 | 288 / 288 / 76 | 288 |
| Nolan Ryan certified autograph reprints | 27 | 4250 / — / 1176 | 5007 / — / unknown | 4598 |
| Picture Perfect? | 10 | 8 / 8 / 2 | — | 16 |
| Hall of Fame Collection | 10 | 12 / 12 / 3 | — | 24 |
| Lords of the Diamond | 15 | 18 / 18 / 5 | — | 36 |
| New Breed | 15 | 18 / 18 / 5 | — | 36 |
| Power Brokers | 20 | 36 / 36 / 8 | — | 72 |
| Power Brokers Refractors | 20 | 144 / 144 / 32 | — | 288 |
| Record Numbers | 10 | — | 8 / 8 / 2 | 16 |
| Record Numbers Gold | 10 | — | unknown / — / unknown | Not assigned |
| All-Matrix | 30 | — | 18 / 18 / 5 | 36 |
| All-Topps Mystery Finest | 33 | — | 36 / 36 / 8 | 72 |
| All-Topps Mystery Finest Refractors | 33 | — | 144 / 144 / 32 | 288 |
| Autographs | 16 | 532 / — / 146 | 501 / — / 138 | 516 |

## Ryan reprints
Four separate 27-card sets. Paper and signed paper: odd-numbered cards S1, even S2. Finest and Finest Refractors: even S1, odd S2. #1 depicts Jerry Koosman and Nolan Ryan; autograph is Ryan only. 1968–1994 original years and card numbers preserved in partial CSV. Christmas factory-set bonus is an existing Finest reprint, not a new card or regular-pack insertion event. Do not duplicate it.

## Non-pack issues
- S1 and S2 oversized box toppers, eight each: one per eligible hobby/HTA box; not ordinary pack hits. Optional VCS-only rates 1:72 each in a 36-pack combined model (one aggregate topper per box on average), pending review.
- MVP Exchange: 25 mail-in subjects; six promotional samples. No physical pack odds; exclude from regular pack pool pending explicit virtual-rate review.
- Candidate catalog scope: 1,389 physical records across 22 sets including all non-pack items (1,342 regular-pool records); scope counts are not completed row-level verification.

## Blocking discrepancies
1. Current rip engine uniformly picks unique base rows (src/app/api/rip/open/route.ts). All 136 HR variants would account for 136/596 = 22.82% of base pulls rather than about 0.434% with a 50/50 series mix and two normal printed-number groups. More than 52x intended frequency. Current EV engine (src/lib/pack-pricing.ts) also averages base rows uniformly. Recommended solution: group-aware selection and consistent weighted EV; give each ordinary printed number equal weight within its series and distribute #220 weight over 70 variants, #461 over 66. Maintain one master checklist. No engine modification made.
2. MVP S1 HTA: TCDB and Beckett 1:142; BaseballCardPedia and Cardboard Connection 1:242. Wrapper evidence needed. Hobby rates agree (515/504).
3. Ryan autograph S2 HTA unverified. No guessed historical odds.
4. Record Numbers Gold exact hobby/HTA rates unverified; stated print runs by checklist order 70,362,319,350,20,30,20,20,2632,162 (3,985 total). Serial supply is not pack odds. No final modeled estimate assigned on held import.
5. Full row-level independent base and all insert checklist reconciliation remains incomplete. No valid importable bundle or final database verification possible.
6. Original branch codex/set-factory-1999-topps-baseball contains earlier incomplete generator and bundle, with collapsed variants, four-card packs and unfilled odds; do not use as final.

## Research sources
- https://www.tcdb.com/ReleaseNotes.cfm/sid/1340
- https://www.tcdb.com/Checklist.cfm/sid/1340/1999-Topps
- https://www.tcdb.com/Rookies.cfm/sid/1340/1999-Topps
- https://baseballcardpedia.com/index.php/1999_Topps
- https://mycardbatch.com/checklists/topps-1999-baseball
- https://www.collectioncount.com/checklists/1999-topps-baseball/
- TCDB/Beckett/Cardboard Connection odds and checklist comparisons noted above.

No production records created. No existing records overwritten. No merge into main. No release.
