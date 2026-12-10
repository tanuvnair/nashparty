/**
 * Word checks for Pass the Bomb. No server and no API: themed lists ship in the
 * bundle, and a full English word list is fetched once when the game starts.
 */

export interface BombCategory {
  id: string;
  prompt: string;
  miss: string;
  /** A word that is always accepted, even before the full word list loads. */
  example: string;
  /** True when judging needs the full English word list. */
  needsDictionary: boolean;
  accept: (word: string) => boolean;
}

const WORD_SHAPE = /^[a-z]{3,16}$/;

function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => WORD_SHAPE.test(word));
}

/** Everyday words that work before the full list has downloaded. */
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
piano pig plant plate plum pocket potato prize puppy queen rabbit radio
rain river rock rose salt sand sheep shirt shoe snake snail snap snare
snarl sneak sniff snow snore soap sock soup space speak spice spoon sport
stamp star stone storm straw stream street stress stretch strike string
stripe strong struggle swim table thumb tiger toast train tree truck water
whale wheel whistle wolf woman yellow zebra
strap stroke stride strict strip
going doing being eating drinking running jumping swimming walking
talking singing dancing cooking fishing flying crying trying playing
reading writing sitting standing sleeping thinking smiling laughing
shouting kicking throwing catching climbing driving looking seeing
hearing feeling starting ending ringing bringing
better happy summer dinner soccer sleep
`);

const SMALL_LEXICON = new Set(LEXICON);

let dictionary: ReadonlySet<string> | null = null;
let loading: Promise<void> | null = null;

/** Replaces the full word list with `text` (one word per line). */
export function installDictionary(text: string): void {
  dictionary = new Set(words(text));
}

export function isDictionaryLoaded(): boolean {
  return dictionary !== null;
}

/**
 * Downloads the full English word list once. Safe to call often. It never
 * rejects: if the download fails, judging falls back to the small word list
 * and the next call tries again.
 */
export function loadDictionary(): Promise<void> {
  if (dictionary !== null) {
    return Promise.resolve();
  }
  loading ??= fetch(`${import.meta.env.BASE_URL}words.txt`)
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Word list answered ${response.status}.`);
      }
      return response.text();
    })
    .then(installDictionary)
    .catch(() => {
      loading = null;
    });
  return loading;
}

function isWord(word: string): boolean {
  return SMALL_LEXICON.has(word) || (dictionary?.has(word) ?? false);
}

function list(text: string): readonly string[] {
  return words(text);
}

/** Collapses plurals so "dog" and "dogs" count as one word. */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && word.endsWith('es')) {
    return word.slice(0, -2);
  }
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
}

const STICKY = list(`
honey tape glue gum syrup jam slime tar sap caramel molasses sticker velcro
grease wax dough batter mud clay resin taffy marshmallow label bandage goo
paste pitch adhesive mucus treacle toffee cement mortar plaster putty
lacquer varnish gel jelly pudding oatmeal porridge cobweb web fudge candy
lollipop gumdrop licorice epoxy sealant caulk starch icing frosting glaze
custard honeycomb flypaper superglue gluestick nutella peanutbutter
bubblegum cottoncandy cheese mozzarella sweat
`);

const COLD = list(`
ice snow winter fridge freezer hail frost glacier penguin arctic icicle
sleet slush chill polar popsicle blizzard igloo milkshake iceberg
antarctica tundra siberia yeti snowman snowflake snowball sled sleigh ski
skates hockey frozen frostbite gelato sorbet sherbet icecream lettuce
cucumber cooler icebox walrus seal reindeer mittens scarf parka december
january february chilly brisk nippy wintry shiver goosebumps greenland
iceland alaska everest mountain avalanche slushie smoothie lemonade
snowboard snowmobile blanket coat beanie
`);

const ROUND = list(`
ball coin moon wheel orange plate clock ring bubble globe pearl donut pizza
marble circle balloon button cookie planet disc hoop olive sun earth mars
jupiter saturn tire tyre bagel pancake pea grape cherry meatball melon
watermelon grapefruit lemon lime peach plum apple tomato onion pumpkin
basketball soccerball baseball tennisball golfball bowlingball volleyball
eyeball eye pupil dot bead bullet cannonball lens wreath halo orbit saucer
coaster frisbee gong tambourine yoyo compass stopwatch dial knob doorknob
bowl sphere orb bottlecap cd pie lollipop pebble snowball hubcap
porthole manhole dish cup
`);

