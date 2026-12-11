import { allergenHits } from '@/lib/dietary';
import { looksLikeIngredient, parseIngredient, readIngredients, sectionName } from '@/lib/ingredientLine';
import { readingOrder, type TextBox } from '@/lib/pageLayout';
import { categoryFrom, cleanUrl, findUrl, fromHtml, fromPage, minutes, plainText, siteName } from '@/lib/recipeImport';
import { fromText } from '@/lib/recipeText';

const read = (text: string) => {
  const { name, amount, unit, note } = parseIngredient(text);
  return [amount, unit, name, note];
};

describe('ingredient lines', () => {
  it.each([
    ['2 cups rice', [2, 'cup', 'rice', '']],
    ['1 1/2 tbsp. soy sauce', [1.5, 'tbsp', 'soy sauce', '']],
    ['1½ cups coconut milk', [1.5, 'cup', 'coconut milk', '']],
    ['½ kilo pork belly', [0.5, 'kg', 'pork belly', '']],
    ['2 lbs chicken (cut into serving pieces)', [2, 'lb', 'chicken', 'cut into serving pieces']],
    ['3  garlic cloves (, minced)', [3, 'piece', 'garlic', 'minced, cloves']],
    ['5 cloves garlic, crushed', [5, 'piece', 'garlic', 'cloves, crushed']],
    ['1/3 cup (85ml)  soy sauce (, light (not dark), Note 2)', [0.3333, 'cup', 'soy sauce', 'light not dark']],
    ['750g / 1.5 lb  chicken thigh fillets', [750, 'g', 'chicken thigh fillets', '']],
    ['1/4 cup + 2 tbsp vinegar', [0.375, 'cup', 'vinegar', '']],
    ['2 chicken legs (about 600g)', [600, 'g', 'chicken legs', 'about 600g']],
    ['1 can (400 ml) coconut milk', [400, 'ml', 'coconut milk', '400 ml, can']],
    ['2 x 400g cans chopped tomatoes', [800, 'g', 'chopped tomatoes', '2 x 400g, cans']],
    ['2-3 potatoes, quartered', [3, 'piece', 'potatoes', '2 to 3, quartered']],
    ['1,000 g flour', [1000, 'g', 'flour', '']],
    ['1,5 kg beef', [1.5, 'kg', 'beef', '']],
    ['Salt and pepper to taste', [null, 'piece', 'Salt and pepper', 'to taste']],
    ['a pinch of salt', [null, 'piece', 'salt', 'pinch']],
    ['2 tbsp vegetable oil plus a splash if needed', [2, 'tbsp', 'vegetable oil', 'plus a splash if needed']],
    ['2 kutsara patis', [2, 'tbsp', 'patis', '']],
    ['isang tasa ng bigas', [1, 'cup', 'ng bigas', '']],
    ['▢ 4 eggs', [4, 'piece', 'eggs', '']],
    ['2 skin-on, bone-in chicken thighs', [2, 'piece', 'skin-on, bone-in chicken thighs', '']],
    ['2 quarts water', [8, 'cup', 'water', '']],
    ['1 small onion finely chopped', [1, 'piece', 'small onion', 'finely chopped']],
    ['1 lb. young tamarind (see notes)', [1, 'lb', 'young tamarind', '']],
    ['1 t. salt', [1, 'tsp', 'salt', '']],
    ['1 t salt', [1, 'tsp', 'salt', '']],
    ['2 T butter', [2, 'tbsp', 'butter', '']],
    ['1 TB oil', [1, 'tbsp', 'oil', '']],
    ['2 tbl. oil', [2, 'tbsp', 'oil', '']],
    ['1 tblsp oil', [1, 'tbsp', 'oil', '']],
    ['3 Tbs flour', [3, 'tbsp', 'flour', '']],
    ['2 TSP salt', [2, 'tsp', 'salt', '']],
    ['1 c. rice', [1, 'cup', 'rice', '']],
    ['2 C milk', [2, 'cup', 'milk', '']],
    ['1/2 c flour', [0.5, 'cup', 'flour', '']],
    ['1-1/2 cups flour', [1.5, 'cup', 'flour', '']],
    ['1 - 1/2 tsp salt', [1.5, 'tsp', 'salt', '']],
    ['200 grms beef', [200, 'g', 'beef', '']],
    ['1/4 k beef', [0.25, 'kg', 'beef', '']],
    ['1 ltr water', [1, 'l', 'water', '']],
    ['1 lt. water', [1, 'l', 'water', '']],
    ['2 dl cream', [200, 'ml', 'cream', '']],
    ['3 cl rum', [30, 'ml', 'rum', '']],
    ['250 cc milk', [250, 'ml', 'milk', '']],
    ['1 doz eggs', [12, 'piece', 'eggs', '']],
    ['1 heaping tbsp sugar', [1, 'tbsp', 'sugar', 'heaping']],
    ['1 level tsp. salt', [1, 'tsp', 'salt', 'level']],
    ['2 btl soda', [2, 'piece', 'soda', 'btl']],
    ['1 t-bone steak', [1, 'piece', 't-bone steak', '']],
    ['2 cans tomato sauce (1 cup each)', [2, 'cup', 'tomato sauce', '1 cup each, cans']],
    ['one onion', [1, 'piece', 'onion', '']],
    ['water', [null, 'piece', 'water', '']],
  ])('%s', (text, expected) => {
    expect(read(text)).toEqual(expected);
  });

  it('asks for a check when it had to guess', () => {
    expect(parseIngredient('2 cups rice').sure).toBe(true);
    expect(parseIngredient('2 cans (400 ml) coconut milk')).toMatchObject({ amount: 800, sure: false });
    expect(parseIngredient('11/2 cups water')).toMatchObject({ amount: 1.5, unit: 'cup', sure: false });
    expect(parseIngredient('21/4 tsp salt')).toMatchObject({ amount: 2.25, sure: false });
    expect(parseIngredient('1 1/2 cups water')).toMatchObject({ amount: 1.5, sure: true });
    expect(parseIngredient('3/4 cup milk')).toMatchObject({ amount: 0.75, sure: true });
    expect(parseIngredient('7up or sprite').sure).toBe(false);
    expect(parseIngredient('12').sure).toBe(false);
    expect(parseIngredient('12').name).toBe('12');
  });

  it('keeps every word that could name an allergen', () => {
    for (const text of [
      '2 tbsp oyster sauce (or fish sauce, Note 3)',
      '1 (250 g) pack egg noodles, or shrimp noodles',
      '1/2 cup peanuts - crushed with sesame',
      '3 pieces crab sticks plus 2 prawns',
      'butter, for frying',
    ]) {
      const { name, note } = parseIngredient(text);
      const kept = `${name} ${note}`.toLowerCase();
      for (const word of ['oyster', 'fish', 'egg', 'shrimp', 'peanut', 'sesame', 'crab', 'prawn', 'butter']) {
        if (text.toLowerCase().includes(word)) expect(kept).toContain(word);
      }
    }
    const line = parseIngredient('1 cup stock (made with prawns)');
    expect(allergenHits({ title: 'Soup', ingredients: [line] }, ['Shellfish'])).not.toEqual([]);
  });

  it('tells ingredients from steps', () => {
    expect(['2 cups rice', '• 3 eggs', 'Salt to taste', '1 can tuna'].every(looksLikeIngredient)).toBe(true);
    expect(['1. Heat the oil.', 'Add 2 cups of water. Stir well.', 'Chicken adobo'].some(looksLikeIngredient)).toBe(false);
  });
});

