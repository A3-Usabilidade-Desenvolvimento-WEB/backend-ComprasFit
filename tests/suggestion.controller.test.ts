import { beforeEach, describe, expect, it } from "vitest";
import { createPlanning } from "@/controllers/planning.controller";
import { suggestRecipes } from "@/controllers/suggestion.controller";
import { getStore, resetStore } from "@/models/store";
import type { Planning } from "@/models/planning";
import type { presentSuggestions } from "@/views/suggestion.view";

const owner = "test-user";
const planInput = { budget: 300, periodDays: 1, mealsPerDay: 1, people: 2 };

beforeEach(() => resetStore());

async function allSuggestions(planningId: string) {
  const suggestions: ReturnType<typeof presentSuggestions>["suggestions"] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const response = await suggestRecipes({ planningId, offset }, owner);
    expect(response.status).toBe(200);
    const page = response.body as ReturnType<typeof presentSuggestions>;
    expect(page.source).toBe("catalog");
    expect(page.suggestions.length).toBeLessThanOrEqual(3);
    if (page.nextOffset !== null) expect(page.nextOffset).toBe(offset + 3);
    suggestions.push(...page.suggestions);
    offset = page.nextOffset;
  }
  return suggestions;
}

describe("catalog suggestions", () => {
  it("pages through real recipes without repeating planned or previously suggested recipes", async () => {
    const plan = (await createPlanning(planInput, owner)).body as Planning;
    const first = await suggestRecipes({ planningId: plan.id }, owner);
    expect(first.status).toBe(200);
    const page = first.body as ReturnType<typeof presentSuggestions>;
    expect(page.source).toBe("catalog");
    expect(page.nextOffset).toBe(3);
    const inList = new Set(plan.shoppingList.items.map(item => item.productId));
    const products = new Set(getStore().products.map(product => product.name));
    const suggestions = await allSuggestions(plan.id);
    expect(new Set(suggestions.map(item => item.recipeId)).size).toBe(getStore().recipes.length - 1);
    expect(suggestions).toHaveLength(getStore().recipes.length - 1);
    expect(suggestions.map(item => item.recipeId)).not.toContain(plan.meals[0].recipeId);
    for (const item of suggestions) {
      const recipe = getStore().recipes.find(candidate => candidate.id === item.recipeId)!;
      expect(item.steps).toEqual(recipe.basePreparation);
      expect(item.ingredients.every(name => products.has(name))).toBe(true);
      expect(item.ingredientsInList).toBe(recipe.ingredients.filter(ingredient => inList.has(ingredient.productId)).length);
    }
    const scores = suggestions.map(item => item.ingredientsInList / item.ingredients.length);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("honors compatible recipes and vegetarian plans, including an empty allowed list", async () => {
    const plan = (await createPlanning({ ...planInput, vegetarian: true, recipeIds: ["macarrao-molho-tomate"] }, owner)).body as Planning;
    const filter = { planningId: plan.id, eligibleRecipeIds: ["arroz-feijao-frango", "lentilha-arroz-cenoura"] };
    const result = (await suggestRecipes(filter, owner)).body as ReturnType<typeof presentSuggestions>;
    expect(result.suggestions.map(item => item.recipeId)).toEqual(["lentilha-arroz-cenoura"]);
    expect(result.nextOffset).toBeNull();
    expect((await suggestRecipes({ ...filter, eligibleRecipeIds: [] }, owner)).body).toEqual({
      source: "catalog", suggestions: [], nextOffset: null,
    });
  });

  it("rejects invalid paging and forbids reading another user's plan", async () => {
    const plan = (await createPlanning(planInput, owner)).body as Planning;
    expect((await suggestRecipes({ planningId: plan.id }, "another-user")).status).toBe(404);
    expect((await suggestRecipes({ planningId: plan.id, offset: -1 }, owner)).status).toBe(400);
    expect((await suggestRecipes({}, owner)).status).toBe(400);
  });
});

it("exige proteína principal no plano, na troca explícita e nas sugestões sem filtro do cliente", async () => {
  const input = { ...planInput, requireProteinMain: true, vegetarian: true };
  const pasta = "macarrao-molho-tomate";
  const lentils = "lentilha-arroz-cenoura";
  expect((await createPlanning({ ...input, recipeIds: [pasta] }, owner)).status).toBe(422);
  expect((await createPlanning({ ...input, mealRecipeIds: [pasta] }, owner)).status).toBe(422);
  const result = await createPlanning({ ...input, recipeIds: [lentils] }, owner);
  expect(result.status).toBe(201);
  const plan = result.body as Planning;
  expect(plan.meals.map(m => m.recipeId)).toEqual([lentils]);
  const suggestions = await allSuggestions(plan.id);
  expect(suggestions.map(r => r.recipeId)).toEqual(expect.arrayContaining(["omelete-arroz-legumes", "tofu-grelhado-arroz-cenoura"]));
  for (const suggestion of suggestions) {
    const recipe = getStore().recipes.find(candidate => candidate.id === suggestion.recipeId);
    expect(recipe?.vegetarian).toBe(true);
    expect(recipe?.ingredients.some(ingredient => ingredient.mainProtein)).toBe(true);
  }
});

it("aplica veganismo no plano e nas sugestões mesmo sem a lista de receitas do cliente", async () => {
  const input = { ...planInput, mealKind: "main", vegan: true };
  const omelette = "omelete-arroz-legumes";
  const lentils = "lentilha-arroz-cenoura";
  const pasta = "macarrao-molho-tomate";
  expect((await createPlanning({ ...input, mealRecipeIds: [omelette] }, owner)).status).toBe(422);
  const result = await createPlanning({ ...input, recipeIds: [lentils] }, owner);
  expect(result.status).toBe(201);
  const plan = result.body as Planning;
  const ids = (await allSuggestions(plan.id)).map(recipe => recipe.recipeId);
  expect(ids.sort()).toEqual(["feijao-batata-doce-cenoura", pasta, "sopa-lentilha-brocolis", "tofu-grelhado-arroz-cenoura"]);
});
