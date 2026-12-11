import { DEFAULT_SLOTS, sampleDrafts, seed, SEED_STAMP } from '@/db/seed';
import { readSettings, writeSettings } from '@/db/settings';
import { migrate } from '@/db/migrations';

import { testDatabase } from './helpers';

const draft = () => ({ ...sampleDrafts()[0]! });

describe('schema', () => {
  it('migrates once and can be run again', async () => {
    const { db } = await testDatabase();
    await migrate(db);
    expect(await db.first('PRAGMA user_version')).toEqual({ user_version: 6 });
  });

  it('turns sample viands into main dishes on upgrade, but not edited ones', async () => {
    const { db, repos } = await testDatabase();
    await seed(db, repos);
    const category = async (title: string) =>
      (await repos.recipes.list()).find((r) => r.title === title)!.category;
    const tinola = (await repos.recipes.list()).find((r) => r.title === 'Tinolang manok')!;
    const draftOf = sampleDrafts().find((d) => d.title === 'Tinolang manok')!;
    await repos.recipes.update(tinola.id, { ...draftOf, category: 'soup' });
    await db.tx(async (sql) => {
      await sql.run('ALTER TABLE recipes DROP COLUMN icon');
      await sql.run('ALTER TABLE recipes DROP COLUMN source_url');
      await sql.run('ALTER TABLE recipe_ingredients DROP COLUMN section');
      await sql.run('ALTER TABLE recipe_steps DROP COLUMN section');
      await sql.run("UPDATE recipes SET category = 'dinner' WHERE title = 'Chicken adobo'");
      await sql.run('PRAGMA user_version = 2');
    });
    await migrate(db);
    expect(await category('Chicken adobo')).toBe('main');
    expect(await category('Tinolang manok')).toBe('soup');
    expect(await category('Pancit bihon')).toBe('lunch');
    expect((await repos.recipes.list()).filter((r) => r.updated_at === SEED_STAMP)).toHaveLength(9);
  });

  it('gives lunch and dinner two dishes when an older database upgrades', async () => {
    const { db, repos } = await testDatabase();
    for (const [order, name] of ['Breakfast', 'Lunch', ' dinner ', 'Snack'].entries()) {
      await repos.slots.add({ name, order, dishes: 1 });
    }
    await db.tx(async (sql) => {
      await sql.run('ALTER TABLE meal_slots DROP COLUMN dishes');
      await sql.run('ALTER TABLE recipes DROP COLUMN icon');
      await sql.run('ALTER TABLE recipes DROP COLUMN source_url');
      await sql.run('ALTER TABLE recipe_ingredients DROP COLUMN section');
      await sql.run('ALTER TABLE recipe_steps DROP COLUMN section');
      await sql.run('PRAGMA user_version = 1');
    });
    const before = await db.all('SELECT id, updated_at FROM meal_slots ORDER BY "order"');
    await migrate(db);
    expect((await repos.slots.list()).map((s) => s.dishes)).toEqual([1, 2, 2, 1]);
    expect(await db.all('SELECT id, updated_at FROM meal_slots ORDER BY "order"')).toEqual(before);
  });

  it('seeds slots, two members and ten recipes', async () => {
    const { db, repos } = await testDatabase();
    await seed(db, repos);
    const slots = await repos.slots.list();
    expect(slots.map((s) => s.name)).toEqual(DEFAULT_SLOTS);
    expect(slots.map((s) => s.dishes)).toEqual([1, 2, 2, 1]);
    expect(await repos.members.list()).toHaveLength(2);
    const recipes = await repos.recipes.list();
    expect(recipes).toHaveLength(10);
    for (const title of ['Chicken adobo', 'Sinigang na baboy', 'Tinolang manok']) {
      expect(recipes.map((r) => r.title)).toContain(title);
    }
    expect(recipes.every((r) => r.ingredients.length > 0 && r.steps.length > 0)).toBe(true);
    expect((await readSettings(db)).seeded).toBe(true);
  });

  it('rolls back a failed transaction and keeps working', async () => {
    const { db } = await testDatabase();
    await expect(
      db.tx(async (sql) => {
        await writeSettings(sql, { theme: 'dark' });
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect(await readSettings(db)).toEqual({});
    await writeSettings(db, { theme: 'light' });
    expect((await readSettings(db)).theme).toBe('light');
  });
});

describe('recipes', () => {
  it('round-trips lists, numbers and order', async () => {
    const { repos } = await testDatabase();
    const id = await repos.recipes.add(draft());
    const [saved] = await repos.recipes.list();
    expect(saved).toMatchObject({ id, title: 'Chicken adobo', tags: ['classic', 'one pot'], carbs_g: 6 });
    expect(saved!.ingredients.map((i) => i.name)).toEqual(draft().ingredients.map((i) => i.name));
    expect(saved!.steps.map((s) => s.instruction)).toEqual(draft().steps);
  });

  it('keeps row identity when editing, and drops removed lines', async () => {
    const { repos } = await testDatabase();
    const id = await repos.recipes.add(draft());
    const before = (await repos.recipes.list())[0]!;
    const edited = draft();
    edited.ingredients = edited.ingredients.slice(0, 2).map((i) => ({ ...i, note: 'changed' }));
    edited.steps = ['Only step'];
    await repos.recipes.update(id, edited);
    const after = (await repos.recipes.list())[0]!;
    expect(after.ingredients.map((i) => i.id)).toEqual(before.ingredients.slice(0, 2).map((i) => i.id));
    expect(after.ingredients.every((i) => i.note === 'changed')).toBe(true);
    expect(after.steps.map((s) => s.instruction)).toEqual(['Only step']);
  });

  it('remembers where a recipe came from', async () => {
    const { repos } = await testDatabase();
    const id = await repos.recipes.add({ ...draft(), source_url: 'https://example.com/adobo' });
    await repos.recipes.update(id, { ...draft(), title: 'Edited', source_url: 'https://example.com/adobo' });
    expect((await repos.recipes.list())[0]).toMatchObject({ title: 'Edited', source_url: 'https://example.com/adobo' });
  });

  it('keeps the parts of a recipe, and changes them in place', async () => {
    const { repos } = await testDatabase();
    const parted = {
      ...draft(),
      ingredients: draft().ingredients.map((line, index) => ({ ...line, section: index < 2 ? 'Marinade' : '' })),
      stepSections: draft().steps.map((_, index) => (index === 0 ? 'Marinade' : 'Stew')),
    };
    const id = await repos.recipes.add(parted);
    const saved = (await repos.recipes.list())[0]!;
    expect(saved.ingredients.map((line) => line.section).slice(0, 3)).toEqual(['Marinade', 'Marinade', '']);
    expect(saved.steps.map((step) => step.section)).toEqual(parted.stepSections);
    await repos.recipes.update(id, { ...parted, stepSections: parted.stepSections.map(() => '') });
    const after = (await repos.recipes.list())[0]!;
    expect(after.steps.every((step) => step.section === '')).toBe(true);
    expect(after.steps.map((step) => step.id)).toEqual(saved.steps.map((step) => step.id));
  });

  it('copies independently', async () => {
    const { repos } = await testDatabase();
    const original = await repos.recipes.add(draft());
    const copy = await repos.recipes.add({
      ...draft(),
      title: 'Chicken adobo (My version)',
      copied_from_recipe_id: original,
    });
    await repos.recipes.update(copy, { ...draft(), title: 'Mine', steps: ['New'], copied_from_recipe_id: original });
    const rows = await repos.recipes.list();
    expect(rows.find((r) => r.id === original)!.steps).toHaveLength(draft().steps.length);
    expect(rows.find((r) => r.id === copy)).toMatchObject({ title: 'Mine', copied_from_recipe_id: original });
  });

  it('soft deletes, leaving plans and pre-cooked meals consistent', async () => {
    const { db, repos } = await testDatabase();
    const id = await repos.recipes.add(draft());
    const meal = await repos.precooked.add({ name: 'Adobo', recipe_id: id, prepared_on: '2026-11-24', expiry_date: null, notes: '' });
    const plan = await repos.plans.add({ start_date: '2026-11-23', end_date: '2026-11-29', member_ids: [] });
    await repos.plans.addEntries(plan.id, [{ date: '2026-11-24', slot_id: 's', recipe_id: id, precooked_meal_id: null, locked: false }]);
    await repos.recipes.remove(id);
    expect(await repos.recipes.list()).toEqual([]);
    expect(await repos.plans.listEntries()).toEqual([]);
    expect((await repos.precooked.list())[0]).toMatchObject({ id: meal.id, recipe_id: null });
    expect(await db.first('SELECT COUNT(*) AS n FROM recipes WHERE deleted_at IS NOT NULL')).toEqual({ n: 1 });
  });
});

describe('plans', () => {
  const entry = { date: '2026-11-24', slot_id: 's', recipe_id: 'r1', precooked_meal_id: null, locked: false };
  const dishes = async (repos: Awaited<ReturnType<typeof testDatabase>>['repos']) =>
    (await repos.plans.listEntries()).map((r) => r.recipe_id ?? r.precooked_meal_id);

  it('a meal holds several dishes, each once', async () => {
    const { repos } = await testDatabase();
    await repos.plans.addEntries('p', [entry]);
    await repos.plans.addEntries('p', [
      { ...entry, recipe_id: 'r2' },
      { ...entry, recipe_id: null, precooked_meal_id: 'm' },
      entry,
    ]);
    expect(await dishes(repos)).toEqual(['r1', 'r2', 'm']);
    await repos.plans.addEntries('p', [{ ...entry, date: '2026-11-25' }]);
    expect(await dishes(repos)).toHaveLength(4);
  });

  it('swapping or removing one dish leaves the others', async () => {
    const { repos } = await testDatabase();
    await repos.plans.addEntries('p', [entry, { ...entry, recipe_id: 'r2' }]);
    const [first, second] = await repos.plans.listEntries();
    await repos.plans.setLocked(first!.id, true);
    await repos.plans.swapEntry(first!.id, { recipe_id: null, precooked_meal_id: 'm' });
    expect(await dishes(repos)).toEqual(['m', 'r2']);
    expect((await repos.plans.listEntries())[0]).toMatchObject({ id: first!.id, locked: false });
    await repos.plans.clearEntry(second!.id);
    expect(await dishes(repos)).toEqual(['m']);
  });

  it('saveEntries keeps unchanged rows', async () => {
    const { repos } = await testDatabase();
    await repos.plans.addEntries('p', [entry, { ...entry, recipe_id: 'r2' }]);
    const before = await repos.plans.listEntries();
    await repos.plans.saveEntries('p', [
      { ...entry, recipe_id: 'r2' },
      { ...entry, recipe_id: 'r3' },
      { ...entry, slot_id: 't' },
    ]);
    const after = await repos.plans.listEntries();
    expect(after).toHaveLength(3);
    expect(after.find((r) => r.recipe_id === 'r2')!.id).toBe(before[1]!.id);
  });

  it('a slot can be reordered, and removing it clears its meals', async () => {
    const { db, repos } = await testDatabase();
    await seed(db, repos);
    const ids = (await repos.slots.list()).map((s) => s.id);
    await repos.slots.reorder([...ids].reverse());
    const sorted = (await repos.slots.list()).sort((a, b) => a.order - b.order);
    expect(sorted.map((s) => s.id)).toEqual([...ids].reverse());
    const dish = { date: '2026-11-24', slot_id: ids[0]!, recipe_id: 'r', precooked_meal_id: null, locked: false };
    await repos.plans.addEntries('p', [dish, { ...dish, recipe_id: 'r2' }]);
    await repos.slots.remove(ids[0]!);
    expect(await repos.plans.listEntries()).toEqual([]);
  });
});

describe('groceries', () => {
  const manual = { name: 'Dish soap', quantity: 1, unit: 'piece' as const, source: 'manual' as const, plan_id: null, is_bought: false, bought_at: null };

  it('a new list replaces unbought plan items only', async () => {
    const { repos } = await testDatabase();
    await repos.grocery.add(manual);
    await repos.grocery.replacePlanItems('p', [
      { name: 'Rice', quantity: 500, unit: 'g' },
      { name: 'Garlic', quantity: 20, unit: 'g' },
    ]);
    const rice = (await repos.grocery.list()).find((i) => i.name === 'Rice')!;
    await repos.grocery.setBought(rice.id, true);
    await repos.grocery.replacePlanItems('p', [{ name: 'Eggs', quantity: 6, unit: 'piece' }]);
    expect((await repos.grocery.list()).map((i) => i.name)).toEqual(['Dish soap', 'Rice', 'Eggs']);
  });

  it('moves bought items to the fridge and off the list', async () => {
    const { repos } = await testDatabase();
    const soap = await repos.grocery.add(manual);
    const rice = await repos.grocery.add({ ...manual, name: 'Rice', quantity: 500, unit: 'g' });
    await repos.grocery.setBought(rice.id, true);
    expect((await repos.grocery.list()).find((i) => i.id === rice.id)!.bought_at).not.toBeNull();
    expect(await repos.grocery.moveBoughtToFridge({ [rice.id]: '2026-12-31' })).toBe(1);
    expect((await repos.grocery.list()).map((i) => i.id)).toEqual([soap.id]);
    expect(await repos.fridge.list()).toEqual([
      expect.objectContaining({ name: 'Rice', quantity: 500, unit: 'g', expiry_date: '2026-12-31', source: 'grocery' }),
    ]);
  });
});
