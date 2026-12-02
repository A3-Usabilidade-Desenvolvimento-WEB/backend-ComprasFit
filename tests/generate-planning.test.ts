import { beforeEach, describe, expect, it } from "vitest";
import { generatePlanning, scheduleMeals, type Catalog } from "@/lib/planning/generate-planning";
import { suggestAdjustments } from "@/lib/planning/suggest-adjustments";
import { createSeedData } from "@/data/seed";
import type { PlanningParams } from "@/models/planning";

let recipes: ReturnType<typeof createSeedData>["recipes"];
let catalog: Catalog;

const baseParams: PlanningParams = {
  budget: 300,
  periodDays: 7,
  people: 4,
  mealsPerDay: 2,
  buyingPreference: "lowest_price",
  vegetarian: false,
};

beforeEach(() => {
  const seed = createSeedData();
  recipes = seed.recipes;
  catalog = {
    products: new Map(seed.products.map((p) => [p.id, p])),
    prices: new Map(seed.prices.map((p) => [p.productId, p])),
  };
});

describe("generatePlanning", () => {
  it("gera uma refeição para cada dia x refeições por dia", () => {
    const draft = generatePlanning(baseParams, recipes, catalog);
    expect(draft.meals).toHaveLength(14);
    expect(draft.meals[0]).toMatchObject({ day: 1, slot: 1 });
    expect(draft.meals[13]).toMatchObject({ day: 7, slot: 2 });
  });

  it("o total é a soma dos subtotais da lista", () => {
    const { shoppingList } = generatePlanning(baseParams, recipes, catalog);
    const sum = shoppingList.items.reduce((acc, item) => acc + item.subtotalCents, 0);
    expect(shoppingList.totalCents).toBe(sum);
  });

  it("cada item cobre a quantidade necessária com embalagens inteiras", () => {
    const { shoppingList } = generatePlanning(baseParams, recipes, catalog);
    for (const item of shoppingList.items) {
      expect(item.packages * item.packageSize).toBeGreaterThanOrEqual(item.quantityNeeded);
      expect(item.subtotalCents).toBe(item.packages * item.unitPriceCents);
    }
  });

  it("aceita o planejamento quando o total cabe no orçamento", () => {
    const draft = generatePlanning(baseParams, recipes, catalog);
    expect(draft.shoppingList.totalCents).toBeLessThanOrEqual(draft.budgetCents);
    expect(draft.fitsBudget).toBe(true);
    expect(draft.differenceCents).toBeGreaterThanOrEqual(0);
  });

  it("rejeita o planejamento quando o total passa do orçamento", () => {
    const draft = generatePlanning({ ...baseParams, budget: 30 }, recipes, catalog);
    expect(draft.fitsBudget).toBe(false);
    expect(draft.differenceCents).toBeLessThan(0);
  });

  it("usa apenas receitas vegetarianas quando pedido", () => {
    const draft = generatePlanning({ ...baseParams, vegetarian: true }, recipes, catalog);
    const vegetarianIds = recipes.filter((r) => r.vegetarian).map((r) => r.id);
    for (const meal of draft.meals) {
      expect(vegetarianIds).toContain(meal.recipeId);
    }
  });

  it("restringe às receitas escolhidas", () => {
    const draft = generatePlanning({ ...baseParams, recipeIds: ["mingau-aveia-banana"] }, recipes, catalog);
    expect(new Set(draft.meals.map((m) => m.recipeId))).toEqual(new Set(["mingau-aveia-banana"]));
  });

  it("falha com receita inexistente", () => {
    expect(() => generatePlanning({ ...baseParams, recipeIds: ["nao-existe"] }, recipes, catalog)).toThrow(
      /não encontradas/,
    );
  });

  it("falha quando nenhuma receita atende às preferências", () => {
    const onlyMeat = recipes.filter((r) => !r.vegetarian);
    expect(() => generatePlanning({ ...baseParams, vegetarian: true }, onlyMeat, catalog)).toThrow(
      /Nenhuma receita/,
    );
  });

  it("falha quando falta preço de um produto usado", () => {
    catalog.prices.delete("arroz");
    expect(() => generatePlanning(baseParams, recipes, catalog)).toThrow(/Sem preço/);
  });

  it("com menor preço, escolhe a cesta mais barata dentro da faixa desejada", () => {
    const cheap = generatePlanning({ ...baseParams, budget: 100, periodDays: 1, mealsPerDay: 1,
      recipeIds: ["arroz-feijao-frango", "macarrao-molho-tomate"] }, recipes, catalog);
    expect(cheap.meals[0].recipeId).toBe("macarrao-molho-tomate");
  });
});

