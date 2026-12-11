import { baseUnitOf, convert, type InputUnit } from './units';

/**
 * Reads one written ingredient, such as "2 (400 ml) cans coconut milk, shaken". Words are
 * moved between the name and the note but never dropped, so allergens stay visible.
 */

export interface ImportedLine {
  name: string;
  /** Null means no amount was given. */
  amount: number | null;
  unit: InputUnit;
  note: string;
  original: string;
  /** False when a person should compare it with the original. */
  sure: boolean;
  /** The part of the recipe it is for, such as "For the sauce". */
  section: string;
}

/** Ways of writing each unit, and how many of that unit one of them is. */
const UNITS: [InputUnit, number, string][] = [
  ['kg', 1, 'kgs?|kilos?|kilograms?|kilogramo'],
  ['g', 1, 'g|grs?|grms?|gms?|grams?|gramo'],
  ['fl oz', 1, 'fl\\.? ?oz|fluid ounces?'],
  ['oz', 1, 'oz|ounces?'],
  ['lb', 1, 'lbs?|pounds?'],
  ['ml', 1, 'mls?|millilit(?:er|re)s?|cc'],
  ['ml', 100, 'dl|decilit(?:er|re)s?'],
  ['ml', 10, 'cl|centilit(?:er|re)s?'],
  ['l', 1, 'l|lt|ltrs?|lit(?:er|re)s?|litro'],
  ['tbsp', 1, 'tbsps?|tbls?|tblsps?|tbs|tb|tablespoons?|kutsara'],
  ['tsp', 1, 'tsps?|teaspoons?|kutsarita'],
  ['cup', 1, 'cups?|tasa'],
  ['cup', 4, 'quarts?|qts?'],
  ['cup', 2, 'pints?|pts?'],
  ['cup', 16, 'gallons?|gal'],
  ['piece', 1, 'pieces?|pcs?|piraso'],
  ['piece', 12, 'doz|dozens?'],
];
/**
 * One letter is a unit only when a space follows it, so "t-bone" stays a name. Written as
 * one letter, a capital T is a tablespoon and a small t a teaspoon.
 */
const LETTERS = '[tTcCkK](?=\\.?\\s)';
/** How full the spoon is. It goes in the note. */
const FULLNESS = 'heaping|heaped|level|rounded|scant|generous|good|big|small';

/** Counted things that are not the food itself. They become the note. */
const COUNTERS =
  'cloves?|sprigs?|stalks?|stems?|sticks?|slices?|heads?|bunch(?:es)?|bundles?|tali|ulo|butil|knobs?|thumbs?|leaves|handfuls?|pinch(?:es)?|dash(?:es)?|drops?|splash(?:es)?|drizzles?|bulbs?|ears?|fillets?|strips?|cubes?';
/** Containers. "2 (400 ml) cans" is 800 ml. */
const CONTAINERS =
  'cans?|tins?|packs?|pks?|packets?|pkts?|packages?|pkgs?|sachets?|jars?|bottles?|btls?|bags?|box(?:es)?|cartons?|tubs?|lata|pakete|bote';
const VAGUE = 'pinch(?:es)?|dash(?:es)?|drops?|splash(?:es)?|drizzles?|handfuls?';

const VULGAR: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5',
  '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};
const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
  nine: '9', ten: '10', dozen: '12', isa: '1', isang: '1', dalawa: '2', dalawang: '2',
  tatlo: '3', tatlong: '3', apat: '4', lima: '5', limang: '5', kalahati: '1/2', kalahating: '1/2',
};

const NUM = '\\d+ \\d+/\\d+|\\d+/\\d+|\\d*\\.\\d+|\\d+';
const RANGE = `(?:${NUM})(?: ?(?:-|to|or) ?(?:${NUM}))?`;
const UNIT = [...UNITS.map(([, , pattern]) => pattern), LETTERS].join('|');
const MEASURE = new RegExp(`^(${RANGE}) ?(?:(?:(${FULLNESS}) )?(${UNIT})\\b\\.?)?`, 'i');
const MEASURE_WITH_UNIT = new RegExp(`(${RANGE}) ?(${UNIT})\\b\\.?`, 'i');

