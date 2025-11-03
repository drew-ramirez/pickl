// src/lib/data/champions.ts
// Champion catalog + helpers for CDragon/DDragon image URLs and alias resolution.

export type Champion = {
  /** Canonical display name (what you show to users) */
  displayName: string;
  /** DDragon-style alias key (e.g. "Aatrox", "JarvanIV", "KSante", "MonkeyKing" for Wukong) */
  alias: string;
};

/** Extra names Riot/old clients used that people still type sometimes. */
export const LEGACY_ALIASES: Record<string, string> = {
  // Provided by you
  monkeyking: "Wukong",      // old key used by DDragon
  cardmaster: "TwistedFate",
  armordillo: "Rammus",
  steamgolem: "Blitzcrank",
  cryophoenix: "Anivia",
  greenterror: "Chogath",
  oriana: "Orianna",
  xinzhaorework: "XinZhao",

  // Common community inputs (map to current DDragon alias)
  aurelionsol: "AurelionSol",
  belveth: "Belveth",
  chogath: "Chogath",
  drmundo: "DrMundo",
  jarvaniv: "JarvanIV",
  kaisa: "Kaisa",
  khazix: "Khazix",
  kogmaw: "KogMaw",
  kSante: "KSante",
  leblanc: "Leblanc",
  missfortune: "MissFortune",
  masteryi: "MasterYi",
  nunu: "Nunu",
  reksai: "RekSai",
  tahmkench: "TahmKench",
  twistedfate: "TwistedFate",
  velkoz: "Velkoz",
  xinzhao: "XinZhao",
  wukong: "MonkeyKing",  // DDragon alias key
};

/** Normalize free-form strings to a safe lookup key. */
function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** A few display→alias exceptions where TitleCase isn’t what DDragon uses. */
const DISPLAY_TO_ALIAS_EXCEPTIONS: Record<string, string> = {
  "Aurelion Sol": "AurelionSol",
  "Bel'Veth": "Belveth",
  "Cho'Gath": "Chogath",
  "Dr. Mundo": "DrMundo",
  "Jarvan IV": "JarvanIV",
  "Kai'Sa": "Kaisa",
  "Kha'Zix": "Khazix",
  "Kog'Maw": "KogMaw",
  "K'Sante": "KSante",
  "LeBlanc": "Leblanc",
  "Miss Fortune": "MissFortune",
  "Master Yi": "MasterYi",
  "Nunu & Willump": "Nunu",
  "Renata Glasc": "Renata",
  "Rek'Sai": "RekSai",
  "Tahm Kench": "TahmKench",
  "Twisted Fate": "TwistedFate",
  "Vel'Koz": "Velkoz",
  "Wukong": "MonkeyKing",
  "Xin Zhao": "XinZhao",
};

