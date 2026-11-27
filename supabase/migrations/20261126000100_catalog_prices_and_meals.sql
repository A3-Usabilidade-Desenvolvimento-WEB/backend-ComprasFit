-- Cotações observadas na loja online Supernosso (BH), em reais por embalagem.
-- Quantidades das receitas continuam em g, ml ou unidades, para duas porções.
alter table public.prices add column if not exists package_quantity numeric,
  add column if not exists unit text;
update public.prices pr set package_quantity=p.package_quantity, unit=p.unit
from public.products p where p.id=pr.product_id and pr.package_quantity is null;

update public.products p set name=v.name, normalized_name=v.normalized_name, package_quantity=v.size
from (values
  ('carne-moida', 'Patinho moído Supernosso 450 g', 'patinho moido supernosso 450 g', 450),
  ('batata-doce', 'Batata-doce roxa 500 g', 'batata-doce roxa 500 g', 500),
  ('tomate', 'Tomate italiano Supernosso 500 g', 'tomate italiano supernosso 500 g', 500),
  ('ovos', 'Ovos brancos Graciana 10 unidades', 'ovos brancos graciana 10 unidades', 10)
) v(id,name,normalized_name,size) where p.id=v.id;

insert into public.products(id, name, normalized_name, category_id, food_role, package_quantity, unit)
select v.id,v.name,v.normalized_name,c.id,v.role,v.size,'g'
from (values
  ('tofu', 'Tofu Samurai natural 300 g', 'tofu samurai natural 300 g', 'Grãos', 'Proteína vegetal', 300),
  ('flocao', 'Flocão de milho Pachá 500 g', 'flocao de milho pacha 500 g', 'Grãos', 'Carboidrato', 500),
  ('tilapia', 'Filé de tilápia Três Marias 500 g', 'file de tilapia tres marias 500 g', 'Carnes', 'Proteína animal', 500),
  ('bife', 'Bife de chã de dentro resfriado 500 g', 'bife de cha de dentro resfriado 500 g', 'Carnes', 'Proteína animal', 500),
  ('arroz-integral', 'Arroz integral Camil 1 kg', 'arroz integral camil 1 kg', 'Grãos', 'Carboidrato', 1000),
  ('grao-bico-pronto', 'Grão-de-bico em conserva 170 g drenados', 'grao-de-bico em conserva 170 g drenados', 'Grãos', 'Proteína vegetal', 170)
) v(id,name,normalized_name,category,role,size) join public.categories c on c.name=v.category
on conflict (id) do nothing;

insert into public.prices(product_id,store_id,price_cents,updated_at,source,package_quantity,unit)
select p.id,s.id,v.cents,date '2026-11-26','https://www.supernosso.com/' || v.path,p.package_quantity,p.unit
from (values
  ('tofu', 2999, 'viver-bem/veganos'),
  ('flocao', 319, 'mercearia/farinhas/farinhas-de-milho'),
  ('tilapia', 3299, 'congelado?map=ft'),
  ('bife', 3650, 'picanha?map=ft'),
  ('arroz-integral', 899, 'camil'),
  ('grao-bico-pronto', 599, 'salsaretti'),
  ('arroz', 2999, 'arroz%201kg?map=ft'),
  ('frango', 1999, 'file%20peito?_q=file+peito&map=ft'),
  ('carne-moida', 3499, 'patinho%20moido?map=ft'),
  ('cebola', 899, 'hortifruti/legumes?page=6'),
  ('banana', 799, 'hortifruti'),
  ('batata-doce', 400, 'hortifruti'),
  ('cenoura', 399, 'hortifruti'),
  ('tomate', 1150, 'hortifruti'),
  ('ovos', 1099, 'hortifruti'),
  ('aveia', 599, 'aveias'),
  ('feijao', 899, 'mercearia/feijao/feijao-carioca'),
  ('oleo', 799, 'mercearia/oleos'),
  ('molho-tomate', 249, 'mercearia/molhos-e-condimentos?page=15'),
  ('lentilha', 1499, 'viver-bem/farinhas-e-graos/lentilha'),
  ('leite', 999, 'leitissimo'),
  ('macarrao', 319, 'mercearia/massas/massas-semola')
) v(id,cents,path) join public.products p on p.id=v.id
join public.stores s on s.name='Supernosso'
where not exists (select 1 from public.prices old where old.product_id=p.id and old.store_id=s.id
  and old.updated_at=date '2026-11-26' and old.source='https://www.supernosso.com/' || v.path);

alter table public.recipes add column if not exists meal_kind text check (meal_kind in ('main','snack','side'));

