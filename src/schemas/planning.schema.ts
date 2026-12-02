import { z } from "zod";

// Planejamento: valida orçamento, período, pessoas e preferências
export const planningInputSchema = z.object(
  {
    budget: z
      .number({ error: "O orçamento é obrigatório e deve ser um número" })
      .positive("O orçamento deve ser maior que zero")
      .max(100_000, "O orçamento máximo é R$ 100.000"),
    expectedSpend: z.number().min(0.01, "O gasto previsto deve ser de pelo menos R$ 0,01").optional(),
    periodDays: z
      .number({ error: "O período é obrigatório e deve ser um número" })
      .int("O período deve ser um número inteiro de dias")
      .min(1, "O período deve ter pelo menos 1 dia")
      .max(31, "O período máximo é de 31 dias"),
    people: z
      .number({ error: "A quantidade de pessoas é obrigatória e deve ser um número" })
      .int("A quantidade de pessoas deve ser um número inteiro")
      .min(1, "É necessário pelo menos 1 pessoa")
      .max(20, "O máximo é de 20 pessoas"),
    mealsPerDay: z
      .number({ error: "As refeições por dia devem ser um número" })
      .int("As refeições por dia devem ser um número inteiro")
      .min(1, "É necessário pelo menos 1 refeição por dia")
      .max(4, "O máximo é de 4 refeições por dia")
      .default(2),
    buyingPreference: z
      .enum(["lowest_price", "variety"], { error: "A preferência de compra deve ser lowest_price ou variety" })
      .default("lowest_price"),
    vegetarian: z.boolean({ error: "A opção vegetariana deve ser verdadeiro ou falso" }).default(false),
    appliances: z.array(z.enum(["Fogão", "Forno", "Air fryer", "Micro-ondas"])).max(4).optional(),
    restrictions: z.array(z.enum(["Peixe", "Glúten", "Vegetariano", "Vegano"])).max(4).optional(),
    market: z.string().max(100).optional(),
    vegan: z.boolean().optional(),
    mealKind: z.enum(["main", "snack"]).optional(),
    requireProteinMain: z.boolean().optional(),
    previousRecipeIds: z.array(z.string().min(1).max(150)).max(124).optional(),
    mealRecipeIds: z.array(z.string().min(1)).max(124).optional(),
    mealPortions: z.array(z.number().int().min(1).max(20)).max(124).optional(),
    dayLabels: z.array(z.string().min(1).max(40)).max(31).optional(),
    recipeIds: z.array(z.string()).optional(),
  },
  { error: "Corpo da requisição inválido" },
).refine(p => !p.mealRecipeIds || p.mealRecipeIds.length === p.periodDays * p.mealsPerDay, { path: ["mealRecipeIds"], message: "Informe uma receita por refeição" })
  .refine(p => !p.dayLabels || p.dayLabels.length === p.periodDays, { path: ["dayLabels"], message: "Informe um rótulo por dia" })
  .refine(p => !p.mealPortions || (p.mealRecipeIds && p.mealPortions.length === p.mealRecipeIds.length
    && p.mealPortions.every(count => count >= p.people)), { path: ["mealPortions"], message: "Informe as porções de cada refeição selecionada" })
  .refine(p => p.expectedSpend === undefined || p.expectedSpend <= p.budget, {
    path: ["expectedSpend"], message: "O gasto previsto deve caber no limite semanal",
  });

export type PlanningInput = z.infer<typeof planningInputSchema>;

// Marcação de item comprado
export const purchaseInputSchema = z.object(
  { purchased: z.boolean({ error: "O campo purchased deve ser verdadeiro ou falso" }) },
  { error: "Corpo da requisição inválido" },
);