it("aproxima a cesta da meta sem ultrapassar o teto nem alterar uma troca explícita", () => {
  const options = [
    { id: "economica", productId: "arroz", priceCents: 20_000 },
    { id: "proxima", productId: "feijao", priceCents: 62_000 },
    { id: "acima-da-meta", productId: "lentilha", priceCents: 69_100 },
    { id: "acima-do-teto", productId: "frango", priceCents: 71_000 },
  ];
  const candidates = options.map(({ id, productId, priceCents }) => {
    catalog.prices.set(productId, { ...catalog.prices.get(productId)!, priceCents });
    return { ...recipes[0]!, id, mealKind: "main" as const, ingredients: [{ productId, quantity: 1 }] };
  });
  const params = { ...baseParams, people: 1, periodDays: 1, mealsPerDay: 1, budget: 700 };
  expect(generatePlanning(params, candidates, catalog).shoppingList.totalCents).toBe(62_000);

  const targeted = generatePlanning({ ...params, expectedSpend: 690 }, candidates, catalog);
  expect(targeted.meals[0].recipeId).toBe("acima-da-meta");
  expect(targeted.shoppingList.totalCents).toBe(69_100);
  expect(targeted.fitsBudget).toBe(true);
  expect(targeted.differenceCents).toBe(900);
  expect(generatePlanning({ ...params, expectedSpend: 220 }, candidates, catalog).shoppingList.totalCents).toBe(20_000);
  expect(generatePlanning({ ...params, expectedSpend: 690, mealRecipeIds: ["economica"] }, candidates, catalog)
    .shoppingList.totalCents).toBe(20_000);
});

it("favorece um cardápio variado entre cestas com custo próximo da meta", () => {
  const candidates = ["arroz", "feijao"].map((productId, index) => {
    catalog.products.set(productId, { ...catalog.products.get(productId)!, packageSize: 1 });
    catalog.prices.set(productId, { ...catalog.prices.get(productId)!, priceCents: 5_000 + 200 * index });
    return { ...recipes[0]!, id: productId, servings: 1, ingredients: [{ productId, quantity: 1 }] };
  });
  const params = { ...baseParams, people: 1, periodDays: 1, budget: 120, expectedSpend: 103 };
  const varied = generatePlanning({ ...params, buyingPreference: "variety" }, candidates, catalog);
  expect(new Set(varied.meals.map(meal => meal.recipeId)).size).toBe(2);
  expect(varied.shoppingList.totalCents).toBe(10_200);
  const economy = generatePlanning(params, candidates, catalog);
  expect(economy.shoppingList.totalCents).toBe(10_000);
});

describe("scheduleMeals", () => {
  it("repete as receitas em rodízio", () => {
    const two = recipes.slice(0, 2);
    const meals = scheduleMeals({ ...baseParams, periodDays: 2, mealsPerDay: 2 }, two);
    expect(meals.map((m) => m.recipe.id)).toEqual([two[0].id, two[1].id, two[0].id, two[1].id]);
  });
});

describe("suggestAdjustments", () => {
  it("informa o valor estourado e sugere ajustes", () => {
    const draft = generatePlanning({ ...baseParams, budget: 30 }, recipes, catalog);
    const adjustments = suggestAdjustments(draft);
    expect(adjustments.excessCents).toBe(-draft.differenceCents);
    expect(adjustments.topItems).toHaveLength(3);
    expect(adjustments.topItems[0].subtotalCents).toBeGreaterThanOrEqual(adjustments.topItems[1].subtotalCents);
    expect(adjustments.suggestions.length).toBeGreaterThanOrEqual(2);
  });
});

it("monta almoços e jantares variados dentro do teto e exclui acompanhamento e lanche", () => {
  const params = { ...baseParams, periodDays: 2, people: 1, budget: 200, mealKind: "main", buyingPreference: "variety" } as const;
  const side = { ...recipes.find(r => r.id === "mingau-aveia-banana")!, id: "batata-cenoura", name: "Batata e cenoura" };
  const all = [side, ...recipes];
  const plan = generatePlanning(params, all, catalog);
  expect(plan.fitsBudget).toBe(true);
  expect(new Set(plan.meals.map(m => m.recipeId)).size).toBe(4);
  expect(plan.meals.every(m => !["batata-cenoura", "mingau-aveia-banana"].includes(m.recipeId))).toBe(true);
  expect(() => generatePlanning({ ...params, mealRecipeIds: Array(4).fill(side.id) }, all, catalog)).toThrow(/incompatível/);

  const cheaper = generatePlanning({ ...params, budget: 70 }, all, catalog);
  expect(cheaper.fitsBudget).toBe(true);
  expect(cheaper.shoppingList.totalCents).toBeLessThan(plan.shoppingList.totalCents);
});