/** Turn a display name into its DDragon alias. */
function toAlias(displayName: string): string {
  const ex = DISPLAY_TO_ALIAS_EXCEPTIONS[displayName];
  if (ex) return ex;
  // Generic: strip punctuation, TitleCase words, join.
  return displayName
    .replace(/&/g, " ")
    .replace(/[.'’]/g, "")
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join("");
}

/** Champion display names (complete, incl. Smolder/Aurora). */
const DISPLAY_NAMES = [
  "Aatrox","Ahri","Akali","Akshan","Alistar","Amumu","Anivia","Annie","Aphelios","Ashe",
  "Aurelion Sol","Aurora","Azir","Bard","Bel'Veth","Blitzcrank","Brand","Braum","Briar",
  "Caitlyn","Camille","Cassiopeia","Cho'Gath","Corki","Darius","Diana","Dr. Mundo","Draven",
  "Ekko","Elise","Evelynn","Ezreal","Fiddlesticks","Fiora","Fizz","Galio","Gangplank","Garen",
  "Gnar","Gragas","Graves","Gwen","Hecarim","Heimerdinger","Hwei","Illaoi","Irelia","Ivern",
  "Janna","Jarvan IV","Jax","Jayce","Jhin","Jinx","K'Sante","Kai'Sa","Kalista","Karma",
  "Karthus","Kassadin","Katarina","Kayle","Kayn","Kennen","Kha'Zix","Kindred","Kled","Kog'Maw",
  "LeBlanc","Lee Sin","Leona","Lillia","Lissandra","Lucian","Lulu","Lux","Malphite","Malzahar",
  "Maokai","Master Yi","Milio","Miss Fortune","Mordekaiser","Morgana","Naafiri","Nami","Nasus",
  "Nautilus","Neeko","Nidalee","Nilah","Nocturne","Nunu & Willump","Olaf","Orianna","Ornn",
  "Pantheon","Poppy","Pyke","Qiyana","Quinn","Rakan","Rammus","Rek'Sai","Rell","Renata Glasc",
  "Renekton","Rengar","Riven","Rumble","Ryze","Samira","Sejuani","Senna","Seraphine","Sett",
  "Shaco","Shen","Shyvana","Singed","Sion","Sivir","Skarner","Smolder","Sona","Soraka","Swain",
  "Sylas","Syndra","Tahm Kench","Taliyah","Talon","Taric","Teemo","Thresh","Tristana","Trundle",
  "Tryndamere","Twisted Fate","Twitch","Udyr","Urgot","Varus","Vayne","Veigar","Vel'Koz","Vex",
  "Vi","Viego","Viktor","Vladimir","Volibear","Warwick","Wukong","Xayah","Xerath","Xin Zhao",
  "Yasuo","Yone","Yorick","Yuumi","Zac","Zed","Zeri","Ziggs","Zilean","Zoe","Zyra"
] as const;

/** The catalog you can feed directly to your modal. */
export const champions: Champion[] = DISPLAY_NAMES.map((n) => ({
  displayName: n,
  alias: toAlias(n),
}));

/** Reverse index for quick lookups. */
const byAlias = new Map(champions.map((c) => [norm(c.alias), c]));
const byDisplay = new Map(champions.map((c) => [norm(c.displayName), c]));

/** Resolve *anything* (alias, display, legacy) to the champion object. */
export function resolveChampion(input: string): Champion | null {
  const k = norm(input);
  if (byAlias.has(k)) return byAlias.get(k)!;
  if (byDisplay.has(k)) return byDisplay.get(k)!;
  const legacy = LEGACY_ALIASES[k];
  if (legacy) return byAlias.get(norm(legacy)) ?? byDisplay.get(norm(legacy)) ?? null;
  return null;
}

/** Case-insensitive search on displayName and alias. */
export function searchChampions(q: string): Champion[] {
  const s = norm(q);
  if (!s) return champions;
  return champions.filter(
    (c) => norm(c.displayName).includes(s) || norm(c.alias).includes(s)
  );
}

/** CommunityDragon square icon (auto-normalizes to CDragon slug). */
export function cdragonSquare(input: string): string {
  // CDragon uses lowercase slugs; most are unhyphenated; a few use hyphens.
  // We'll special-case the hyphen ones; otherwise just strip punctuation + lowercase.
  const c = resolveChampion(input);
  if (!c) {
    const slug = norm(input);
    return `https://cdn.communitydragon.org/latest/champion/${slug}/square`;
  }
  const id = norm(c.displayName);
  const hyphenMap: Record<string,string> = {
    // very small set of true hyphen slugs on CDragon
    "aurelionsol": "aurelion-sol",
    "drmundo": "dr-mundo",
    "jarvaniv": "jarvan-iv",
    "leesin": "lee-sin",
    "masteryi": "master-yi",
    "missfortune": "miss-fortune",
    "tahmkench": "tahm-kench",
    "twistedfate": "twisted-fate",
    "xinzhao": "xin-zhao",
  };
  const slug = hyphenMap[id] ?? id; // most are just the id (e.g. "ahri", "wukong", "belveth")
  return `https://cdn.communitydragon.org/latest/champion/${slug}/square`;
}

/** DDragon small square icon (needs a version; alias is DDragon-style). */
export function ddragonSquare(version: string, input: string): string {
  const c = resolveChampion(input);
  const alias = c ? c.alias : input;
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${alias}.png`;
}

/** DDragon splash (0.jpg is the base skin). */
export function ddragonSplash(aliasOrName: string, skinIndex = 0): string {
  const c = resolveChampion(aliasOrName);
  const alias = c ? c.alias : aliasOrName;
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${alias}_${skinIndex}.jpg`;
}

const LOADSCREEN_NEEDS_ZERO = new Set<string>([
  'ahri',
  'anivia',
  'akali',
  'corki',
  'drmundo',
  'ezreal',
  'fiddlesticks',
  'hecarim',
  'jarvaniv',
  'kassadin',
  'katarina',
  'kayle',
  'leesin',
  'lux',
  'masteryi',
  'missfortune',
  'nocturne',
  'renekton',
  'shen',
  'tristana',
  'vayne',
  'volibear'
]);

const CDRAGON = 'https://raw.communitydragon.org/latest';


// get the canonical alias slug for a champion
function championSlug(aliasOrName: string): string {
  const champion = resolveChampion(aliasOrName);
  const alias = (champion ? champion.alias : aliasOrName) ?? '';
  return alias.toLowerCase();
}


export function championSplashTile(aliasOrName: string, skinIndex = 0): string {
  const slug = championSlug(aliasOrName);
  return `${CDRAGON}/plugins/rcp-be-lol-game-data/global/default/assets/characters/${slug}/skins/base/images/${slug}_splash_tile_${skinIndex}.jpg`;
}


export function championSplashCentered(aliasOrName: string, skinIndex = 0): string {
  const slug = championSlug(aliasOrName);
  return `${CDRAGON}/plugins/rcp-be-lol-game-data/global/default/assets/characters/${slug}/skins/base/images/${slug}_splash_centered_${skinIndex}.jpg`;
}

export function championLoadscreen(aliasOrName: string): string {
  const slug = championSlug(aliasOrName);
  const needsZero = LOADSCREEN_NEEDS_ZERO.has(slug);
  const filename = `${slug}loadscreen${needsZero ? '_0' : ''}.png`;
  return `${CDRAGON}/game/assets/characters/${slug}/skins/base/${filename}`;
}