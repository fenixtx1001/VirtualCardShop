import assert from "node:assert/strict";
import test from "node:test";
import {
  TOPPS_2001, TOPPS_2001_BASE, rollTopps2001HobbyPack, topps2001Eligible,
  topps2001HobbyRules, summarizeTopps2001Hobby, validateTopps2001Sets,
} from "../src/lib/topps-2001";

const setId = (key: string) => `${TOPPS_2001}_${key}`;
const sets = [
  { id: TOPPS_2001_BASE, isBase: true, oddsPerPack: null },
  ...topps2001HobbyRules.map((rule) => ({ id: rule.setId, isBase: false, oddsPerPack: rule.displayOdds })),
  { id: setId("Home_Team_Advantage"), isBase: false, oddsPerPack: null },
];
const card = (key: string, cardNumber: string, variant: string | null = null, bookValue = 1) =>
  ({ productSetId: setId(key), cardNumber, variant, bookValue });

test("2001 Topps retains complete paired checklists without crossing series", () => {
  for (const family of ["Base", "Gold"]) {
    const cards = Array.from({ length: 791 }, (_, i) => card(family, String(i + 1)));
    assert.equal(cards.filter((entry) => topps2001Eligible(entry, 1)).length, 405);
    assert.equal(cards.filter((entry) => topps2001Eligible(entry, 2)).length, 385);
    assert.ok(cards.every((entry) => !(topps2001Eligible(entry, 1) && topps2001Eligible(entry, 2))));
  }
  assert.equal(topps2001Eligible(card("Home_Team_Advantage", "726"), 2), false);
  assert.equal(topps2001Eligible(card("Hit_Parade_Bat_Relics", "HP1"), 2), false);
  assert.equal(topps2001Eligible(card("King_of_Kings_Relics", "KKLE2"), 2), false);
  assert.equal(topps2001Eligible(card("Combos", "TC11"), 1), false);
  assert.equal(topps2001Eligible(card("Topps_Originals_Game_Worn_Jerseys", "6"), 1), false);
  assert.equal(topps2001Eligible(card("Golden_Anniversary_Autographs", "GAA-MM"), 2), false);
  assert.equal(topps2001Eligible(card("Golden_Anniversary_Autographs", "GAA-AJ", "Certified auto; Hobby series: 1,2"), 2), true);
});

test("2001 Topps rolls Gold by series and rejects mismatched configuration", () => {
  const sample = (initial: number) => {
    const draws = [initial, 0.065];
    return rollTopps2001HobbyPack(sets, 10, () => draws.shift() ?? 0.99);
  };
  assert.deepEqual(sample(0.25), { series: 1, inserts: [] });
  assert.deepEqual(sample(0.75), { series: 2, inserts: [{ setId: setId("Gold"), count: 1 }] });
  assert.throws(() => validateTopps2001Sets(sets.slice(1), 10));
  assert.throws(() => validateTopps2001Sets(sets, 11));
  assert.throws(() => validateTopps2001Sets(sets.map((s) => s.id === setId("Gold") ? { ...s, oddsPerPack: 17 } : s), 10));
});

test("2001 Topps prices packs with conditional odds and eligible pools", () => {
  const cards = ["Base", "Gold"].flatMap((key) =>
    Array.from({ length: 791 }, (_, i) => card(key, String(i + 1), null, i < 406 ? 1 : 2))
      .filter((entry) => entry.cardNumber !== "7")
  );
  for (const rule of topps2001HobbyRules.filter((rule) => rule.key !== "Gold")) {
    if (rule.key === "Combos") cards.push(card(rule.key, "TC1"), card(rule.key, "TC11", null, 2));
    else if (rule.key === "King_of_Kings_Relics") cards.push(card(rule.key, "KKR1"), card(rule.key, "KKR4", null, 2), card(rule.key, "KKLE2", null, 10_000));
    else if (rule.key === "Topps_Originals_Game_Worn_Jerseys") cards.push(card(rule.key, "1"), card(rule.key, "6", null, 2));
    else if (rule.key === "Golden_Anniversary_Autographs") cards.push(card(rule.key, "GAA-1", "Hobby series: 1"), card(rule.key, "GAA-2", "Hobby series: 2", 2));
    else cards.push(card(rule.key, "1", null, rule.odds[0] ? 1 : 2));
  }
  const stats = summarizeTopps2001Hobby(cards);
  assert.equal(stats.evPerPack, 15);
  assert.equal(stats.inserts.find((entry) => entry.productSetId === setId("Gold"))?.pHit, 0.5 / 17 + 0.5 / 14);
  assert.equal(stats.inserts.find((entry) => entry.productSetId === setId("King_of_Kings_Relics"))?.insertCardCount, 2);
});
