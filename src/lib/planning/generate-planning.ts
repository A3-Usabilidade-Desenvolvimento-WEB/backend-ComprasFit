import { isVeganRecipe, matchesKitchen } from "@/data/recipe-preferences";
import { calculateSubtotal, calculateTotal } from "@/lib/budget/calculate-budget";
import { calculatePackages } from "@/lib/budget/calculate-packages";
import { checkBudget } from "@/lib/budget/validate-budget";
import { AppError } from "@/lib/errors";
import { reaisToCents } from "@/lib/money";
import { mealKind } from "@/lib/planning/meal-kind";
import { hasProteinMain, isMainProtein } from "@/lib/planning/protein";
import { groupIngredients } from "@/lib/planning/group-ingredients";
import { searchMenu } from "@/lib/planning/search-menu";
import { spendingTarget } from "@/lib/planning/spending-target";
import type { PlanningDraft, PlanningMeal, PlanningParams, ShoppingItem } from "@/models/planning";
import type { Price } from "@/models/price";
import type { Product } from "@/models/product";
import type { Recipe } from "@/models/recipe";

export interface Catalog {
  products: Map<string, Product>;
  prices: Map<string, Price>;
}

interface ScheduledMeal {
  day: number;
  slot: number;
  recipe: Recipe;
}

// Calcula o custo proporcional de uma porção da receita (em centavos)
function costPerServing(recipe: Recipe, catalog: Catalog): number {
  const total = recipe.ingredients.reduce((sum, ingredient) => {
    const product = catalog.products.get(ingredient.productId);
    const price = catalog.prices.get(ingredient.productId);
    if (!product || !price) return sum;
    return sum + (ingredient.quantity / product.packageSize) * price.priceCents;
  }, 0);
  return total / recipe.servings;
}

// Filtra as receitas pelas preferências e ordena conforme a preferência de compra
export function selectRecipes(params: PlanningParams, recipes: Recipe[], catalog: Catalog): Recipe[] {
  let selected = recipes;

  if (params.recipeIds && params.recipeIds.length > 0) {
    const ids = new Set(params.recipeIds);
    const unknown = params.recipeIds.filter((id) => !recipes.some((recipe) => recipe.id === id));
    if (unknown.length > 0) {
      throw new AppError(422, `Receitas não encontradas: ${unknown.join(", ")}`);
    }
    selected = selected.filter((recipe) => ids.has(recipe.id));
    if (params.mealKind) {
      const order = new Map([...ids].map((id, index) => [id, index]));
      selected.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    }
  }

  selected = selected.filter(recipe => matchesKitchen(recipe, params));

  if (params.vegetarian) {
    selected = selected.filter((recipe) => recipe.vegetarian);
  }

  if (params.vegan) {
    selected = selected.filter(isVeganRecipe);
  }

  if (params.requireProteinMain) {
    selected = selected.filter(recipe => hasProteinMain(recipe, catalog.products));
  }

  if (params.mealKind) {
    selected = selected.filter(recipe => mealKind(recipe, catalog.products) === params.mealKind);
  }

  if (selected.length === 0) {
    throw new AppError(422, "Nenhuma receita disponível para as preferências informadas");
  }

  if (params.buyingPreference === "lowest_price") {
    return [...selected].sort((a, b) => costPerServing(a, catalog) - costPerServing(b, catalog));
  }
  return params.mealKind ? orderForVariety(selected, catalog) : selected;
}

// Distribui as receitas pelos dias e refeições em rodízio
export function scheduleMeals(params: PlanningParams, recipes: Recipe[]): ScheduledMeal[] {
  const totalMeals = params.periodDays * params.mealsPerDay;
  const meals: ScheduledMeal[] = [];

  for (let index = 0; index < totalMeals; index++) {
    const id = params.mealRecipeIds?.[index];
    const recipe = id ? recipes.find(candidate => candidate.id === id) : recipes[index % recipes.length];
    if (!recipe) throw new AppError(422, "Receita incompatível com o planejamento");
    meals.push({
      day: Math.floor(index / params.mealsPerDay) + 1,
      slot: (index % params.mealsPerDay) + 1,
      recipe,
    });
  }
  return meals;
}

