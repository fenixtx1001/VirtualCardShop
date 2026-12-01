# Set Factory: authentic collectible cards, playable VCS odds

## Operating principle (December 1, 2026)

**Packs are currently the only entry point for collectible cards in VCS.** The source of an authentic physical card does **not** determine whether it can be introduced into the VCS universe. Give authentic collector cards in the product checklist playable odds **even if the original real-world issue was mail-in, redemption-only, factory-set, promo, jumbo/SuperPack, retail/Target-exclusive, dealer sample, or cross-product**. Preserve the real historical distribution in research notes and label VCS-only rates clearly as gameplay choices. This includes sealed/oversized *individual card* variants and actual box-bottom cutout cards, where individually catalogued.

Exclude an entry only if it is not an individual card/cardlike collectible (multi-up promo sheet, tin packaging, non-card offer) or the owner has explicitly elected to exclude it. A VCS-only pull of a redemption card does not imply an active real-world redemption or reward.

### Research statuses for new sets

- **PUBLISHED:** original documented family-level 1:X odds for the modeled physical format; cite the real source URL and specify packFormat.
- **ESTIMATED:** virtual odds estimated from documented historical family rates, serial runs, series mixes, and contextual evidence; explain estimateMethod. Still intended to approximate original wax distribution.
- **VCS_ONLY:** authentic card originally issued outside the modeled packs; add a reasonably scarce VCS-only pull rate that reflects the item's scarcity, prestige and collector appeal. Require the originalDistribution, evidence, estimated game probability, estimateMethod, and packFormat="VCS standard packs (virtual inclusion)". This is *never* a manufacturer claim.
- **EXCLUDED:** no VCS pack odds only for NON_CARD (packaging, sheet, etc.) or OWNER_EXCLUDED (intentional user choice). Must set excludedBecause and leave oddsPerPack null.

### Historical audit and addendum

- [unreleased-odds-2026-12-01.json](./unreleased-odds-2026-12-01.json) is the immutable initial audit of 363 missing odds among 599 unreleased insert sets. It assigned 296 preliminary positive odds and initially excluded 67.
- [virtual-nonpack-odds-2026-12-01.json](./virtual-nonpack-odds-2026-12-01.json) is the explicit follow-up review of all 67 initially excluded sets. It proposes VCS-only rates for **64 real card groups** and retains just **3 non-card exclusions**: the 1995 Ultra Football intact promo sheet, 1996 Ultra Football dealer three-up sheet, and Roberto Clemente tins. The addendum preserves original distribution notes, source references, the virtual rate and per-family estimateMethod.
- [notes-part-a.json](./notes-part-a.json), [notes-part-b.json](./notes-part-b.json), [notes-part-c.json](./notes-part-c.json), and [notes-part-d.json](./notes-part-d.json) preserve original Set Factory source notes. Raw manifests remain in data/set-factory.
- The two review files are complementary: they preserve what changed and why rather than silently rewriting the previous research history.

### Examples for future Set Factory V2 bundles

Original hobby insert (real, sourced odds):

    {
      "kind": "INSERT", "oddsPerPack": 12,
      "oddsResearch": {
        "status": "PUBLISHED",
        "sourceUrl": "https://baseballcardpedia.com/index.php/2002_Ultra",
        "evidence": "Rising Stars hobby odds 1:12, retail 1:20.",
        "packFormat": "Original hobby wax"
      }
    }

Genuine mail-in autograph represented as a virtual chase card:

    {
      "kind": "INSERT", "oddsPerPack": 12000,
      "oddsResearch": {
        "status": "VCS_ONLY",
        "sourceUrl": "https://www.tcdb.com/Inserts.cfm/sid/4163/1997-Ultra",
        "evidence": "Dan Marino Lucky 13 mail-in autograph, 100 hand-signed copies.",
        "originalDistribution": "Originally redeemed by mail, never inserted as an autograph in a pack.",
        "estimateMethod": "Virtual 1:12000 chase rate deliberately selected for a 100-copy autograph.",
        "packFormat": "VCS standard packs (virtual inclusion)"
      }
    }

Physical promotional sheet (not a single card):

    {
      "kind": "INSERT", "oddsPerPack": null,
      "oddsResearch": {
        "status": "EXCLUDED",
        "evidence": "Intact three-up dealer promotional sheet; not an individual card.",
        "excludedBecause": "NON_CARD",
        "packFormat": "No packs: promotional display sheet"
      }
    }

The V1 and V2 importers enforce this research gate for **newly created** non-base sets. Re-importing an existing product set never overwrites an owner's established odds. All original pack formats, channel restrictions, serial caps, and color/series distinctions remain factual notes, even when the gameplay 1:X rate is intentionally different.

### Guarded retroactive updates and release QA

Run npm run odds:unreleased to dry-run historical sourced/estimated rates; run npm run odds:virtual to dry-run the supplementary VCS-only proposals. Both have explicit --apply commands and write only to **still-unreleased** insert sets with NULL/zero odds. They do not affect existing positive odds, release flags, tier values or card prices.

The pack engine independently rolls a chance for every configured ProductSet and cannot yet simulate separate physical channels, guaranteed inserts, full redemption mechanics or authentic replacement slots. Before releasing a product, review the overall expected insert count per pack and high-end chase rates in Admin Product Sets; retain special original distribution as historical information instead of implying VCS follows actual publisher packaging.

This policy prioritizes authentic collector content, discoverability and enjoyment, without passing invented virtual odds off as published manufacturing odds.