insert into public.recipes(id,name,meal_kind,preparation_minutes,servings,vegetarian,preparation_steps,preferences) values
  ('creme-tofu-cenoura', 'Creme de tofu com palitos de cenoura', 'snack', 8, 2, true, '["Lave a cenoura e corte em palitos finos.","Escorra o tofu pronto para consumo. Amasse bem com um garfo, o óleo e uma colher de água até formar um creme. Sirva frio com os palitos."]'::jsonb, '{"appliances":[],"applianceOptions":[[]],"restrictions":["Peixe","Glúten","Vegetariano","Vegano"],"goals":["Lanche caseiro"]}'::jsonb),
  ('palitos-tofu-flocao', 'Palitos de tofu com crosta de milho', 'snack', 28, 2, true, '["Escorra o tofu, seque e corte em bastões. Umedeça o flocão com um pouco de água, pincele os bastões com óleo e pressione-os nos flocos.","Na Airfry, distribua em uma camada e asse a 190 °C por 12 a 16 minutos, virando na metade.","No forno, use uma assadeira e asse a 210 °C por 20 a 25 minutos, virando uma vez, até dourar. Escolha um dos dois métodos."]'::jsonb, '{"appliances":["Air fryer","Forno"],"applianceOptions":[["Air fryer"],["Forno"]],"restrictions":["Peixe","Glúten","Vegetariano","Vegano"],"goals":["Lanche caseiro"]}'::jsonb),
  ('cuscuz-tofu-tomate', 'Cuscuz de milho com tofu e tomate', 'snack', 16, 2, true, '["Hidrate o flocão com cerca de 90 ml de água por 8 minutos. Esfarele o tofu pronto para consumo e pique o tomate.","No micro-ondas, coloque o milho em uma tigela própria com tampa ventilada. Cozinhe por 2 a 3 minutos, verificando a cada minuto, até ficar macio.","No fogão, use uma cuscuzeira com água abaixo da grade e cozinhe o milho no vapor por 8 a 10 minutos. Solte com garfo e cubra com o tofu e o tomate."]'::jsonb, '{"appliances":["Micro-ondas","Fogão"],"applianceOptions":[["Micro-ondas"],["Fogão"]],"restrictions":["Peixe","Glúten","Vegetariano","Vegano"],"goals":["Lanche caseiro"]}'::jsonb),
  ('bife-acebolado-arroz', 'Bife acebolado com arroz e tomate', 'main', 32, 2, false, '["Cozinhe o arroz em água até ficar macio. Fatie a cebola e o tomate.","Aqueça o óleo na frigideira e doure os bifes dos dois lados até o ponto desejado. Reserve e doure as rodelas de cebola na mesma frigideira.","Sirva os bifes sob a cebola com o arroz e as fatias de tomate."]'::jsonb, '{"appliances":["Fogão"],"applianceOptions":[["Fogão"]],"restrictions":["Peixe","Glúten"],"goals":["Diferente","Refeição de família"]}'::jsonb),
  ('frango-assado-cenoura', 'Frango assado com cenoura e batata-doce', 'main', 45, 2, false, '["Corte a batata e a cenoura em cubos pequenos. Divida o peito em dois filés de espessura uniforme. Envolva tudo com óleo.","No forno preaquecido a 200 °C, asse os legumes por 10 minutos, junte o frango e asse por mais 20 a 25 minutos.","Na Airfry a 190 °C, inicie com os legumes por 8 minutos. Junte o frango e asse por mais 15 a 20 minutos, virando na metade. Em ambos os métodos, confirme 74 °C no centro do filé antes de fatiar e servir."]'::jsonb, '{"appliances":["Forno","Air fryer"],"applianceOptions":[["Forno"],["Air fryer"]],"restrictions":["Peixe","Glúten"],"goals":["Diferente","Refeição de família"]}'::jsonb),
  ('tilapia-tomate', 'Tilápia ao forno com tomate e cenoura', 'main', 36, 2, false, '["Descongele o peixe na geladeira. Corte a cenoura em bastões finos e misture com metade do óleo. Asse a 200 °C por 12 minutos.","Junte os filés, a cebola e o tomate em rodelas com o óleo restante. Asse por mais 15 a 20 minutos, até o peixe ficar opaco e se separar em lascas."]'::jsonb, '{"appliances":["Forno"],"applianceOptions":[["Forno"]],"restrictions":["Glúten"],"goals":["Diferente","Refeição de família"]}'::jsonb),
  ('tofu-assado-integral', 'Tofu assado com brócolis e arroz integral', 'main', 45, 2, true, '["Cozinhe o arroz integral no fogão conforme a embalagem. Nos minutos finais, cozinhe os floretes de brócolis no vapor até ficarem macios.","Seque o tofu, corte em cubos e envolva com óleo. Asse no forno a 210 °C por 20 a 25 minutos, virando os cubos na metade. Sirva junto com o arroz e o brócolis."]'::jsonb, '{"appliances":["Fogão","Forno"],"applianceOptions":[["Fogão","Forno"]],"restrictions":["Peixe","Glúten","Vegetariano","Vegano"],"goals":["Diferente","Refeição de família"]}'::jsonb),
  ('grao-bico-crocante', 'Grão-de-bico crocante', 'snack', 30, 2, true, '["Escorra e enxágue o grão-de-bico já cozido. Seque bem com um pano limpo e misture com o óleo.","Na Airfry, espalhe no cesto e asse a 190 °C por 12 a 16 minutos, agitando algumas vezes.","No forno, distribua em uma assadeira e asse a 200 °C por 22 a 30 minutos, mexendo na metade. Retire quando dourar e deixe esfriar para ficar crocante."]'::jsonb, '{"appliances":["Air fryer","Forno"],"applianceOptions":[["Air fryer"],["Forno"]],"restrictions":["Peixe","Glúten","Vegetariano","Vegano"],"goals":["Lanche caseiro"]}'::jsonb)