// Transforma as quantidades necessárias em itens da lista de compras
function buildShoppingItems(needs: Map<string, number>, catalog: Catalog): ShoppingItem[] {
  const items: Omit<ShoppingItem, "id">[] = [];

  for (const [productId, quantityNeeded] of needs) {
    const product = catalog.products.get(productId);
    if (!product) throw new AppError(422, `Produto não cadastrado: ${productId}`);

    const price = catalog.prices.get(productId);
    if (!price) throw new AppError(422, `Sem preço cadastrado para ${product.name}`);

    const { packages, leftover } = calculatePackages(quantityNeeded, product.packageSize);
    items.push({
      productId,
      productName: product.name,
      category: product.category,
      unit: product.unit,
      quantityNeeded,
      packageSize: product.packageSize,
      packages,
      leftover,
      unitPriceCents: price.priceCents,
      subtotalCents: calculateSubtotal(packages, price.priceCents),
      priceReference: { store: price.store, date: price.updatedAt, url: price.source?.startsWith("https://") ? price.source : null },
      purchased: false,
    });
  }

  // Ordena por categoria e nome para facilitar a compra no mercado
  items.sort(
    (a, b) => a.category.localeCompare(b.category, "pt-BR") || a.productName.localeCompare(b.productName, "pt-BR"),
  );
  return items.map((item, index) => ({ id: `item-${index + 1}`, ...item }));
}

function orderForVariety(recipes: Recipe[], catalog: Catalog): Recipe[] {
  const usedBySource = new Map<string, number>();
  const ranked = recipes.map(recipe => {
    const source = recipe.ingredients.find(ingredient =>
      isMainProtein(ingredient, catalog.products.get(ingredient.productId)))?.productId ?? "";
    const repeats = usedBySource.get(source) ?? 0;
    usedBySource.set(source, repeats + 1);
    return { recipe, repeats };
  });
  return ranked.sort((a, b) => a.repeats - b.repeats).map(entry => entry.recipe);
}

function planBasket(scheduled: ScheduledMeal[], portions: number[], catalog: Catalog) {
  const needs = groupIngredients(scheduled.map(({ recipe }, index) => ({ recipe, people: portions[index]! })));
  const items = buildShoppingItems(needs, catalog);
  return { scheduled, portions: portions.slice(), items, totalCents: calculateTotal(items) };
}

// Increase the batch yield only when ordinary servings cannot fill the requested range.
function fitPortions(params: PlanningParams, recipes: Recipe[], catalog: Catalog, budgetCents: number) {
  const menu = params.mealRecipeIds ? recipes : searchMenu(params, recipes, catalog, budgetCents);
  const scheduled = scheduleMeals(params, menu);
  let best = planBasket(scheduled, params.mealPortions ?? scheduled.map(() => params.people), catalog);
  const { targetCents, minimumCents, maximumCents } = spendingTarget(params.expectedSpend, budgetCents);
  if (params.mealRecipeIds || best.totalCents >= minimumCents) return best;

  function tryBatch(meals: ScheduledMeal[], count: number) {
    const portions = meals.map(() => count - 1);
    for (let index = 0; index <= meals.length; index++) {
      if (index > 0) portions[index - 1] = count;
      const candidate = planBasket(meals, portions, catalog);
      if (candidate.totalCents > budgetCents) break;
      if (Math.abs(candidate.totalCents - targetCents) < Math.abs(best.totalCents - targetCents)) best = candidate;
      if (best.totalCents >= minimumCents && best.totalCents <= maximumCents) return true;
      if (candidate.totalCents > maximumCents) break;
    }
    return false;
  }

  for (let count = params.people + 1; count <= 20; count++) {
    if (tryBatch(scheduled, count)) break;
    if (recipes.length > 1) {
      const menuAtYield = searchMenu({ ...params, people: count }, recipes, catalog, budgetCents);
      if (tryBatch(scheduleMeals(params, menuAtYield), count)) break;
    }
  }
  return best;
}

// Gera o planejamento completo: refeições, lista de compras, total e checagem do orçamento
export function generatePlanning(params: PlanningParams, allRecipes: Recipe[], catalog: Catalog): PlanningDraft {
  const recipes = selectRecipes(params, allRecipes, catalog);
  const budgetCents = reaisToCents(params.budget);
  const { scheduled, portions, items, totalCents } = fitPortions(params, recipes, catalog, budgetCents);
  const check = checkBudget(totalCents, budgetCents);

  const meals: PlanningMeal[] = scheduled.map(({ day, slot, recipe }) => ({
    day,
    slot,
    recipeId: recipe.id,
    recipeName: recipe.name,
  }));

  return {
    params: portions.some(count => count > params.people) ? { ...params, mealPortions: portions } : params,
    budgetCents,
    meals,
    shoppingList: { items, totalCents },
    fitsBudget: check.fits,
    differenceCents: check.differenceCents,
  };
}