/** "Mayonnaise - 1 cup" and "Mayonnaise: 1 cup" are "1 cup Mayonnaise". */
const AMOUNT_LAST = new RegExp(
  `^(\\D.*?)(?:\\s+[-–—]\\s*|\\s*:\\s*)((?:${NUM})(?: ?(?:${UNIT})\\b\\.?)?)(?=$|[\\s,;(])(.*)$`,
  'i',
);
/** The same, for telling an ingredient from other lines: it must have a unit ("Serves: 4" is not one). */
const UNIT_LAST = new RegExp(
  `^(\\D.*?)(?:\\s+[-–—]\\s*|\\s*:\\s*)((?:${NUM}) ?(?:${UNIT})\\b\\.?)(?=$|[\\s,;(])(.*)$`,
  'i',
);
function amountFirst(text: string, needUnit = false): string {
  const found = (needUnit ? UNIT_LAST : AMOUNT_LAST).exec(text);
  if (!found) return text;
  return `${found[2]} ${found[1]!.trim()}${found[3]}`.replace(/\s+/g, ' ').trim();
}

function tidyNumbers(text: string): string {
  return text
    .replace(/[⁄∕]/g, '/')
    .replace(/(\d)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, whole: string | undefined, char: string) =>
      whole ? `${whole} ${VULGAR[char]}` : ` ${VULGAR[char]}`,
    )
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d) (?:&|and) (\d+\/\d+)/gi, '$1 $2')
    // "1-1/2" is one and a half, not one to a half.
    .replace(/(\d+) ?- ?(\d+)\/(\d+)/g, (all, whole: string, top: string, bottom: string) =>
      Number(top) < Number(bottom) ? `${whole} ${top}/${bottom}` : all,
    )
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "11/2" is "1 1/2" with its space lost, as text recognition often does. */
function splitFraction(text: string): string {
  return text.replace(/(?<![\d/.])(\d{1,2})([1-7])\/([2348])(?![\d/])/g, (all, whole: string, top: string, bottom: string) =>
    Number(top) < Number(bottom) && whole !== '0' ? `${whole} ${top}/${bottom}` : all,
  );
}

function toNumber(text: string): number | null {
  const mixed = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(text.trim());
  const value = mixed
    ? Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3])
    : Number(text.trim());
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** A range gives its larger end, so there is enough to cook with. */
function rangeEnd(text: string): number | null {
  return toNumber(text.split(/ ?(?:-|to|or) ?/i).at(-1) ?? '');
}

/** The unit a written one stands for, and how many of it. */
function unitInfo(written: string): [InputUnit, number] {
  const text = written.replace(/\.$/, '');
  if (text === 'T') return ['tbsp', 1];
  if (text === 't') return ['tsp', 1];
  if (/^c$/i.test(text)) return ['cup', 1];
  if (/^k$/i.test(text)) return ['kg', 1];
  const found = UNITS.find(([, , pattern]) => new RegExp(`^(?:${pattern})$`, 'i').test(text));
  return found ? [found[0], found[1]] : ['piece', 1];
}
const unitOf = (written: string): InputUnit => unitInfo(written)[0];
const scale = (written: string): number => unitInfo(written)[1];

/** Words that describe a food but do not name one: "skin-on, bone-in chicken thighs". */
const DESCRIBES = /^(?:(?:skin|bone)-(?:on|in)|skinless|boneless|fresh|dried|ripe|frozen|cooked|raw|large|small|medium|lean|unsalted|salted)$/i;
const PREPARED =
  / (?:(?:very |freshly )?(?:finely|thinly|roughly|coarsely|lightly|freshly) )?(?:chopped|sliced|minced|diced|crushed|grated|peeled|shredded|quartered|halved|beaten|melted|softened|julienned)$| to serve$/i;

const round = (value: number) => Number(value.toFixed(4));

