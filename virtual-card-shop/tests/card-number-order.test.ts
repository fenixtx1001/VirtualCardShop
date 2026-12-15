import assert from "node:assert/strict";
import test from "node:test";
import { cardNumberPage, compareCardNumbers } from "../src/lib/card-number-order";

test("441-card lexical import is paginated in numeric order, with no gaps", () => {
  const rows = Array.from({ length: 441 }, (_, i) => String(i + 1))
    .sort()
    .map((cardNumber, i) => ({ id: i + 1, cardNumber }));
  const pages = Array.from({ length: 5 }, (_, i) => cardNumberPage(rows, i * 100, 100));
  assert.deepEqual(pages.map(p => p.length), [100, 100, 100, 100, 41]);
  assert.deepEqual(pages.flat().map(c => Number(c.cardNumber)), Array.from({ length: 441 }, (_, i) => i + 1));
});

test("numeric suffixes, hyphens and prefixed inserts sort naturally with stable ties", () => {
  const rows = ["RC10", "2-10", "10", "2a", "RC2", "2-2", "2", "2"]
    .map((cardNumber, i) => ({ id: i + 1, cardNumber }));
  const sorted = [...rows].sort(compareCardNumbers);
  assert.deepEqual(sorted.map(c => c.cardNumber), ["2", "2", "2a", "10", "2-2", "2-10", "RC2", "RC10"]);
  assert.deepEqual(sorted.slice(0, 2).map(c => c.id), [7, 8]);
  assert.deepEqual(cardNumberPage([], 0, 100), []);
});
