/** Offline word checks for Pass the Bomb. No server, no dictionary download. */

export interface BombCategory {
  id: string;
  prompt: string;
  miss: string;
  accept: (word: string) => boolean;
}

function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => /^[a-z]{3,16}$/.test(word));
}

const LEXICON = words(`
apple arrow baby bacon badge balloon banana barn barrel beach bean bear
beard beast beer bell belt berry bird black blade blame blank blast bleed
blend bless blind blink block blood bloom blow blue boat bone book boot
bottle bowl bread brick bridge bright bring brown brush bubble bucket
butter button cake camel candy card chair chalk cheese cherry chicken
clock cloud clown coast coffee coin cook corn crab crack craft crane
crash crate crawl crazy cream creek creep crime crisp cross crowd crown
crumb dance deer desk dice dirt dish doll door dragon drum duck eagle
earth fire fish flag flame flash floor flour flower flute fog fork fox
frog fruit glass glove goat gold grass grape green grill hammer honey
horse house jelly juice knife lamp lemon letter light lion lizard melon
milk moon mouse music night onion orange oven paint peach pearl phone
piano pig plant plate plum pocket potato puppy queen rabbit radio rain
river rock rose salt sand sheep shirt shoe snake snail snap snare snarl
sneak sniff snow snore soap sock soup space speak spice spoon sport
stamp star stone storm straw stream street stress stretch strike string
stripe strong struggle table tiger toast train tree truck water whale
wheel whistle wolf woman yellow zebra
string street strap stroke stride strict strip
going doing being eating drinking running jumping swimming walking
talking singing dancing cooking fishing flying crying trying playing
reading writing sitting standing sleeping thinking smiling laughing
shouting kicking throwing catching climbing driving looking seeing
hearing feeling starting ending ringing bringing
better happy letter coffee apple butter bubble balloon puppy jelly
yellow summer dinner soccer grass green blood bloom bleed sleep floor
cheese spoon street
`);

const WORDS = new Set(LEXICON);

const STICKY = [
  'honey', 'tape', 'glue', 'gum', 'syrup', 'jam', 'slime', 'tar', 'sap',
  'caramel', 'molasses', 'sticker', 'velcro', 'grease', 'wax', 'dough',
  'batter', 'mud', 'clay', 'resin', 'taffy', 'marshmallow', 'label',
  'bandage', 'goo', 'paste', 'pitch', 'adhesive', 'mucus', 'treacle',
];

const COLD = [
  'ice', 'snow', 'winter', 'fridge', 'freezer', 'hail', 'frost', 'glacier',
  'penguin', 'arctic', 'icicle', 'sleet', 'slush', 'chill', 'polar',
  'popsicle', 'blizzard', 'igloo', 'milkshake', 'iceberg',
];

const ROUND = [
  'ball', 'coin', 'moon', 'wheel', 'orange', 'plate', 'clock', 'ring',
  'bubble', 'globe', 'pearl', 'donut', 'pizza', 'marble', 'circle',
  'balloon', 'button', 'cookie', 'planet', 'disc', 'hoop', 'olive',
];

const LOUD = [
  'siren', 'thunder', 'drum', 'horn', 'scream', 'alarm', 'rocket',
  'firework', 'crowd', 'trumpet', 'whistle', 'explosion', 'cannon',
  'thunderclap', 'shout', 'bang', 'blast', 'horn', 'stereo', 'jet',
];

const KITCHEN = [
  'spoon', 'fork', 'knife', 'pan', 'pot', 'oven', 'fridge', 'kettle',
  'plate', 'cup', 'sink', 'stove', 'ladle', 'whisk', 'toaster', 'bowl',
  'spatula', 'blender', 'microwave', 'apron', 'colander', 'grater',
];

const RED = [
  'apple', 'blood', 'rose', 'brick', 'cherry', 'tomato', 'fire',
  'lipstick', 'ruby', 'strawberry', 'cardinal', 'barn', 'pepper',
  'lobster', 'poppy', 'crimson', 'beet', 'radish', 'ketchup', 'wine',
];

function prefixCategory(prefix: string, prompt: string): BombCategory {
  return {
    id: `pre:${prefix}`,
    prompt,
    miss: 'This room does not know that word.',
    accept: (word) => word.startsWith(prefix) && WORDS.has(word),
  };
}

function patternCategory(
  id: string,
  prompt: string,
  accept: (word: string) => boolean,
): BombCategory {
  return {
    id,
    prompt,
    miss: 'This room does not know that word.',
    accept: (word) => accept(word) && WORDS.has(word),
  };
}

function things(id: string, prompt: string, list: readonly string[]): BombCategory {
  const set = new Set(list);
  return {
    id,
    prompt,
    miss: 'The room will not count that.',
    accept: (word) => set.has(word),
  };
}

export const CATEGORIES: readonly BombCategory[] = [
  things('sticky', 'Things that are sticky', STICKY),
  things('cold', 'Things that are cold', COLD),
  things('round', 'Round things', ROUND),
  things('loud', 'Things that are loud', LOUD),
  things('kitchen', 'Stuff in a kitchen', KITCHEN),
  things('red', 'Things that are red', RED),
  prefixCategory('str', 'Words starting with STR'),
  prefixCategory('cr', 'Words starting with CR'),
  prefixCategory('bl', 'Words starting with BL'),
  prefixCategory('sn', 'Words starting with SN'),
  patternCategory('ing', 'Words ending in ING', (word) => word.endsWith('ing') && word.length > 4),
  patternCategory('double', 'Words with a double letter', (word) => /(.)\1/.test(word)),
  patternCategory('five', 'Five-letter words', (word) => word.length === 5),
];

const BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

export function categoryById(id: string): BombCategory | undefined {
  return BY_ID.get(id);
}

export function pickCategory(random: () => number): BombCategory {
  const index = Math.min(CATEGORIES.length - 1, Math.floor(random() * CATEGORIES.length));
  const category = CATEGORIES[index] ?? CATEGORIES[0];
  if (category === undefined) {
    throw new Error('Pass the Bomb has no categories.');
  }
  return category;
}

export function exampleWord(id: string): string | null {
  const category = BY_ID.get(id);
  if (category === undefined) {
    return null;
  }
  if (category.id === 'sticky') {
    return 'honey';
  }
  for (const word of WORDS) {
    if (category.accept(word)) {
      return word;
    }
  }
  for (const word of [...STICKY, ...COLD, ...ROUND, ...LOUD, ...KITCHEN, ...RED]) {
    if (category.accept(word)) {
      return word;
    }
  }
  return null;
}

export type WordJudgement =
  | { ok: true; normal: string }
  | { ok: false; reason: string };

/** Host and phone share this, so a local "nope" matches the room. */
export function judgeWord(
  categoryId: string,
  raw: string,
  used: readonly string[],
): WordJudgement {
  const trimmed = raw.trim().toLowerCase();
  if (!/^[a-z]{3,16}$/.test(trimmed)) {
    return { ok: false, reason: 'One word. Letters only.' };
  }
  if (used.includes(trimmed)) {
    return { ok: false, reason: 'Somebody already said that.' };
  }
  const category = BY_ID.get(categoryId);
  if (category === undefined || !category.accept(trimmed)) {
    return { ok: false, reason: category?.miss ?? 'That does not fit.' };
  }
  return { ok: true, normal: trimmed };
}