const page = (data: unknown) =>
  `<html><script type="application/ld+json" class="x">${JSON.stringify(data)}</script></html>`;
const RECIPE = {
  '@type': 'Recipe',
  name: 'Mum&#8217;s Stew &amp; Rice',
  description: '<p>Cosy.</p>',
  image: [{ '@type': 'ImageObject', url: '/photos/stew.jpg' }],
  prepTime: 'PT10M',
  totalTime: 'PT1H30M',
  recipeYield: ['4', '4 people'],
  recipeCuisine: ['Asian', 'Filipino Recipe'],
  recipeCategory: ['Dinner', 'Main Course'],
  recipeIngredient: ['2 lb beef', '1 cup stock', 'salt to taste'],
  recipeInstructions: [
    { '@type': 'HowToSection', name: 'Start', itemListElement: [{ '@type': 'HowToStep', text: 'Brown the beef.' }] },
    { '@type': 'HowToStep', text: 'Simmer for <b>1 hour</b>.' },
  ],
  nutrition: { calories: '646 kcal', proteinContent: '30 g', carbohydrateContent: '12.5g', fatContent: '' },
};

describe('websites', () => {
  it('reads a recipe', () => {
    expect(fromHtml(page(RECIPE), 'https://example.com/stew')).toMatchObject({
      title: 'Mum’s Stew & Rice',
      description: 'Cosy.',
      prep: 10,
      cook: 80,
      servings: 4,
      cuisine: 'Filipino',
      category: 'main',
      calories: 646,
      protein_g: 30,
      carbs_g: 12.5,
      fat_g: null,
      steps: ['Brown the beef.', 'Simmer for 1 hour.'],
      imageUrl: 'https://example.com/photos/stew.jpg',
      sourceUrl: 'https://example.com/stew',
    });
    expect(fromHtml(page(RECIPE), null)!.lines.map((line) => line.name)).toEqual(['beef', 'stock', 'salt']);
  });

  it('finds it inside a graph, among other things, and picks the fullest', () => {
    const teaser = { '@type': 'Recipe', name: 'Other', recipeIngredient: ['1 egg'] };
    const graph = { '@graph': [{ '@type': 'WebPage' }, { ...RECIPE, '@type': ['Recipe', 'NewsArticle'], '@id': 1 }, teaser] };
    expect(fromHtml(page(graph), null)!.title).toContain('Stew');
    expect(fromHtml(page({ '@type': 'Article', name: 'News' }), null)).toBeNull();
    expect(fromHtml('<html>hello</html>', null)).toBeNull();
  });

  it('copes with messy JSON and plain instructions', () => {
    const messy = `<script type='application/ld+json'>{"@type":"http://schema.org/Recipe","name":"Soup",
      "recipeIngredient":["1 egg",], "recipeInstructions":"1. Boil water.\n2. Add egg."}</script>`;
    expect(fromHtml(messy, null)).toMatchObject({ title: 'Soup', steps: ['Boil water.', 'Add egg.'] });
    expect(fromHtml('<script type="application/ld+json">{broken</script>', null)).toBeNull();
  });

  it('never keeps markup or unsafe image addresses', () => {
    const bad = { ...RECIPE, name: '<script>alert(1)</script>Stew', image: ['javascript:alert(1)', 'file:///etc/passwd'] };
    const result = fromHtml(page(bad).replace('</script>Stew', '<\\/script>Stew'), 'https://example.com')!;
    expect(result.title).toBe('Stew');
    expect(result.imageUrl).toBeNull();
    expect(plainText('&lt;b&gt;Hi&lt;/b&gt;')).toBe('Hi');
  });

  it('falls back to recipes marked in the page itself', () => {
    const marked = { name: 'Old soup', ingredients: ['2 eggs', ' '], steps: ['Boil.\nServe.'], image: null };
    expect(fromPage({ url: 'https://a.com/x?utm_source=f', jsonLd: [], marked })).toMatchObject({
      title: 'Old soup',
      steps: ['Boil.', 'Serve.'],
      sourceUrl: 'https://a.com/x',
    });
    expect(fromPage({ url: 'https://a.com', jsonLd: [], marked: null })).toBeNull();
  });

  it('reads times, categories and addresses', () => {
    expect(['PT50M', 'P0DT1H5M', 'PT0M', 'soon', undefined].map(minutes)).toEqual([50, 65, null, null, null]);
    expect(['Main Course', 'Soups', 'Merienda', 'Beverage', 'Brunch', '', 'Salad'].map(categoryFrom)).toEqual([
      'main', 'soup', 'snack', 'drink', 'breakfast', 'main', 'side',
    ]);
    expect(findUrl('Try this! https://www.site.com/adobo/?fbclid=1&id=3.')).toBe('https://www.site.com/adobo/?id=3');
    expect(findUrl('site.com/adobo')).toBe('https://site.com/adobo');
    expect(findUrl('chicken adobo')).toBeNull();
    expect(['javascript:alert(1)', 'file:///a', 'http://localhost/x', ''].map(cleanUrl)).toEqual([null, null, null, null]);
    expect(siteName('https://www.panlasangpinoy.com/x')).toBe('panlasangpinoy.com');
  });
});

