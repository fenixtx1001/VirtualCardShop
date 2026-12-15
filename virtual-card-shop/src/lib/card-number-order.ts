type NumberedCard = { id: number; cardNumber: string | null };

const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function bucket(value: string): number {
  if (/^\d+[A-Za-z]?$/.test(value)) return 0;
  if (/^\d+-\d+[A-Za-z]?$/.test(value)) return 1;
  return 2;
}

/** Stable natural order, retaining the admin's numeric and numeric-hyphen groups. */
export function compareCardNumbers(a: NumberedCard, b: NumberedCard): number {
  const left = (a.cardNumber ?? "").trim();
  const right = (b.cardNumber ?? "").trim();
  return bucket(left) - bucket(right) || natural.compare(left, right) || a.id - b.id;
}

/** Sort the complete lightweight checklist before taking a page. */
export function cardNumberPage<T extends NumberedCard>(
  cards: readonly T[],
  skip: number,
  take: number,
): T[] {
  return [...cards].sort(compareCardNumbers).slice(skip, skip + take);
}
