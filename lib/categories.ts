import { CATEGORIES, type Category } from '@/types/models';

/** The built-in categories in their usual order, then any the household made up. */
export function categoriesOf(
  recipes: { category: Category }[],
  ...extra: Category[]
): Category[] {
  const used = new Set([...recipes.map((recipe) => recipe.category), ...extra]);
  const custom = [...used].filter((c) => c.trim() !== '' && !CATEGORIES.includes(c as never)).sort();
  return [...CATEGORIES.filter((c) => used.has(c)), ...custom];
}

/** Every category a recipe can be given: the built-in ones, then custom ones already in use. */
export const allCategories = (recipes: { category: Category }[], ...extra: Category[]): Category[] => [
  ...CATEGORIES,
  ...categoriesOf(recipes, ...extra).filter((c) => !CATEGORIES.includes(c as never)),
];