describe('plain text', () => {
  it('sorts a recipe with headings', () => {
    const result = fromText(`Chicken Tinola
      A light ginger soup.
      Serves 4 | Prep time: 10 mins | Cook time: 1 hour 5 mins

      INGREDIENTS:
      - 1 kg chicken
      - 1 thumb ginger,
        sliced
      For the broth:
      - l cup water
      Salt to taste

      Directions
      1. Saute the ginger
      until fragrant.
      2. Add the chicken and water. Simmer.

      Notes
      Best served hot.`);
    expect(result).toMatchObject({ title: 'Chicken Tinola', description: 'A light ginger soup.', servings: 4, prep: 10, cook: 65 });
    expect(result.lines.map((line) => [line.amount, line.name, line.note])).toEqual([
      [1, 'chicken', ''],
      [1, 'ginger', 'thumb, sliced'],
      [1, 'water', ''],
      [null, 'Salt', 'to taste'],
    ]);
    expect(result.steps).toEqual(['Saute the ginger until fragrant.', 'Add the chicken and water. Simmer.']);
  });

  it('sorts Filipino headings', () => {
    const result = fromText('Adobo\nMga Sangkap\n1 kilo manok\n2 kutsara toyo\nParaan ng Pagluluto\n1. Igisa ang bawang.\n2. Ilagay ang manok.');
    expect(result.lines.map((line) => line.name)).toEqual(['manok', 'toyo']);
    expect(result.steps).toEqual(['Igisa ang bawang.', 'Ilagay ang manok.']);
  });

  it('sorts text without headings', () => {
    const result = fromText('Garlic rice\n3 cups rice\n6 cloves garlic\nFry the garlic in oil until it is golden and crisp, then add the rice.\nSeason and serve.');
    expect(result.title).toBe('Garlic rice');
    expect(result.lines).toHaveLength(2);
    expect(result.steps).toEqual(['Fry the garlic in oil until it is golden and crisp, then add the rice.', 'Season and serve.']);
  });

  it('keeps whatever it cannot sort, and an address it finds', () => {
    expect(fromText('')).toMatchObject({ title: '', lines: [], steps: [] });
    expect(fromText('My soup\nhttps://a.com/soup\nIngredients\n1 egg').sourceUrl).toBe('https://a.com/soup');
  });
});

