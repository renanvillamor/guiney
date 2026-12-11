-- A recipe's own icon, chosen from presets. Null means the category's icon.
alter table public.recipes
  add column icon text check (icon is null or length(icon) <= 40);