export function parseIngredient(raw: string): ImportedLine {
  const original = raw.replace(/\s+/g, ' ').trim();
  let text = tidyNumbers(
    original
      .replace(/^[\s•·*▢□☐◦‣\-–]+(?=\S)/, '')
      .replace(/\(\s*,\s*/g, '(')
      .replace(/\(?\b(?:see )?notes? \d+\)?/gi, '')
      .replace(/\(\s*see notes?\s*\)/gi, ''),
  );
  text = amountFirst(text);
  text = text.replace(/^(\p{L}+)\b/u, (word) => NUMBER_WORDS[word.toLowerCase()] ?? word);
  text = text.replace(/^an? (?=\p{L})/iu, '1 ').replace(/^(\d+) dozen\b/i, (_, n: string) => String(Number(n) * 12));

  const notes: string[] = [];
  let sure = true;
  const spaced = splitFraction(text);
  if (spaced !== text) {
    text = spaced;
    sure = false;
  }
  let amount: number | null = null;
  let unit: InputUnit = 'piece';

  // "2 x 400 g cans"
  const times = new RegExp(`^(\\d+) ?[x×] ?(${NUM}) ?(${UNIT})\\b\\.?`, 'i').exec(text);
  const found = times ? null : MEASURE.exec(text);
  // "7up" is a name, not seven of something.
  const measure = found && !found[3] && /^[a-z]/i.test(text.slice(found[1]!.length)) ? null : found;
  if (times) {
    amount = Number(times[1]) * (toNumber(times[2]!) ?? 0) * scale(times[3]!) || null;
    unit = unitOf(times[3]!);
    notes.push(times[0]);
    text = text.slice(times[0].length).trim();
  } else if (measure) {
    amount = rangeEnd(measure[1]!);
    if (amount !== null && measure[3]) amount *= scale(measure[3]);
    if (/-|to|or/i.test(measure[1]!.replace(/\d|\/|\./g, ''))) notes.push(measure[1]!.replace(/ ?- ?/, ' to '));
    unit = measure[3] ? unitOf(measure[3]) : 'piece';
    if (measure[2]) notes.push(measure[2]);
    text = text.slice(measure[0].length).trim();

    // "1/3 cup + 2 tbsp vinegar"
    const more = new RegExp(`^(?:\\+|plus) ?(${NUM}) ?(${UNIT})\\b\\.?`, 'i').exec(text);
    if (more && amount !== null) {
      const extra = toNumber(more[1]!);
      const extraUnit = unitOf(more[2]!);
      if (extra !== null && baseUnitOf(extraUnit) === baseUnitOf(unit)) {
        amount += convert(extra * scale(more[2]!), extraUnit, unit);
        text = text.slice(more[0].length).trim();
      }
    }
    // The same amount again in another system: "750 g / 1.5 lb", "2 lb or 900 g".
    const again = new RegExp(`^(?:/|\\||or) ?(?:${NUM}) ?(?:${UNIT})\\b\\.?`, 'i').exec(text);
    if (measure[3] && again) text = text.slice(again[0].length).trim();
  }

  // Brackets hold a second measure or a remark.
  text = text.replace(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)?/g, (_, inside: string) => {
    const words = inside.replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/^[,;\s]+|[,;\s]+$/g, '');
    const second = MEASURE_WITH_UNIT.exec(words);
    const secondUnit = second ? unitOf(second[2]!) : 'piece';
    if (second && secondUnit !== 'piece' && unit === 'piece') {
      const size = (rangeEnd(second[1]!) ?? 0) * scale(second[2]!) || null;
      const rest = text.replace(/\([^)]*\)?/g, ' ');
      if (size !== null && new RegExp(`\\b(?:${CONTAINERS})\\b`, 'i').test(rest)) {
        const count = amount ?? 1;
        amount = count * size;
        // Each or in total? Only a person can tell when there are several.
        if (count !== 1) sure = false;
      } else if (size !== null) {
        amount = size;
      }
      unit = secondUnit;
      notes.push(words);
      return ' ';
    }
    // The same amount again needs no note.
    const repeats = second !== null && second[0].length >= words.replace(/^(?:about|approx\.?|~|or) ?/i, '').length;
    if (!repeats && words) notes.push(words);
    return ' ';
  });
  text = text.replace(/\s+/g, ' ').replace(/^[,;:.\s]+/, '').trim();

  // "cloves garlic", "garlic cloves", "can of tomatoes"
  const counter = new RegExp(`^(?:(?:small|medium|large|big|heaping|whole) )?((?:${COUNTERS}|${CONTAINERS}))\\b\\.?(?: of)?(?= \\S)`, 'i').exec(text);
  if (counter) {
    const word = counter[0].replace(/ of$/i, '').trim();
    notes.push(word);
    text = text.slice(counter[0].length).trim();
    if (amount !== null && new RegExp(`^(?:${VAGUE})$`, 'i').test(counter[1]!)) {
      if (amount !== 1) notes[notes.length - 1] = `${round(amount)} ${word}`;
      amount = null;
    }
  }
  text = text.replace(/^of (?=\S)/i, '');

  const tail = / (?:plus|or as needed|as needed|to taste|for (?:serving|garnish|frying|the)|ayon sa panlasa)\b.*$/i.exec(text);
  if (tail && tail.index > 0) {
    notes.push(tail[0].trim());
    text = text.slice(0, tail.index).trim();
  }
  const prepared = PREPARED.exec(text);
  if (prepared && prepared.index > 0 && !/,/.test(text)) {
    notes.push(prepared[0].trim());
    text = text.slice(0, prepared.index);
  }
  const comma = /\s*[,;]\s*|\s+-\s+/.exec(text);
  if (comma && comma.index > 0 && !DESCRIBES.test(text.slice(0, comma.index).trim())) {
    notes.push(text.slice(comma.index + comma[0].length));
    text = text.slice(0, comma.index);
  }
  const trailing = new RegExp(`^(.*\\S) (cloves?|bulbs?|heads?)$`, 'i').exec(text.trim());
  if (trailing && unit === 'piece' && amount !== null) {
    text = trailing[1]!;
    notes.push(trailing[2]!);
  }

  const name = text.replace(/^[\s,.;:*-]+|[\s,;:*-]+$/g, '');
  const note = [...new Set(notes.map((part) => part.replace(/^[\s,;]+|[\s,;.]+$/g, '')).filter(Boolean))].join(', ');
  if (name === '' || name.length > 60 || /\d/.test(name)) sure = false;
  if (amount === null && /\d/.test(original)) sure = false;

  return {
    name: name || original,
    amount: amount === null ? null : round(amount),
    unit,
    note: name === '' ? '' : note,
    original,
    sure,
    section: '',
  };
}