it("compara cestas por embalagem ao economizar ou aproveitar o teto", () => {
  const params = { ...baseParams, people: 1, periodDays: 3, mealKind: "main" as const, budget: 200 };
  const economy = generatePlanning(params, recipes, catalog);
  const variety = generatePlanning({ ...params, buyingPreference: "variety" }, recipes, catalog);
  expect(variety.shoppingList.totalCents).toBeGreaterThan(economy.shoppingList.totalCents);
  expect(economy.shoppingList.totalCents).toBeGreaterThanOrEqual(10_000);
  expect(variety.meals).toHaveLength(economy.meals.length);
  expect(variety.fitsBudget).toBe(true);
  expect(new Set(variety.meals.map(m => m.recipeId)).size).toBeGreaterThan(new Set(economy.meals.map(m => m.recipeId)).size);
});

it("mantém um lanche com proteína na categoria lanche e respeita métodos completos", () => {
  const snack = { ...recipes[0]!, mealKind: "snack" as const, preferences: {
    goals: [], restrictions: [], appliances: ["Forno", "Fogão"], applianceOptions: [["Forno","Fogão"]]
  }};
  const params = { ...baseParams, budget: 750, people: 1, mealKind: "snack" as const, requireProteinMain: true };
  expect(() => generatePlanning({ ...params, appliances: ["Forno"] }, [snack], catalog)).toThrow(/Nenhuma receita/);
  expect(generatePlanning({ ...params, appliances: ["Fogão","Forno"] }, [snack], catalog).fitsBudget).toBe(true);
});

it("varia um plano econômico quando há alternativas sob o mesmo teto", () => {
  const params = { ...baseParams, people: 1, periodDays: 2, budget: 200, mealKind: "main" as const };
  const original = generatePlanning(params, recipes, catalog);
  const previousRecipeIds = original.meals.map(m => m.recipeId);
  const next = generatePlanning({ ...params, previousRecipeIds }, recipes, catalog);
  expect(next.fitsBudget).toBe(true);
  expect(next.meals.some(m => !previousRecipeIds.includes(m.recipeId))).toBe(true);
});

it("encontra a faixa de cinco reais com receitas e embalagens do catálogo", () => {
  const params = { ...baseParams, people: 3, budget: 700, expectedSpend: 275.5, mealKind: "main",
    appliances: ["Fogão"], buyingPreference: "variety" } satisfies PlanningParams;
  const plan = generatePlanning(params, recipes, catalog);
  expect(plan.shoppingList.totalCents).toBeGreaterThanOrEqual(27_050);
  expect(plan.shoppingList.totalCents).toBeLessThanOrEqual(28_050);
  expect(plan.meals).toHaveLength(14);
  expect(new Set(plan.meals.map(meal => meal.recipeId)).size).toBeGreaterThan(4);
});

it.each([[5, 1, 500], [5, 2, 700], [7, 2, 500]])("aproxima R$ 500 para uma pessoa em %i dias com %i refeições e teto de R$ %i", (periodDays, mealsPerDay, budget) => {
  const params = { ...baseParams, periodDays, mealsPerDay, budget, expectedSpend: 500, people: 1,
    mealKind: "main", appliances: ["Fogão"], buyingPreference: "variety" } satisfies PlanningParams;
  const plan = generatePlanning(params, recipes, catalog);
  expect(plan.shoppingList.totalCents).toBeGreaterThanOrEqual(49_500);
  expect(plan.shoppingList.totalCents).toBeLessThanOrEqual(Math.min(budget * 100, 50_500));
  const portions = plan.params.mealPortions!;
  expect(portions).toHaveLength(periodDays * mealsPerDay);
  const needs = new Map<string, number>();
  plan.meals.forEach((meal, index) => {
    const recipe = recipes.find(option => option.id === meal.recipeId)!;
    for (const { productId, quantity } of recipe.ingredients) {
      needs.set(productId, (needs.get(productId) ?? 0) + quantity * portions[index]! / recipe.servings);
    }
  });
  expect(plan.shoppingList.items).toHaveLength(needs.size);
  for (const item of plan.shoppingList.items) expect(item.quantityNeeded).toBeCloseTo(needs.get(item.productId)!, 2);
  const fixed = generatePlanning({ ...plan.params, mealRecipeIds: plan.meals.map(meal => meal.recipeId) }, recipes, catalog);
  expect(fixed.shoppingList).toEqual(plan.shoppingList);
});
