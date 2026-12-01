# Set Factory odds review policy

## Audit from December 1, 2026

See unreleased-odds-2026-12-01.json. It records all unreleased ProductSet inserts that were missing odds, with researched or modeled 1:X probabilities, evidence level, channel restrictions, source links and specific exclusions. Companion notes-part-a through notes-part-d preserve the original source-manifest provenance. Product sets with pre-existing positive odds were not targeted.

VCS currently rolls each insert set independently at one integer 1:X chance, **not** manufacturer-specific Hobby/Retail, Series One/Two, Jumbo, SuperPacks, bonus pack slots, short-print subject odds or redemptions. The documented rate can be used verbatim only when the virtual standard product matches the original pack format. Otherwise a combined virtual rate must be clearly marked ESTIMATED. No published rate is ever inferred solely from a card's serial number.

PUBLISHED: Documented group-level odds for a stated pack format and a real source URL.
ESTIMATED: Game-play approximation; written estimateMethod explains which historical rates, per-card serial print runs, physical pack-volume proxy, or comparable family were used. A print volume proxy is NOT a historical manufacturing count.
EXCLUDED: No standard pack hit for dealer samples, mail-ins, factory-set exclusives, jumbo/SuperPack-only when Product uses wax, magazine exclusives, external product cards, or other nonstandard distribution. Leave oddsPerPack null.

## New Set Factory bundles/manifests: required research

For every NEW, non-base product set, perform historical pack-channel research first and include oddsResearch. Set Factory V2 and legacy V1 importers validate it before creation; existing product set odds and existing card pricing continue to be preserved.

Example sourced insert (V2 bundle productSets entry):

    {
      "key": "rising-stars",
      "id": "2002_Ultra_Baseball_rising_stars",
      "kind": "INSERT",
      "oddsPerPack": 12,
      "oddsResearch": {
        "status": "PUBLISHED",
        "sourceUrl": "https://baseballcardpedia.com/index.php/2002_Ultra",
        "evidence": "Original hobby 1:12, retail 1:20. Default virtual product is hobby.",
        "packFormat": "Standard hobby wax"
      }
    }

Example unpublished, estimated:

    {
      "key": "game-used",
      "id": "New_Future_Set_game_used",
      "kind": "INSERT",
      "oddsPerPack": 144,
      "oddsResearch": {
        "status": "ESTIMATED",
        "evidence": "No published group odds; 20-card memorabilia family.",
        "estimateMethod": "Conservative ~one hit in six 24-pack hobby boxes based on comparable products.",
        "packFormat": "Standard hobby wax"
      }
    }

Example non-pack collectible:

    {
      "key": "dealer-sample",
      "id": "New_Future_Set_dealer_sample",
      "kind": "INSERT",
      "oddsPerPack": null,
      "oddsResearch": {
        "status": "EXCLUDED",
        "evidence": "Dealer-only card, never inserted into standard packs.",
        "packFormat": "No pack: dealer promotion"
      }
    }

Review points before release: original series and channel conditions, special guaranteed slots, true print-run weighting, sum of independent group hit rates and number of cards per pack, authentic scans, price-tier review. Confirm rare modeled rates individually. A positive oddsPerPack makes that group eligible for VCS ripping; null excludes it. The importer NEVER rewrites an existing owner's per-pack odds on a later bundle import.

The active audit separates evidence from gameplay approximations, and low-confidence values are intended for confirmation in Admin Product Sets before flipping Released.