describe('parts of a recipe', () => {
  const SAMPLE = `Honey garlic chicken 🍗
Ingredients:
For the Chicken:
4 pcs. chicken thigh fillet
1 tsp salt
½ cup cornstarch
Oil for frying
For the Honey Garlic Sauce:
2 tbsp butter
4 cloves garlic, minced
Garlic mayo:
1 cup mayo
3 tbsp. Evap or any milk
Salt, pepper & dried parsley`;

  it('keeps each ingredient in its part', () => {
    const result = fromText(SAMPLE);
    expect(result.title).toBe('Honey garlic chicken 🍗');
    expect(result.lines.map((line) => [line.section, line.name])).toEqual([
      ['For the Chicken', 'chicken thigh fillet'],
      ['For the Chicken', 'salt'],
      ['For the Chicken', 'cornstarch'],
      ['For the Chicken', 'Oil'],
      ['For the Honey Garlic Sauce', 'butter'],
      ['For the Honey Garlic Sauce', 'garlic'],
      ['Garlic mayo', 'mayo'],
      ['Garlic mayo', 'Evap or any milk'],
      ['Garlic mayo', 'Salt'],
      ['Garlic mayo', 'pepper'],
      ['Garlic mayo', 'dried parsley'],
    ]);
  });

  it('keeps steps in their parts too', () => {
    const result = fromText('Adobo\nIngredients\n1 kg chicken\nInstructions\nMARINADE\n1. Mix the soy sauce.\n2. Add the chicken.\nFor the stew:\n3. Simmer for 30 minutes.');
    expect(result.steps).toEqual(['Mix the soy sauce.', 'Add the chicken.', 'Simmer for 30 minutes.']);
    expect(result.stepSections).toEqual(['Marinade', 'Marinade', 'For the stew']);
  });

  it('finds parts without an Ingredients heading', () => {
    const result = fromText('Pancit\nFor the noodles:\n200 g bihon\nFor the sauce:\n2 tbsp soy sauce');
    expect(result.lines.map((line) => line.section)).toEqual(['For the noodles', 'For the sauce']);
    expect(result.title).toBe('Pancit');
  });

  it('reads parts of steps from a website', () => {
    const data = {
      '@type': 'Recipe',
      name: 'Pie',
      recipeIngredient: ['1 cup flour'],
      recipeInstructions: [
        { '@type': 'HowToSection', name: 'Crust', itemListElement: [{ '@type': 'HowToStep', text: 'Mix.' }] },
        { '@type': 'HowToSection', name: 'Filling', itemListElement: [{ '@type': 'HowToStep', text: 'Stir.' }] },
      ],
    };
    const result = fromHtml(`<script type="application/ld+json">${JSON.stringify(data)}</script>`, null)!;
    expect(result.stepSections).toEqual(['Crust', 'Filling']);
    const one = { ...data, recipeInstructions: [data.recipeInstructions[0]] };
    expect(fromHtml(`<script type="application/ld+json">${JSON.stringify(one)}</script>`, null)!.stepSections).toEqual(['Crust']);
  });

  it('splits short lists without amounts, and nothing else', () => {
    const names = (text: string) => readIngredients(text).map((line) => line.name);
    expect(names('Salt, pepper & dried parsley')).toEqual(['Salt', 'pepper', 'dried parsley']);
    expect(names('Salt and pepper to taste')).toEqual(['Salt', 'pepper']);
    expect(readIngredients('Salt and pepper to taste').map((line) => line.note)).toEqual(['to taste', 'to taste']);
    expect(names('Evap or any milk')).toEqual(['Evap or any milk']);
    expect(names('2 tbsp salt and pepper')).toHaveLength(1);
    expect(names('chopped spring onions, toasted sesame seeds and fried garlic bits for topping')).toHaveLength(1);
  });

  it('tells a part from an ingredient or a step', () => {
    expect(['For the sauce:', 'Garlic mayo:', 'MARINADE', 'Para sa sarsa:', 'For the Honey Garlic Sauce'].map(sectionName)).toEqual([
      'For the sauce', 'Garlic mayo', 'Marinade', 'Para sa sarsa', 'For the Honey Garlic Sauce',
    ]);
    expect(['2 cups rice:', 'Salt to taste', 'Heat the oil in a pan and fry the garlic until golden:', 'Water'].map(sectionName)).toEqual([null, null, null, null]);
  });
});