const LOUD = list(`
siren thunder drum horn scream alarm rocket firework fireworks crowd
trumpet whistle explosion cannon thunderclap shout bang blast stereo jet
bomb gunshot volcano chainsaw jackhammer drill lawnmower helicopter
motorcycle truck train concert stadium speaker megaphone amplifier boombox
guitar cymbal gong bell bagpipe tuba trombone saxophone yell roar bark
howl thunderstorm avalanche earthquake klaxon foghorn buzzer bullhorn
crash smash slam clap applause cheer chant riot party nightclub rave
lion elephant baby toddler blender vacuum hammer
`);

const KITCHEN = list(`
spoon fork knife pan pot oven fridge kettle plate cup sink stove ladle
whisk toaster bowl spatula blender microwave apron colander grater mug
glass dishwasher freezer pantry cupboard cabinet counter countertop tongs
peeler corkscrew opener skillet wok saucepan teapot teaspoon tablespoon
chopsticks cleaver cutlery silverware tray rack sieve strainer funnel
timer thermometer mixer cooker steamer griddle grill tin foil napkin towel
sponge dishcloth tablecloth placemat jug pitcher carafe bottle jar lid
tupperware cookbook recipe stool chair table drawer kitchen rollingpin
masher scissors scale bin oil salt pepper
`);

const RED = list(`
apple blood rose brick cherry tomato fire lipstick ruby strawberry
cardinal barn pepper lobster poppy crimson beet radish ketchup wine
raspberry cranberry pomegranate tulip ladybug firetruck stopsign santa
rudolph mars devil heart valentine scarlet maroon burgundy chili paprika
cayenne salsa robin crab lava flame ember rust rooster beetroot rhubarb
carmine cerise vermilion blush flush cape cardinal stoplight fireengine
embers tongue
`);

const GREEN = list(`
grass leaf leaves frog lime pea peas broccoli spinach lettuce cucumber
kale celery cabbage avocado pickle emerald jade clover moss fern algae
shamrock turtle crocodile alligator lizard cactus olive kiwi apple
grapes mint basil parsley cilantro herb forest jungle hulk grinch yoda
shrek slime mold ivy bamboo pine tree bush hedge lawn field jungle
grasshopper caterpillar parrot dragon seaweed pistachio wasabi
`);

const HOT = list(`
sun fire lava volcano oven stove desert summer sauna steam boiling kettle
coffee tea soup chili pepper wasabi curry spice jalapeno furnace toaster
flame ember campfire bonfire barbecue grill iron radiator heater sunburn
fever tropical equator sahara sunshine heatwave microwave fireplace
magma sizzle blaze inferno hell mercury venus pan skillet charcoal
hotdog sweat beach tandoor
`);

const ANIMALS = list(`
dog cat horse cow pig sheep goat chicken duck goose turkey rabbit mouse rat
hamster squirrel beaver otter badger fox wolf bear lion tiger leopard
cheetah jaguar panther cougar lynx bobcat elephant giraffe zebra rhino
hippo camel llama alpaca donkey mule deer moose elk reindeer antelope
buffalo bison yak monkey ape gorilla chimp orangutan lemur sloth koala
kangaroo wallaby wombat platypus panda penguin eagle hawk falcon owl
crow raven robin sparrow finch parrot pigeon dove swan stork crane heron
pelican flamingo ostrich emu peacock vulture seagull hummingbird woodpecker
shark whale dolphin seal walrus orca octopus squid crab lobster shrimp
jellyfish starfish seahorse eel salmon trout tuna cod bass goldfish
frog toad turtle tortoise lizard gecko iguana snake cobra python viper
crocodile alligator bat bee wasp hornet ant termite beetle ladybug
butterfly moth spider scorpion tick flea fly mosquito cricket grasshopper
snail slug worm hedgehog skunk raccoon possum armadillo anteater meerkat
mongoose hyena jackal coyote dingo
`);

const FOOD = list(`
bread butter cheese milk egg bacon sausage ham steak burger pizza pasta
noodle rice soup salad sandwich taco burrito sushi curry fries chips
popcorn pretzel cracker cookie cake pie donut muffin cupcake brownie candy
chocolate icecream pudding custard cereal oatmeal pancake waffle toast
bagel croissant yogurt honey jam peanut almond cashew walnut pistachio
pickle olive pepper salt sugar flour dough pastry dumpling ramen nachos
lasagna meatball kebab falafel hummus omelette porridge granola biscuit
scone crumpet pudding jelly fudge toffee lollipop marshmallow chicken
turkey duck lamb pork beef fish salmon tuna shrimp lobster crab
`);

