// Explicit opt-in collation profiles; unlisted products retain uniform sampling.
type Card = { cardNumber: string; bookValue: number };
export function hasWeightedBase(productId: string) {
  return productId === "1999_Topps_Baseball" || productId === "1998_SP_Authentic_Football";
}
export function baseWeight(productId: string, cardNumber: string): number {
  if (productId === "1998_SP_Authentic_Football") {
    const n = Number(cardNumber);
    if (!Number.isInteger(n) || n < 1 || n > 126) throw new Error("Invalid SP Authentic base number");
    return n <= 42 ? 1 / 25 : 1; // VCS estimate; not historical odds
  }
  if (!hasWeightedBase(productId)) return 1;
  const match = /^(\d+)([a-z]*)$/i.exec(cardNumber);
  if (!match) throw new Error("Invalid 1999 Topps base identifier: " + cardNumber);
  const n = Number(match[1]);
  if (n < 1 || n > 463 || n === 7) throw new Error("Invalid 1999 Topps base number");
  const seriesWeight = n <= 242 ? 1 / 241 : 1 / 221;
  return seriesWeight / (n === 220 ? 70 : n === 461 ? 66 : 1);
}
export function weightedBaseMean(productId: string, cards: Card[]) {
  let total = 0, value = 0;
  for (const card of cards) {
    const w = baseWeight(productId, card.cardNumber);
    total += w;
    value += w * Number(card.bookValue);
  }
  return total ? value / total : 0;
}
export function pickWeightedBase<T extends {cardNumber: string}>(productId: string, cards: T[], n: number, random = Math.random): T[] {
  const pool = cards.map(card => ({card, weight: baseWeight(productId, card.cardNumber)}));
  const picked: T[] = [];
  while (picked.length < n && pool.length) {
    let target = random() * pool.reduce((sum, item) => sum + item.weight, 0);
    let i = 0;
    for (; i < pool.length - 1; i++) {
      target -= pool[i].weight;
      if (target < 0) break;
    }
    picked.push(pool.splice(i, 1)[0].card);
  }
  return picked;
}
