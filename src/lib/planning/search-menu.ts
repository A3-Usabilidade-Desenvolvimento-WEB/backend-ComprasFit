import { calculatePackages } from "@/lib/budget/calculate-packages";
import { AppError } from "@/lib/errors";
import { roundIngredientQuantity } from "@/lib/planning/group-ingredients";
import type { Catalog } from "@/lib/planning/generate-planning";
import { spendingTarget } from "@/lib/planning/spending-target";
import type { PlanningParams } from "@/models/planning";
import type { Recipe } from "@/models/recipe";

const exactSearchLimit = 4_000;
const searchLimit = 18_000;
const passes = 7;
const frontierWidth = 5;

type Basket = { counts: number[]; total: number; score: number[] };

function compareBaskets(a: Basket, b: Basket) {
  for (const [index, value] of a.score.entries()) {
    const difference = b.score[index]! - value;
    if (difference) return difference;
  }
  return 0;
}

function canSearchExactly(recipeCount: number, slots: number) {
  // Combinations with repetition. Meal order has no effect on the purchase.
  const picks = Math.min(recipeCount - 1, slots);
  let combinations = 1;
  for (let k = 1; k <= picks; k++) {
    combinations = combinations * (recipeCount + slots - k) / k;
    if (combinations > exactSearchLimit) return false;
  }
  return true;
}

function arrangeMeals(counts: number[], recipes: Recipe[], previous: string[]) {
  const remaining = recipes.map((recipe, index) => ({ recipe, count: counts[index]! }));
  const meals: Recipe[] = [];
  let last: Recipe | undefined;
  const slots = counts.reduce((sum, count) => sum + count, 0);

  while (meals.length < slots) {
    const previousId = previous[meals.length];
    const next = remaining.filter(entry => entry.count > 0).sort((a, b) =>
      Number(a.recipe === last) - Number(b.recipe === last) || b.count - a.count
      || Number(a.recipe.id === previousId) - Number(b.recipe.id === previousId),
    )[0]!;
    meals.push(next.recipe);
    next.count--;
    last = next.recipe;
  }
  return meals;
}

export function searchMenu(params: PlanningParams, recipes: Recipe[], catalog: Catalog, budgetCents: number): Recipe[] {
  if (recipes.length === 1) return recipes;

  const slots = params.periodDays * params.mealsPerDay;
  const { targetCents, minimumCents, maximumCents } = spendingTarget(params.expectedSpend, budgetCents);
  const variety = params.buyingPreference === "variety";
  const previous = new Set(params.previousRecipeIds ?? []);
  const quotes = new Map<string, { index: number; size: number; price: number }>();
  const ingredients = recipes.map(recipe => recipe.ingredients.map(ingredient => {
    const { productId } = ingredient;
    let quote = quotes.get(productId);
    if (!quote) {
      const product = catalog.products.get(productId);
      if (!product) throw new AppError(422, `Produto não cadastrado: ${productId}`);
      const price = catalog.prices.get(productId);
      if (!price) throw new AppError(422, `Sem preço cadastrado para ${product.name}`);
      quote = { index: quotes.size, size: product.packageSize, price: price.priceCents };
      quotes.set(productId, quote);
    }
    return { ...quote, quantity: ingredient.quantity * params.people / recipe.servings };
  }));
  const products = [...quotes.values()];
  const quantities = new Float64Array(products.length);
  const unusedRecipes = recipes.map(recipe => previous.size > 0 && !previous.has(recipe.id));
  const visited = new Set<string>();
  let candidates: Basket[] = [];
  let best: Basket | undefined;

  function consider(counts: number[]) {
    if (visited.size >= searchLimit) return;
    const key = counts.join(",");
    if (visited.has(key)) return;
    visited.add(key);
    quantities.fill(0);
    let distinct = 0, unused = 0, repeats = 0;
    for (const [index, count] of counts.entries()) {
      if (!count) continue;
      distinct++;
      repeats += count * (count - 1);
      if (unusedRecipes[index]) unused++;
      for (const ingredient of ingredients[index]!) {
        quantities[ingredient.index]! += ingredient.quantity * count;
      }
    }
    let total = 0;
    for (const { index, size, price } of products) {
      if (!quantities[index]) continue;
      total += calculatePackages(roundIngredientQuantity(quantities[index]!), size).packages * price;
    }
    const gap = targetCents - total;
    const score = total > budgetCents ? [0, -total, unused, distinct, -repeats]
      : total < minimumCents || total > maximumCents ? [1, -Math.abs(gap), unused, distinct, -repeats]
      : variety ? [2, distinct, unused, -repeats, -Math.abs(gap)]
      : [2, unused, gap, distinct, -repeats];
    const candidate = { counts: counts.slice(), total, score };
    candidates.push(candidate);
    if (!best || compareBaskets(candidate, best) < 0) best = candidate;
  }

  const counts = recipes.map(() => 0);
  if (canSearchExactly(recipes.length, slots)) {
    function enumerate(index: number, remaining: number) {
      if (index === recipes.length - 1) {
        counts[index] = remaining;
        consider(counts);
        return;
      }
      for (let count = remaining; count >= 0; count--) {
        counts[index] = count;
        enumerate(index + 1, remaining - count);
      }
    }
    enumerate(0, slots);
  } else {
    const order = recipes.map((_, index) => index);
    const costs = ingredients.map(items => items.reduce((total, item) => total + item.price * item.quantity / item.size, 0));
    const byCost = order.slice().sort((a, b) => costs[b]! - costs[a]!);
    for (const rotation of [order, byCost]) {
      for (let size = Math.min(slots, recipes.length); size >= 1; size--) {
        for (let start = 0; start < recipes.length; start++) {
          counts.fill(0);
          for (let slot = 0; slot < slots; slot++) counts[rotation[(start + slot % size) % recipes.length]!]!++;
          consider(counts);
        }
      }
    }

    // Search from both sides of the target to cross jumps in whole-package costs.
    const expanded = new Set<Basket>();
    for (let pass = 0; pass < passes && candidates.length && visited.size < searchLimit; pass++) {
      const below = candidates.filter(basket => basket.total <= targetCents);
      const above = candidates.filter(basket => basket.total > targetCents);
      below.sort((a, b) => b.total - a.total || compareBaskets(a, b));
      above.sort((a, b) => a.total - b.total || compareBaskets(a, b));
      const leading = (baskets: Basket[]) => {
        const prices = new Set<number>();
        return baskets.filter(basket => {
          if (prices.size === frontierWidth || prices.has(basket.total)) return false;
          prices.add(basket.total);
          return true;
        });
      };
      const frontier = [best!, ...leading(below), ...leading(above)];
      candidates = [];
      for (const basket of frontier) {
        if (expanded.has(basket)) continue;
        expanded.add(basket);
        for (const [from, count] of basket.counts.entries()) {
          if (!count) continue;
          const next = basket.counts.slice();
          next[from]!--;
          for (const to of order) {
            if (to === from) continue;
            next[to]!++;
            consider(next);
            next[to]!--;
          }
        }
      }
    }
  }
  return arrangeMeals(best!.counts, recipes, params.previousRecipeIds ?? []);
}