const PRODUCE = list(`
apple banana orange lemon lime grape cherry peach pear plum apricot melon
watermelon cantaloupe strawberry blueberry raspberry blackberry cranberry
mango papaya pineapple coconut kiwi fig date guava lychee pomegranate
avocado tomato potato carrot onion garlic leek celery lettuce spinach kale
cabbage broccoli cauliflower cucumber pepper pumpkin squash zucchini
eggplant radish turnip beet parsnip corn pea bean lentil mushroom ginger
asparagus artichoke okra yam cassava rhubarb tangerine grapefruit nectarine
persimmon quince currant
`);

const WEAR = list(`
shirt pants jeans shorts skirt dress jacket coat sweater hoodie vest suit
tie scarf glove mitten hat cap beanie helmet sock shoe boot sandal sneaker
slipper heel belt buckle watch ring necklace bracelet earring glasses
sunglasses apron pajamas robe bikini swimsuit trunks underwear bra
leggings tights overalls uniform costume mask cape poncho kimono sari
tuxedo gown blouse cardigan blazer jumper raincoat parka trainers loafers
clogs flipflops
`);

const BEACH = list(`
sand sea ocean wave shell seashell crab towel umbrella sunscreen sunburn
surf surfboard bikini swimsuit trunks bucket spade castle sandcastle
lifeguard seagull pier boardwalk dune shore coast tide pebble starfish
jellyfish dolphin snorkel flipper kayak sailboat yacht lighthouse cooler
volleyball frisbee coconut palm island lagoon reef sunset sunglasses
`);

const WHEELS = list(`
car bus truck van bike bicycle motorcycle scooter skateboard tricycle
unicycle wagon cart trolley stroller wheelchair tractor bulldozer
forklift train tram taxi limo jeep ambulance firetruck tank segway
rollerblades skates trailer caravan carriage chariot rickshaw wheelbarrow
hoverboard buggy sled gokart lorry excavator crane wheel tire suitcase
`);

const SCHOOL = list(`
pencil pen eraser ruler notebook textbook book backpack desk chair
blackboard whiteboard chalk marker crayon glue scissors stapler binder
folder paper homework exam test quiz teacher student principal classroom
library cafeteria gym playground recess bell locker uniform diploma
graduation lesson lecture essay report grade science math history art
music bus detention
`);

const SPORTS = list(`
soccer football basketball baseball softball tennis golf hockey rugby
cricket volleyball badminton squash boxing wrestling judo karate taekwondo
fencing archery swimming diving rowing sailing surfing skiing snowboarding
skating curling gymnastics athletics running marathon sprint hurdles
cycling skateboarding climbing bowling darts billiards snooker polo
lacrosse handball netball triathlon pentathlon yoga pilates weightlifting
parkour kayaking rafting paddleboarding
`);

const INSTRUMENTS = list(`
piano guitar violin viola cello bass harp flute piccolo clarinet oboe
bassoon saxophone trumpet trombone tuba horn drum drums cymbal triangle
tambourine xylophone marimba maracas bongo banjo mandolin ukulele
harmonica accordion organ synthesizer keyboard bagpipe sitar fiddle
recorder kazoo whistle gong bell cowbell castanets timpani
`);

const COUNTRIES = list(`
france spain italy germany portugal greece turkey russia poland sweden
norway finland denmark iceland ireland england scotland wales austria
belgium holland netherlands switzerland hungary romania ukraine croatia
serbia china japan korea india pakistan nepal thailand vietnam indonesia
malaysia singapore philippines australia zealand canada mexico brazil
argentina chile peru colombia venezuela bolivia ecuador uruguay cuba
jamaica egypt morocco algeria libya nigeria ghana kenya ethiopia tanzania
uganda sudan angola zambia zimbabwe namibia botswana madagascar iran iraq
israel jordan lebanon syria yemen oman qatar kuwait afghanistan mongolia
`);

const FLYING = list(`
bird plane airplane jet helicopter rocket kite balloon blimp drone glider
parachute eagle hawk owl bat bee wasp fly mosquito butterfly moth dragonfly
superman angel fairy witch broomstick ufo pegasus dragon phoenix arrow
frisbee boomerang zeppelin hangglider seagull pigeon crow
parrot sparrow duck goose swan stork
`);