on conflict (id) do update set meal_kind=excluded.meal_kind, preferences=excluded.preferences,
  preparation_steps=excluded.preparation_steps, preparation_minutes=excluded.preparation_minutes;

insert into public.recipe_ingredients(recipe_id,product_id,quantity,unit,main_protein)
select v.recipe,v.product,v.qty,p.unit,v.protein from (values
  ('creme-tofu-cenoura', 'tofu', 200, true),
  ('creme-tofu-cenoura', 'cenoura', 170, false),
  ('creme-tofu-cenoura', 'oleo', 5, false),
  ('palitos-tofu-flocao', 'tofu', 240, true),
  ('palitos-tofu-flocao', 'flocao', 45, false),
  ('palitos-tofu-flocao', 'oleo', 10, false),
  ('cuscuz-tofu-tomate', 'tofu', 180, true),
  ('cuscuz-tofu-tomate', 'flocao', 90, false),
  ('cuscuz-tofu-tomate', 'tomate', 80, false),
  ('bife-acebolado-arroz', 'bife', 320, true),
  ('bife-acebolado-arroz', 'arroz', 130, false),
  ('bife-acebolado-arroz', 'cebola', 100, false),
  ('bife-acebolado-arroz', 'tomate', 160, false),
  ('bife-acebolado-arroz', 'oleo', 10, false),
  ('frango-assado-cenoura', 'frango', 340, true),
  ('frango-assado-cenoura', 'cenoura', 160, false),
  ('frango-assado-cenoura', 'batata-doce', 300, false),
  ('frango-assado-cenoura', 'oleo', 12, false),
  ('tilapia-tomate', 'tilapia', 340, true),
  ('tilapia-tomate', 'tomate', 180, false),
  ('tilapia-tomate', 'cebola', 60, false),
  ('tilapia-tomate', 'cenoura', 250, false),
  ('tilapia-tomate', 'oleo', 10, false),
  ('tofu-assado-integral', 'tofu', 300, true),
  ('tofu-assado-integral', 'brocolis', 250, false),
  ('tofu-assado-integral', 'arroz-integral', 130, false),
  ('tofu-assado-integral', 'oleo', 12, false),
  ('grao-bico-crocante', 'grao-bico-pronto', 170, true),
  ('grao-bico-crocante', 'oleo', 6, false)
) v(recipe,product,qty,protein) join public.products p on p.id=v.product
on conflict (recipe_id,product_id) do update set quantity=excluded.quantity,unit=excluded.unit,main_protein=excluded.main_protein;

alter table public.planning_items add column if not exists price_reference jsonb;

