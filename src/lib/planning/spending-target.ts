import { reaisToCents } from "@/lib/money";

export function spendingTarget(expectedSpend: number | undefined, budgetCents: number) {
  const targetCents = expectedSpend === undefined ? budgetCents : reaisToCents(expectedSpend);
  const toleranceCents = expectedSpend === undefined ? 10_000 : 500;
  return { targetCents, minimumCents: Math.max(0, targetCents - toleranceCents) };
}
