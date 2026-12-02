import type { Recipe } from "@/models/recipe";

type Ingredient = [productId: string, quantity: number, mainProtein?: true];

function recipe(
  id: string, name: string, mealKind: "main" | "snack", preparationMinutes: number,
  restrictions: string[], applianceOptions: string[][], goals: string[],
  ingredients: Ingredient[], basePreparation: string[],
): Recipe {
  return {
    id, name, mealKind, preparationMinutes, servings: 2,
    vegetarian: restrictions.includes("Vegetariano"),
    preferences: { restrictions, appliances: [...new Set(applianceOptions.flat())], applianceOptions, goals },
    ingredients: ingredients.map(([productId, quantity, mainProtein]) => ({ productId, quantity, mainProtein: !!mainProtein })),
    basePreparation,
  };
}

// Mantém o catálogo local alinhado à migration 20261202000100_expand_weekly_menu.sql.
export function weeklyRecipes(): Recipe[] {
  const stove = [["Fogão"]];
  const vegan = ["Peixe", "Glúten", "Vegetariano", "Vegano"];
  const vegetarian = ["Peixe", "Glúten", "Vegetariano"];
  const meat = ["Peixe", "Glúten"];
  return [
    recipe("frango-ensopado-batata-doce", "Frango ensopado com batata-doce", "main", 40, meat, stove,
      ["Refeição de família", "Conforto e sabor"],
      [["frango", 360, true], ["batata-doce", 320], ["tomate", 200], ["cebola", 80], ["oleo", 10]], [
        "Pique a cebola e o tomate. Descasque a batata-doce e corte-a em cubos de tamanho parecido.",
        "Doure os cubos de frango com a cebola e o óleo. Junte o tomate, a batata-doce e água suficiente para formar um caldo.",
        "Cozinhe com a panela semitampada até a batata amaciar e o frango atingir 74 °C no centro.",
      ]),
    recipe("almondegas-arroz-tomate", "Almôndegas ao molho de tomate com arroz", "main", 40, meat, stove,
      ["Refeição de família", "Conforto e sabor"],
      [["carne-moida", 350, true], ["arroz", 140], ["tomate", 300], ["cebola", 80], ["oleo", 12]], [
        "Cozinhe o arroz conforme a embalagem. Rale metade da cebola e misture à carne. Modele almôndegas pequenas.",
        "Doure as almôndegas no óleo, virando com cuidado. Junte o restante da cebola e o tomate picado.",
        "Adicione um pouco de água e cozinhe em fogo baixo até o molho encorpar e as almôndegas atingirem 71 °C no centro. Sirva com o arroz.",
      ]),
    recipe("tilapia-grelhada-arroz-cenoura", "Tilápia grelhada com arroz e cenoura", "main", 30, ["Glúten"], stove,
      ["Refeição leve", "Refeição prática"],
      [["tilapia", 350, true], ["arroz", 130], ["cenoura", 200], ["cebola", 50], ["oleo", 10]], [
        "Descongele os filés na geladeira. Rale a cenoura, pique a cebola e refogue as duas com parte do óleo.",
        "Junte o arroz e cozinhe conforme a embalagem. Seque os filés com papel-toalha.",
        "Grelhe os filés no óleo restante dos dois lados até chegarem a 63 °C no centro. Sirva com o arroz de cenoura.",
      ]),
    recipe("bife-brocolis-batata-doce", "Tiras de bife com brócolis e batata-doce", "main", 35, meat, stove,
      ["Diferente", "Refeição de família"],
      [["bife", 350, true], ["brocolis", 220], ["batata-doce", 320], ["cebola", 80], ["oleo", 12]], [
        "Cozinhe a batata-doce em cubos em água até ficar macia. Acrescente os floretes de brócolis nos últimos minutos e escorra.",
        "Corte a carne em tiras e fatie a cebola. Sele as tiras no óleo, em pequenas porções, até dourarem e chegarem a 63 °C no centro. Reserve por 3 minutos.",
        "Refogue a cebola na mesma frigideira. Junte a carne e o brócolis e sirva com a batata-doce.",
      ]),
    recipe("ovos-tomate-pure-batata-doce", "Ovos ao tomate com purê de batata-doce", "main", 30, vegetarian, stove,
      ["Conforto e sabor", "Refeição prática"],
      [["ovos", 4, true], ["batata-doce", 400], ["tomate", 240], ["cebola", 70], ["oleo", 10]], [
        "Cozinhe a batata-doce descascada até amaciar. Escorra, reserve um pouco da água do cozimento e amasse até formar um purê.",
        "Refogue a cebola e o tomate picados no óleo até obter um molho grosso. Faça quatro espaços no molho e quebre um ovo em cada um.",
        "Tampe e cozinhe em fogo baixo até claras e gemas ficarem firmes. Sirva os ovos com o purê.",
      ]),
    recipe("feijao-batata-doce-cenoura", "Feijão ensopado com batata-doce e cenoura", "main", 65, vegan, stove,
      ["Refeição de família", "Conforto e sabor"],
      [["feijao", 170, true], ["batata-doce", 270], ["cenoura", 130], ["cebola", 80], ["oleo", 10]], [
        "Deixe o feijão de molho por 8 horas na geladeira. Descarte a água e cozinhe em água nova até os grãos ficarem macios.",
        "Refogue a cebola picada no óleo. Junte a cenoura, a batata-doce em cubos e o feijão com parte do caldo.",
        "Cozinhe até os legumes ficarem macios e o caldo encorpar. Amasse uma parte do feijão na panela para engrossar, se desejar.",
      ]),
    recipe("sopa-lentilha-brocolis", "Sopa de lentilha, brócolis e cenoura", "main", 35, vegan, stove,
      ["Refeição leve", "Conforto e sabor"],
      [["lentilha", 180, true], ["brocolis", 200], ["cenoura", 200], ["tomate", 160], ["cebola", 60], ["oleo", 10]], [
        "Lave a lentilha e pique a cenoura, a cebola, o tomate e o brócolis.",
        "Refogue a cebola no óleo. Junte o tomate, a cenoura e a lentilha. Cubra com água e cozinhe até os grãos amaciarem.",
        "Acrescente o brócolis nos últimos minutos e cozinhe até ficar macio. Ajuste a consistência com água quente antes de servir.",
      ]),
    recipe("tofu-grelhado-arroz-cenoura", "Tofu grelhado com arroz soltinho e cenoura", "main", 30, vegan, stove,
      ["Diferente", "Refeição leve"],
      [["tofu", 350, true], ["arroz", 130], ["cenoura", 200], ["cebola", 70], ["oleo", 12]], [
        "Cozinhe o arroz conforme a embalagem. Escorra o tofu, seque com papel-toalha e corte em fatias grossas.",
        "Grelhe o tofu com parte do óleo até dourar dos dois lados. Na mesma frigideira, refogue a cebola e a cenoura em tiras até ficarem macias.",
        "Sirva o tofu e a cenoura sobre o arroz.",
      ]),
    recipe("creme-frio-banana-aveia", "Creme frio de banana e aveia", "snack", 15, ["Peixe", "Vegetariano"], [[]],
      ["Lanche caseiro", "Refeição prática"], [["banana", 240], ["aveia", 45], ["leite", 100]], [
        "Amasse a banana com um garfo. Misture a aveia e adicione o leite aos poucos até obter uma consistência cremosa.",
        "Deixe na geladeira por 10 minutos para hidratar a aveia e sirva frio.",
      ]),
    recipe("panqueca-cenoura-aveia", "Panquequinhas de cenoura e aveia", "snack", 20, ["Peixe", "Vegetariano"], stove,
      ["Lanche caseiro", "Refeição prática"], [["ovos", 2, true], ["cenoura", 100], ["aveia", 45], ["oleo", 6]], [
        "Rale a cenoura bem fina e misture com os ovos batidos e a aveia. Deixe a massa descansar por 5 minutos.",
        "Aqueça uma frigideira com o óleo e espalhe colheradas da massa. Vire quando as bordas firmarem e doure até a massa cozinhar por dentro.",
      ]),
    recipe("bolinho-batata-doce-aveia", "Bolinho assado de batata-doce e aveia", "snack", 35, ["Peixe", "Vegetariano", "Vegano"],
      [["Fogão", "Forno"], ["Fogão", "Air fryer"]], ["Lanche caseiro", "Diferente"],
      [["batata-doce", 300], ["aveia", 45], ["oleo", 8]], [
        "Cozinhe a batata-doce descascada no fogão até amaciar. Escorra, amasse e misture com a aveia. Modele bolinhos achatados e pincele com óleo.",
        "Asse a 200 °C no forno por cerca de 20 minutos ou a 190 °C na Airfry por 12 a 15 minutos. Vire na metade e retire quando dourar.",
      ]),
    recipe("tofu-tomate-frio", "Salada fria de tofu com tomate", "snack", 10, vegan, [[]],
      ["Lanche caseiro", "Refeição leve"], [["tofu", 240, true], ["tomate", 180], ["cebola", 25], ["oleo", 8]], [
        "Escorra o tofu pronto para consumo e corte em cubos. Lave e pique o tomate e fatie a cebola bem fina.",
        "Misture tudo com o óleo. Leve à geladeira até a hora de servir.",
      ]),
  ];
}