describe('photo layout', () => {
  const box = (text: string, x: number, y: number, width = text.length * 10): TextBox => ({ text, x, y, width, height: 20 });

  it('reads the title, then each column from top to bottom', () => {
    const boxes = [
      box('Adobo', 300, 0, 200),
      box('Ingredients', 0, 60), box('1 kg chicken', 0, 85), box('2 tbsp soy sauce', 0, 110),
      box('Directions', 400, 60), box('1. Brown it.', 400, 85), box('2. Simmer.', 400, 110),
    ];
    expect(readingOrder([...boxes].reverse()).split('\n')).toEqual(boxes.map((b) => b.text));
  });

  it('joins a column of amounts to the names beside it', () => {
    const boxes = [box('1 kg', 0, 0), box('chicken', 200, 2), box('2 tbsp', 0, 30), box('soy sauce', 200, 31)];
    expect(readingOrder(boxes).split('\n')).toEqual(['1 kg chicken', '2 tbsp soy sauce']);
  });

  it('copes with nothing and with one line', () => {
    expect(readingOrder([])).toBe('');
    expect(readingOrder([box('Soup', 0, 0)])).toBe('Soup');
  });
});

describe('amount written after the name', () => {
  it.each([
    ['Mayonnaise - 1 cup', 'Mayonnaise', 1, 'cup'],
    ['Mayonnaise – 1 cup', 'Mayonnaise', 1, 'cup'],
    ['Soy sauce: 2 tbsp', 'Soy sauce', 2, 'tbsp'],
    ['Cheese - 1/2 cup, grated', 'Cheese', 0.5, 'cup'],
    ['Eggs - 3', 'Eggs', 3, 'piece'],
  ])('%s', (text, name, amount, unit) => {
    const line = parseIngredient(text);
    expect([line.name, line.amount, line.unit]).toEqual([name, amount, unit]);
  });
});