function things(
  id: string,
  prompt: string,
  entries: readonly string[],
): BombCategory {
  const set = new Set(entries);
  const example = entries[0] ?? '';
  return {
    id,
    prompt,
    miss: 'The room will not count that.',
    example,
    needsDictionary: false,
    accept: (word) => {
      if (set.has(word)) {
        return true;
      }
      if (word.endsWith('ies') && set.has(`${word.slice(0, -3)}y`)) {
        return true;
      }
      if (word.endsWith('es') && set.has(word.slice(0, -2))) {
        return true;
      }
      return word.endsWith('s') && set.has(word.slice(0, -1));
    },
  };
}

function prefixCategory(prefix: string, example: string): BombCategory {
  return {
    id: `pre:${prefix}`,
    prompt: `Words starting with ${prefix.toUpperCase()}`,
    miss: 'This room does not know that word.',
    example,
    needsDictionary: true,
    accept: (word) => word.startsWith(prefix) && isWord(word),
  };
}

function patternCategory(
  id: string,
  prompt: string,
  example: string,
  accept: (word: string) => boolean,
): BombCategory {
  return {
    id,
    prompt,
    miss: 'This room does not know that word.',
    example,
    needsDictionary: true,
    accept: (word) => accept(word) && isWord(word),
  };
}

export const CATEGORIES: readonly BombCategory[] = [
  things('sticky', 'Things that are sticky', STICKY),
  things('cold', 'Things that are cold', COLD),
  things('round', 'Round things', ROUND),
  things('loud', 'Things that are loud', LOUD),
  things('kitchen', 'Stuff in a kitchen', KITCHEN),
  things('red', 'Things that are red', RED),
  things('green', 'Things that are green', GREEN),
  things('hot', 'Things that are hot', HOT),
  things('animals', 'Animals', ANIMALS),
  things('food', 'Things you can eat', FOOD),
  things('produce', 'Fruits and vegetables', PRODUCE),
  things('wear', 'Things you wear', WEAR),
  things('beach', 'Things at the beach', BEACH),
  things('wheels', 'Things with wheels', WHEELS),
  things('school', 'Things at school', SCHOOL),
  things('sports', 'Sports', SPORTS),
  things('instruments', 'Musical instruments', INSTRUMENTS),
  things('countries', 'Countries', COUNTRIES),
  things('flying', 'Things that fly', FLYING),
  prefixCategory('str', 'string'),
  prefixCategory('cr', 'crab'),
  prefixCategory('bl', 'blue'),
  prefixCategory('sn', 'snow'),
  prefixCategory('pr', 'prize'),
  prefixCategory('th', 'thumb'),
  prefixCategory('sh', 'shirt'),
  prefixCategory('ch', 'chair'),
  prefixCategory('gr', 'grass'),
  prefixCategory('tr', 'train'),
  prefixCategory('fl', 'flag'),
  prefixCategory('pl', 'plant'),
  patternCategory('ing', 'Words ending in ING', 'eating', (word) => word.endsWith('ing') && word.length > 4),
  patternCategory('double', 'Words with a double letter', 'apple', (word) => /(.)\1/.test(word)),
  patternCategory('five', 'Five-letter words', 'apple', (word) => word.length === 5),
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

/** A word the category always accepts. Used by tests. */
export function exampleWord(id: string): string | null {
  return BY_ID.get(id)?.example ?? null;
}

/**
 * True when a word fails only because the full word list has not downloaded
 * yet. The phone should let the host decide instead of saying no.
 */
export function mightBeValidLater(categoryId: string, raw: string, used: readonly string[]): boolean {
  const category = BY_ID.get(categoryId);
  const word = raw.trim().toLowerCase();
  return (
    category !== undefined &&
    category.needsDictionary &&
    dictionary === null &&
    WORD_SHAPE.test(word) &&
    !isUsed(word, used)
  );
}

function isUsed(word: string, used: readonly string[]): boolean {
  const key = stem(word);
  return used.some((other) => other === word || stem(other) === key);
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
  if (!WORD_SHAPE.test(trimmed)) {
    return { ok: false, reason: 'One word. Letters only.' };
  }
  if (isUsed(trimmed, used)) {
    return { ok: false, reason: 'Somebody already said that.' };
  }
  const category = BY_ID.get(categoryId);
  if (category === undefined || !category.accept(trimmed)) {
    return { ok: false, reason: category?.miss ?? 'That does not fit.' };
  }
  return { ok: true, normal: trimmed };
}