create or replace function public.comprasfit_catalog() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with products as (
    select p.id,p.name,c.name as category,p.food_role as "foodRole",p.unit,p.package_quantity as "packageSize"
    from public.products p join public.categories c on c.id=p.category_id
    where p.active and p.package_quantity > 0 and p.unit in ('ml','g','un')
  ), prices as (
    select distinct on (pr.product_id) pr.id,pr.product_id as "productId",
      pr.source,pr.price_cents as "priceCents",pr.updated_at as "updatedAt",coalesce(s.name,'') as store
    from public.prices pr join products p on p.id=pr.product_id left join public.stores s on s.id=pr.store_id
    where (pr.package_quantity is null or (pr.package_quantity=p."packageSize" and pr.unit=p.unit))
    order by pr.product_id,pr.updated_at desc,pr.price_cents,pr.id
  ), recipes as (
    select r.id,r.name,r.servings,r.vegetarian,r.preparation_steps as "basePreparation",
      r.preparation_minutes as "preparationMinutes",r.preferences,r.meal_kind as "mealKind",
      jsonb_agg(jsonb_build_object('productId',i.product_id,'quantity',i.quantity,'mainProtein',i.main_protein) order by i.product_id) as ingredients
    from public.recipes r join public.recipe_ingredients i on i.recipe_id=r.id
    left join products p on p.id=i.product_id
    where r.base_recipe group by r.id having bool_and(p.id is not null)
  )
  select jsonb_build_object('products',coalesce((select jsonb_agg(products order by id) from products),'[]'),
    'prices',coalesce((select jsonb_agg(prices) from prices),'[]'),
    'recipes',coalesce((select jsonb_agg(recipes order by id) from recipes),'[]'));
$$;

create or replace function public.save_comprasfit_plan(owner_id uuid, plan jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare plan_id uuid := (plan->>'id')::uuid;
  params jsonb := plan->'params';
begin
  insert into public.plannings(id, user_id, created_at, budget_cents, period_days, people,
    meals_per_day, buying_preference, vegetarian, total_cents, difference_cents, fits_budget, extra_params)
  values(plan_id, owner_id, (plan->>'createdAt')::timestamptz, (plan->>'budgetCents')::int,
    (params->>'periodDays')::int, (params->>'people')::int, (params->>'mealsPerDay')::int,
    params->>'buyingPreference', (params->>'vegetarian')::boolean,
    (plan->'shoppingList'->>'totalCents')::int, (plan->>'differenceCents')::int,
    (plan->>'fitsBudget')::boolean, params - array['budget','periodDays','people','mealsPerDay','buyingPreference','vegetarian']);
  insert into public.planning_meals(planning_id, day, slot, recipe_id, recipe_name)
  select plan_id, day, slot, "recipeId", "recipeName"
  from jsonb_to_recordset(plan->'meals') m(day int, slot int, "recipeId" text, "recipeName" text);
  insert into public.planning_items(planning_id,id,product_id,product_name,category,unit,quantity_needed,
    package_size,packages,leftover,unit_price_cents,subtotal_cents,purchased,price_reference)
  select plan_id,id,"productId","productName",category,unit,"quantityNeeded","packageSize",
    packages,leftover,"unitPriceCents","subtotalCents",purchased,"priceReference"
  from jsonb_to_recordset(plan->'shoppingList'->'items') i(id text,"productId" text,"productName" text,
    category text,unit text,"quantityNeeded" numeric,"packageSize" numeric,packages int,leftover numeric,
    "unitPriceCents" int,"subtotalCents" int,purchased boolean,"priceReference" jsonb);
end $$;

create or replace function public.read_comprasfit_plans(owner_id uuid, plan_id uuid default null)
returns setof jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id',p.id,'createdAt',p.created_at,'budgetCents',p.budget_cents,
    'differenceCents',p.difference_cents,'fitsBudget',p.fits_budget,
    'params',p.extra_params || jsonb_build_object('budget',p.budget_cents / 100.0,'periodDays',p.period_days,
      'people',p.people,'mealsPerDay',p.meals_per_day,'buyingPreference',p.buying_preference,'vegetarian',p.vegetarian),
    'meals',coalesce((select jsonb_agg(jsonb_build_object('day',m.day,'slot',m.slot,'recipeId',m.recipe_id,
      'recipeName',m.recipe_name) order by m.day,m.slot) from public.planning_meals m where m.planning_id=p.id),'[]'),
    'shoppingList',jsonb_build_object('totalCents',p.total_cents,'items',coalesce((select jsonb_agg(
      jsonb_build_object('id',i.id,'productId',i.product_id,'productName',i.product_name,'category',i.category,
        'unit',i.unit,'quantityNeeded',i.quantity_needed,'packageSize',i.package_size,'packages',i.packages,
        'leftover',i.leftover,'unitPriceCents',i.unit_price_cents,'subtotalCents',i.subtotal_cents,
        'priceReference',i.price_reference,'purchased',i.purchased) order by i.category,i.product_name)
      from public.planning_items i where i.planning_id=p.id),'[]')) )
  from public.plannings p where p.user_id=owner_id and (plan_id is null or p.id=plan_id)
  order by p.created_at desc,p.id;
$$;