const LIST_TAIL = /\s*,?\s*\b(to taste|as needed|for (?:garnish|serving|sprinkling)|ayon sa panlasa)\.?$/i;

/**
 * One written line, as one or more ingredients. "Salt, pepper & dried parsley" without an
 * amount is three, so each reaches the grocery list. Longer phrases stay whole, as do lines
 * with "or", which offer a choice.
 */
export function readIngredients(raw: string): ImportedLine[] {
  const text = raw.replace(/\s+/g, ' ').replace(/^[\s•·*▢□☐◦‣\-–]+(?=\S)/, '').trim();
  const tail = LIST_TAIL.exec(text);
  const body = tail ? text.slice(0, tail.index) : text;
  const parts = body.split(/\s*(?:,|&|\band\b)\s*/i).filter((part) => part !== '');
  const listed =
    parts.length >= 2 &&
    parts.length <= 6 &&
    !/[\d()½⅓⅔¼¾]/.test(body) &&
    !/\bor\b/i.test(body) &&
    parts.every((part) => part.split(' ').length <= 3);
  if (!listed) return [parseIngredient(raw)];
  return parts.map((part) => ({
    ...parseIngredient(part),
    note: tail?.[1] ?? '',
    original: raw.trim(),
  }));
}

/** A line that names a part of the recipe, such as "For the sauce:" or "MARINADE". */
export function sectionName(line: string): string | null {
  const text = line.replace(/\s+/g, ' ').trim();
  if (text === '' || text.length > 50 || /^\d/.test(text) || looksLikeIngredient(text)) return null;
  const words = text.replace(/:$/, '').split(' ');
  if (words.length > 6) return null;
  const named =
    /:$/.test(text) ||
    /^(?:for the|for|para sa|sa)\b/i.test(text) ||
    (/^[^a-z]*$/.test(text) && /[A-Z]{3}/.test(text));
  if (!named) return null;
  const name = text.replace(/:$/, '').trim();
  // "SAUCE" reads better as "Sauce".
  return /^[^a-z]*$/.test(name) ? name.charAt(0) + name.slice(1).toLowerCase() : name;
}

/** Does this line start the way ingredients do? */
export function looksLikeIngredient(line: string): boolean {
  const text = amountFirst(splitFraction(tidyNumbers(line.replace(/^[\s•·*▢□☐◦‣\-–]+(?=\S)/, ''))), true);
  if (text.length > 90 || /[.!?]\s+\p{Lu}/u.test(text)) return false;
  if (new RegExp(`^(?:${NUM})\\s?(?:${UNIT}|${COUNTERS}|${CONTAINERS})\\b`, 'i').test(text)) return true;
  if (/^\d+[.)]\s/.test(text)) return false;
  return /^(?:\d|an? (?:pinch|dash|handful|bunch|can|pack)\b)/i.test(text) || /\bto taste\b/i.test(text);
}
