-- Parts of a recipe, such as "For the sauce".
alter table public.recipe_ingredients add column section text not null default '';
alter table public.recipe_steps add column section text not null default '';
