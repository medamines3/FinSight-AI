const VALID_REGIONS = ['de', 'eu', 'global'] as const;
const VALID_CATEGORIES = ['all', 'energy', 'commodities', 'macro', 'risks'] as const;
const VALID_LANGS = ['de', 'en'] as const;

type Region = (typeof VALID_REGIONS)[number];
type Category = (typeof VALID_CATEGORIES)[number];
type Lang = (typeof VALID_LANGS)[number];
type ItemCategory = Exclude<Category, 'all'>;
type Sentiment = 'positive' | 'neutral' | 'risk';

interface NewsItem {
  title: string;
  category: ItemCategory;
  dateLabel: string;
  summary: string;
  impact: string;
  sentiment: Sentiment;
  sourceName: string;
  sourceUrl: string;
}

interface NewsSource {
  url: string;
  title: string;
}

interface MarketNewsResponse {
  region: Region;
  category: Category;
  lang: Lang;
  provider: 'gemini' | 'rss';
  updatedAt: string;
  summary: string;
  items: NewsItem[];
  sources: NewsSource[];
}

const REGION_LABELS: Record<Region, { de: string; en: string; focus: string }> = {
  de: {
    de: 'Deutschland',
    en: 'Germany',
    focus: 'Germany (including German electricity, gas, industrial costs, Bundesbank/Ifo/Destatis outlook, Mittelstand and manufacturing supply chains)',
  },
  eu: {
    de: 'Europa',
    en: 'Europe',
    focus: 'Europe and the Eurozone (including TTF gas, EU power markets, ECB rates, EU industrial commodities, tariffs and regional economic outlook)',
  },
  global: {
    de: 'Welt',
    en: 'Global',
    focus: 'Global economy (including Brent crude oil, LNG, metals, global shipping/supply chains, inflation, central banks and geopolitical risks)',
  },
};

const CATEGORY_LABELS: Record<Category, { de: string; en: string; focus: string }> = {
  all: {
    de: 'Alle Themen',
    en: 'All topics',
    focus: 'balanced coverage across energy prices (electricity, gas, oil), commodities/industrial products, macroeconomic growth trends, and economic/geopolitical risks',
  },
  energy: {
    de: 'Energiepreise',
    en: 'Energy prices',
    focus: 'electricity prices, natural gas (TTF/LNG), crude oil (Brent/WTI), grid fees, carbon pricing and energy supply outlook',
  },
  commodities: {
    de: 'Rohstoffe & Industrie',
    en: 'Commodities & industry',
    focus: 'steel, aluminium, copper, chemicals, semiconductors, industrial input prices, freight rates and supply chain bottlenecks',
  },
  macro: {
    de: 'Makrotrends',
    en: 'Macro trends',
    focus: 'GDP growth, inflation, interest rates (ECB/Fed), industrial production, wages, consumer demand and PMI indicators',
  },
  risks: {
    de: 'Risiken',
    en: 'Risks',
    focus: 'geopolitical conflicts, trade tariffs, sanctions, fiscal stress, energy shocks, insolvency trends and supply chain disruptions',
  },
};

function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

interface RssFeedConfig {
  id: string;
  name: string;
  url: string;
  regions: ReadonlyArray<Region>;
  langs: ReadonlyArray<Lang>;
  defaultCategory: ItemCategory;
  categoryBoost?: ReadonlyArray<Category>;
  pureEconomics?: boolean;
  priority: number;
}

interface ParsedRssArticle {
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  timestamp: number;
  category: ItemCategory;
  sentiment: Sentiment;
  priority: number;
}

const RSS_FEEDS: ReadonlyArray<RssFeedConfig> = [
  {
    id: 'ts-konjunktur',
    name: 'tagesschau.de',
    url: 'https://www.tagesschau.de/wirtschaft/konjunktur/index~rss2.xml',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['macro', 'risks'],
    pureEconomics: true,
    priority: 0,
  },
  {
    id: 'ts-unternehmen',
    name: 'tagesschau.de',
    url: 'https://www.tagesschau.de/wirtschaft/unternehmen/index~rss2.xml',
    regions: ['de'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['commodities', 'risks'],
    priority: 1,
  },
  {
    id: 'ts-finanzen',
    name: 'tagesschau.de',
    url: 'https://www.tagesschau.de/wirtschaft/finanzen/index~rss2.xml',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    priority: 1,
  },
  {
    id: 'tagesschau',
    name: 'tagesschau.de',
    url: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['energy', 'macro'],
    priority: 1,
  },
  {
    id: 'zeit-eco',
    name: 'ZEIT Wirtschaft',
    url: 'https://newsfeed.zeit.de/wirtschaft/index',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['energy', 'commodities', 'risks'],
    priority: 1,
  },
  {
    id: 'ntv-eco',
    name: 'n-tv Wirtschaft',
    url: 'https://www.n-tv.de/wirtschaft/rss',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['energy', 'commodities', 'risks'],
    priority: 1,
  },
  {
    id: 'faz-eco',
    name: 'FAZ Wirtschaft',
    url: 'https://www.faz.net/rss/aktuell/wirtschaft/',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['macro', 'risks'],
    priority: 2,
  },
  {
    id: 'handelsblatt',
    name: 'Handelsblatt',
    url: 'https://www.handelsblatt.com/contentexport/feed/wirtschaft',
    regions: ['de', 'eu'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['energy', 'commodities', 'risks'],
    priority: 2,
  },
  {
    id: 'inv-de-commodities',
    name: 'Investing.com DE',
    url: 'https://de.investing.com/rss/news_11.rss',
    regions: ['eu', 'global'],
    langs: ['de'],
    defaultCategory: 'commodities',
    categoryBoost: ['energy', 'commodities'],
    pureEconomics: true,
    priority: 1,
  },
  {
    id: 'dw-de',
    name: 'DW Wirtschaft',
    url: 'https://rss.dw.com/xml/rss-de-eco',
    regions: ['de', 'eu', 'global'],
    langs: ['de'],
    defaultCategory: 'macro',
    categoryBoost: ['risks', 'macro'],
    priority: 1,
  },
  {
    id: 'inv-en-indicators',
    name: 'Investing.com',
    url: 'https://www.investing.com/rss/news_95.rss',
    regions: ['eu', 'global'],
    langs: ['en'],
    defaultCategory: 'macro',
    categoryBoost: ['macro', 'risks'],
    pureEconomics: true,
    priority: 1,
  },
  {
    id: 'dw-en',
    name: 'DW Business',
    url: 'https://rss.dw.com/xml/rss-en-bus',
    regions: ['de', 'eu', 'global'],
    langs: ['en'],
    defaultCategory: 'macro',
    categoryBoost: ['macro', 'risks', 'commodities'],
    priority: 0,
  },
  {
    id: 'ecb-press',
    name: 'EZB / ECB',
    url: 'https://www.ecb.europa.eu/rss/press.html',
    regions: ['eu'],
    langs: ['de', 'en'],
    defaultCategory: 'macro',
    categoryBoost: ['macro', 'risks'],
    pureEconomics: true,
    priority: 1,
  },
  {
    id: 'ecb-stat',
    name: 'ECB Statistics',
    url: 'https://www.ecb.europa.eu/rss/statpress.html',
    regions: ['eu'],
    langs: ['de', 'en'],
    defaultCategory: 'macro',
    categoryBoost: ['macro'],
    pureEconomics: true,
    priority: 2,
  },
  {
    id: 'oilprice',
    name: 'Oilprice.com',
    url: 'https://oilprice.com/rss/main',
    regions: ['de', 'eu', 'global'],
    langs: ['en'],
    defaultCategory: 'energy',
    categoryBoost: ['energy', 'commodities'],
    pureEconomics: true,
    priority: 1,
  },
  {
    id: 'cnbc-energy',
    name: 'CNBC Energy',
    url: 'https://www.cnbc.com/id/19836768/device/rss/rss.html',
    regions: ['eu', 'global'],
    langs: ['en'],
    defaultCategory: 'energy',
    categoryBoost: ['energy', 'commodities'],
    priority: 2,
  },
  {
    id: 'bbc-biz',
    name: 'BBC Business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    regions: ['de', 'eu', 'global'],
    langs: ['en'],
    defaultCategory: 'macro',
    priority: 1,
  },
  {
    id: 'inv-en-econ',
    name: 'Investing.com Economy',
    url: 'https://www.investing.com/rss/news_25.rss',
    regions: ['global', 'eu'],
    langs: ['en'],
    defaultCategory: 'macro',
    priority: 3,
  },
];

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
  euro: '€',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name: string) => NAMED_ENTITIES[name] ?? full);
}

function cleanXmlText(raw: string): string {
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const withoutTags = withoutCdata.replace(/<[^>]*>/g, ' ');
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

function extractXmlTag(block: string, tagNames: ReadonlyArray<string>): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(':', '\\:');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
    const match = block.match(re);
    if (match && match[1]) {
      return match[1];
    }
  }
  return '';
}

function extractAtomLink(block: string): string {
  const re = /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i;
  const match = block.match(re);
  return match && match[1] ? decodeHtmlEntities(match[1].trim()) : '';
}

const OFF_TOPIC_RE =
  /\b(harry\s+potter|weihnachtsfilm\w*|christmas\s+movie\w*|home\s+alone|santa\s+clause|kino\w*|serie\w*|tv-serie|musik\w*|konzert\w*|fußball|bundesliga|sports?\b|promi\w*|celebrity|hollywood|divorce|scheidung\w*|royal\b|winzer\w*|weine?\b|rezept\w*|lachs\b|salmon\b|unwanted\s+christmas|christmas\s+present\w*|make\s+money\s+from|smart\s+glasses|use\s+by\s+children|social\s+media|interview\s+tip|wild\s+predictions|home\s+energy\s+rebates|snowstorm|schneesturm|cancel\s+\d+\s+flights|defense\s+bill|hope\s+certificate|no\s+immediate\s+plan.*military|tiktok|newsletter|prämie|kundensystematik|rundschreiben|spionageskandal|täuschen\s+entwickler|lab-grown\s+diamond|card\s+data.*hack|cyber-attack\s+warning|warship|navy|militia|airstrike|killed\s+in|ceasefire|embassy|submarines?|wirtschaft\s+vor\s+acht|tagesschau\s+vom|plusminus\s+vom|gepäckaufgabe|wartechaos|reiseverzögerung\w*|kinderwunsch|schokolade|schloss\s+bellevue|hoffnungsträgerin|hört\s+auf\s+merkel|verdienen\s+sie\s+genug|berechnen\s+sie\s+es)\b/i;

const GERMANY_RE =
  /\b(deutschland\w*|deutsch(?:e|en|er|es|em|lands?)\b|germany|german\b|bundesbank|destatis|statistisches\s+bundesamt|ifo(?:[-\s]?institut|[-\s]?index)?\b|diw\b|zew\b|dihk\b|bdi\b|wirtschaftsweise\w*|schnitzer|sachverständigenrat|dax\b|mdax\b|sdax\b|bundesregierung|bundeswirtschafts\w*|bundesfinanz\w*|bundesnetzagentur|bnetza|bundestag|bundesrat|bundesamt|berlin\w*|münchen|hamburg\w*|frankfurt\w*|köln|düsseldorf|stuttgart|ruhrgebiet|mittelstand|handwerk\w*|kalte\s+progression|söder|habeck|merz|scholz|lindner|wildberger|vw\b|volkswagen|bmw\b|mercedes|porsche|audi\b|siemens|basf|sap\b|allianz|bayer|continental|bosch|rwe\b|e\.on|uniper|deutsche\s+bank|commerzbank|deutsche\s+bahn|deutsche\s+telekom|lufthansa|thyssenkrupp|infineon|henkel|adidas|biontech|vergesellschaftung\w*|wohnungsnot)\b/i;

const NON_GERMANY_TITLE_RE =
  /\b(usa|us-|u\.s\.|amerika\w*|trump|biden|china|chines\w*|peking|beijing|russland|russisch\w*|russia\w*|japan\w*|tokyo|tokioter|nigeria\w*|mexiko|mexico|mexican|syria\w*|syrien|qatar|katar|iran\w*|hormus|hormuz|israel\w*|türkei|turkey|indien|india\w*|kanada|canada|großbritannien|uk\b|britain|british|frankreich|france|french|italien|italy|italian|spanien|spain|spanish|polen|poland|polish|niederlande|netherlands|dutch|belgien|belgium|schweiz|switzerland|österreich|austria|schweden|sweden|norwegen|norway|nordsee|north\s+sea|europäisch\w*|europe\w*|eurozone|euroraum|euro\s+area|ezb|ecb|eu-kommission|eu-indien|brasilien|brazil|südkorea|south\s+korea)\b/i;

const EUROPE_RE =
  /\b(europa\w*|europäisch\w*|europe\w*|eurozone|euroraum|euro\s+area|\beu-\w*|\beu\b|ezb\b|ecb\b|eurosystem|eurostat|lagarde|schnabel|brüssel|brussels|euronext|ttf\b|nordsee|north\s+sea|stoxx|cac\s*40|ftse|ibex|frankreich|france|french|italien|italy|italian|spanien|spain|spanish|niederlande|netherlands|dutch|polen|poland|polish|belgien|belgium|österreich|austria|schweiz|switzerland|schweden|sweden|norwegen|norway|dänemark|denmark|finnland|finland|griechenland|greece|portugal|irland|ireland|tschech\w*|czech|ungarn|hungary|rumänien|romania|großbritannien|uk\b|britain|british|brexit|deutschland\w*|germany|german\b|bundesbank|destatis|ifo\b|dax\b)\b/i;

const NON_EUROPE_ONLY_TITLE_RE =
  /\b(usa|us-|u\.s\.|trump|china|chines\w*|beijing|peking|russland|russia\w*|japan\w*|tokyo|nigeria\w*|mexiko|mexico|mexican|syria\w*|syrien|qatar|katar|iran\w*|israel\w*|kanada|canada|indien|india\w*|brasilien|brazil|südkorea|south\s+korea|saudi|jeddah|australia\w*)\b/i;

function matchesStrictRegion(title: string, summary: string, region: Region): boolean {
  if (region === 'global') return true;
  if (region === 'de') {
    const titleHasDe = GERMANY_RE.test(title);
    if (titleHasDe) return true;
    // Reject if the headline explicitly targets another country/region without mentioning Germany
    if (NON_GERMANY_TITLE_RE.test(title)) return false;
    // Otherwise require an explicit Germany mention in the summary AND no foreign-country focus
    return GERMANY_RE.test(summary) && !NON_GERMANY_TITLE_RE.test(summary);
  }
  // region === 'eu'
  if (EUROPE_RE.test(title)) return true;
  if (NON_EUROPE_ONLY_TITLE_RE.test(title)) return false;
  return EUROPE_RE.test(summary);
}

const STRICT_ECON_RE =
  /\b(wirtschaft\w*|konjunktur\w*|bip|gdp|inflation\w*|verbraucherpreis\w*|cpi|pmi|zins\w*|leitzins\w*|interest\s+rate\w*|rate\s+cut\w*|rate\s+hike\w*|geldpolitik\w*|monetary\s+policy|notenbank\w*|central\s+bank\w*|ezb|ecb|bundesbank|fed\b|boj\b|haushalt\w*|budget\w*|staatsausgaben|staatsverschuldung|fiscal|debt|defizit\w*|deficit\w*|handelsbilanz\w*|trade\s+balance|leistungsbilanz\w*|balance\s+of\s+payments|freihandel\w*|free\s+trade|handelsgleichgewicht|trade\s+truce|handelskrieg\w*|trade\s+war|trade\s+corridor|zoll|zölle\w*|exportzölle\w*|tariff\w*|export\w*|import\w*|arbeitsmarkt\w*|arbeitslos\w*|jobless\s+claims|unemployment|lohn\w*|löhne\w*|wage\w*|rezession\w*|recession\w*|wachstum\w*|growth|prognose\w*|forecast\w*|economic\s+chaos|econom\w*|immobilien\w*|housing|einzelhandel\w*|retail|verbraucher\w*|consumer\w*|dax|aktie\w*|aktien\w*|dividende\w*|börse\w*|stock\w*|equity|bond\w*|anleihe\w*|rendite\w*|yield\w*|dollar|euro|wechselkurs\w*|stellenabbau|abfindung\w*|layoff\w*|insolvenz\w*|pleite\w*|bankrupt\w*|umsatz|umsätze|revenue|gewinn\w*|profit\w*|marge\w*|margin\w*|übernahme\w*|takeover|investition\w*|investment\w*|banken\w*|banking|macroprudential|prudential|capital\s+buffer|strom\w*|energie\w*|energy|erdgas\w*|gaspreis\w*|natural\s+gas|gas\s+demand|gas\s+storage|ölpreis\w*|oil\s+price\w*|oil\b|rohöl\w*|crude|brent|wti|lng|opec|spritpreis\w*|kraftstoff\w*|fuel|diesel|wind\s+farm|windpark\w*|windkraft\w*|solar\w*|kernkraft\w*|nuclear|stromnetz|power\s+grid|co2|carbon|stahl\w*|steel|kupfer\w*|copper|aluminium|alumini?um|goldpreis\w*|gold\s+price|silber|silver|rohstoff\w*|commodit\w*|weizen|wheat|getreide|grain|seltene\s+erden|rare\s+earth\w*|halbleiter\w*|semiconductor\w*|chip\w*|lieferkette\w*|supply\s+chain\w*|schifffahrtsrisik\w*|fracht\w*|freight|industrie\w*|industrial|manufactur\w*|autobauer|autoindustrie|carmaker\w*|evs?\b|e-mobilität|eia|wto|steuer\w*|tax\w*|inventories)\b/i;

function isStrictlyEconomic(title: string, summary: string, feed: RssFeedConfig): boolean {
  const combined = `${title} ${summary}`;
  if (OFF_TOPIC_RE.test(combined)) return false;
  if (STRICT_ECON_RE.test(title)) return true;
  // Pure institutional feeds (ECB press/stat, commodities/indicators) may describe policy concisely in summary
  if (feed.pureEconomics && STRICT_ECON_RE.test(summary)) return true;
  return false;
}

const ENERGY_RE =
  /\b(strom\w*|energie\w*|erdgas\w*|gaspreis\w*|gas|ölpreis\w*|rohöl\w*|heizöl\w*|kraftwerk\w*|windkraft\w*|windpark\w*|solar\w*|pv|photovoltaik|kohle\w*|kernkraft\w*|atomkraft\w*|brent|wti|lng|opec|spritpreis\w*|kraftstoff\w*|electricity|power\s+grid|power\s+plant|power\s+price|energy|natural\s+gas|crude|oil|oilprice|wind\s+farm|wind\s+power|renewable\w*|carbon|co2|emission\w*|refiner\w*|barrel\w*|fuel|diesel|gasoline|nuclear|coal|gas\s+storage|gas\s+demand|eia)\b/gi;

const COMMODITIES_RE =
  /\b(stahl\w*|kupfer\w*|aluminium\w*|metall\w*|rohstoff\w*|chemie\w*|halbleiter\w*|lieferkette\w*|fracht\w*|container\w*|schifffahrt\w*|industrie\w*|batterie\w*|lithium|kunststoff\w*|weizen|getreide|holz|bergbau\w*|goldpreis|seltene\s+erden|steel|copper|alumini?um|metal\w*|commodit\w*|chemical\w*|semiconductor\w*|chip\w*|supply\s+chain\w*|freight|shipping|cargo|port\w*|manufactur\w*|industrial|lithium|battery|batteries|mining|wheat|grain|cobalt|nickel|rare\s+earth\w*|gold|silver)\b/gi;

const RISK_RE =
  /\b(zoll|zölle\w*|exportzölle\w*|sanktion\w*|krieg\w*|konflikt\w*|krise\w*|insolvenz\w*|pleite\w*|risiko|risiken|streik\w*|warnung\w*|rückgang\w*|einbruch\w*|rezession\w*|schuld\w*|defizit\w*|handelskrieg\w*|stellenabbau|entlassung\w*|schifffahrtsrisik\w*|abfindung\w*|export\s+ban|tariff\w*|sanction\w*|war|wars|conflict\w*|crisis|crises|insolvenc\w*|bankrupt\w*|risk\w*|strike\w*|warning\w*|recession\w*|debt|deficit\w*|disrupt\w*|geopolit\w*|outage\w*|shortage\w*|layoff\w*|shutdown\w*|threat\w*|turmoil|volatility|crash\w*|oversupply|glut|tougher\s+202\d|economic\s+chaos|falling\s+behind)\b/gi;

const MACRO_RE =
  /\b(bip|wachstum\w*|inflation\w*|verbraucherpreis\w*|zins\w*|ezb|bundesbank|konjunktur\w*|arbeitsmarkt\w*|arbeitslos\w*|lohn\w*|löhne\w*|verbraucher\w*|einzelhandel\w*|export\w*|prognose\w*|notenbank\w*|geldpolitik|haushalt\w*|staatsausgaben|handelsbilanz\w*|leistungsbilanz\w*|freihandel\w*|steuer\w*|immobilien\w*|gdp|growth|inflation|interest\s+rate\w*|rate\s+cut\w*|rate\s+hike\w*|ecb|fed|boj|federal\s+reserve|central\s+bank\w*|employment|unemployment|jobless|wage\w*|consumer\w*|retail|export\w*|forecast\w*|outlook|econom\w*|pmi|cpi|fiscal|monetary|budget|tax\w*|trade\s+balance|balance\s+of\s+payments|wto|inventories)\b/gi;

function countMatches(text: string, pattern: RegExp): number {
  pattern.lastIndex = 0;
  const matches = text.match(pattern);
  return matches ? matches.length : 0;
}

function classifyRssCategory(text: string, defaultCategory: ItemCategory): ItemCategory {
  const scores: Record<ItemCategory, number> = {
    energy: countMatches(text, ENERGY_RE) * 1.4,
    commodities: countMatches(text, COMMODITIES_RE) * 1.35,
    risks: countMatches(text, RISK_RE) * 1.25,
    macro: countMatches(text, MACRO_RE),
  };

  let best: ItemCategory = defaultCategory;
  let bestScore = scores[defaultCategory] > 0 ? scores[defaultCategory] : 0;

  (['energy', 'commodities', 'risks', 'macro'] as const).forEach((cat) => {
    if (scores[cat] > bestScore) {
      best = cat;
      bestScore = scores[cat];
    }
  });

  return best;
}

const SENTIMENT_RISK_RE =
  /\b(zoll|zölle\w*|sanktion\w*|krieg|konflikt\w*|krise\w*|insolvenz\w*|pleite\w*|streik\w*|warnung\w*|rückgang\w*|einbruch\w*|rezession\w*|verlust\w*|stürzt\w*|knappheit\w*|teurer|schock\w*|stellenabbau|entlassung\w*|tariff\w*|sanction\w*|war|conflict\w*|crisis|insolvenc\w*|bankrupt\w*|strike\w*|warning\w*|slump\w*|plunge\w*|drop\w*|fall\w*|recession\w*|loss\w*|shortage\w*|shock\w*|layoff\w*|disrupt\w*|freeze\w*|risk\w*|threat\w*|fear\w*|downturn\w*|weak\w*|shrink\w*)\b/i;

const SENTIMENT_POS_RE =
  /\b(wachstum\w*|erholt\w*|erholung\w*|rekord\w*|gewinn\w*|überschuss\w*|entlastung\w*|günstiger|aufschwung\w*|investition\w*|expansion\w*|zinssenkung\w*|boom\w*|growth|recover\w*|record|profit\w*|surplus|boost\w*|expand\w*|expansion|easing|rate\s+cut\w*|cheaper|optimis\w*|milestone\w*|begins\s+operations|breakthrough|upgrade\w*|rebound\w*)\b/i;

function classifyRssSentiment(text: string): Sentiment {
  if (SENTIMENT_RISK_RE.test(text)) return 'risk';
  if (SENTIMENT_POS_RE.test(text)) return 'positive';
  return 'neutral';
}

function formatRssDate(timestamp: number, lang: Lang): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return new Date().toISOString().slice(0, 10);
  }
  try {
    return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toISOString().slice(0, 10);
  }
}

function parseFeedXml(xml: string, feed: RssFeedConfig): ParsedRssArticle[] {
  const blocks: string[] = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    blocks.push(m[1]);
  }
  if (blocks.length === 0) {
    const entryMatches = xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi);
    for (const m of entryMatches) {
      blocks.push(m[1]);
    }
  }

  const articles: ParsedRssArticle[] = [];
  for (const block of blocks.slice(0, 24)) {
    const rawTitle = extractXmlTag(block, ['title']);
    const title = cleanXmlText(rawTitle).slice(0, 180);
    if (!title) continue;

    const rawLink = extractXmlTag(block, ['link']) || extractAtomLink(block);
    const cleanedLink = cleanXmlText(rawLink);
    const url = sanitizeHttpUrl(cleanedLink);
    if (!url) continue;

    const rawDesc = extractXmlTag(block, ['description', 'summary', 'content:encoded', 'content']);
    let summary = cleanXmlText(rawDesc).slice(0, 320);
    if (summary.length === 320) {
      summary = `${summary.replace(/\s+\S*$/, '')}…`;
    }
    if (!summary) {
      summary = title;
    }

    const rawDate = cleanXmlText(extractXmlTag(block, ['pubDate', 'dc:date', 'published', 'updated']));
    const parsedTs = rawDate ? Date.parse(rawDate) : Number.NaN;
    const timestamp = Number.isFinite(parsedTs) ? parsedTs : Date.now();

    if (!isStrictlyEconomic(title, summary, feed)) continue;

    const combined = `${title} ${summary}`;
    articles.push({
      title,
      summary,
      url,
      sourceName: feed.name,
      timestamp,
      category: classifyRssCategory(combined, feed.defaultCategory),
      sentiment: classifyRssSentiment(combined),
      priority: feed.priority,
    });
  }

  return articles;
}

function selectFeedsForQuery(region: Region, category: Category, lang: Lang): RssFeedConfig[] {
  const candidates = RSS_FEEDS.filter((feed) => {
    if (!feed.regions.includes(region)) return false;
    if (feed.langs.includes(lang)) return true;
    // Never mix German-only feeds into English queries or vice versa for Germany
    if (lang === 'en' && feed.langs.every((l) => l === 'de')) return false;
    if (region === 'de' && lang === 'de' && !feed.langs.includes('de')) return false;
    if (feed.categoryBoost && (category === 'all' || feed.categoryBoost.includes(category))) {
      return true;
    }
    return region === 'global' && lang === 'en';
  });

  candidates.sort((a, b) => {
    const aLangScore = a.langs.includes(lang) ? 0 : 2;
    const bLangScore = b.langs.includes(lang) ? 0 : 2;
    const aBoost = category !== 'all' && a.categoryBoost?.includes(category) ? -2 : 0;
    const bBoost = category !== 'all' && b.categoryBoost?.includes(category) ? -2 : 0;
    return a.priority + aLangScore + aBoost - (b.priority + bLangScore + bBoost);
  });

  return candidates.slice(0, region === 'de' && lang === 'de' ? 8 : 6);
}

export async function fetchRssNews(
  signal: AbortSignal,
  region: Region,
  category: Category,
  lang: Lang,
): Promise<MarketNewsResponse> {
  const selectedFeeds = selectFeedsForQuery(region, category, lang);
  const results = await Promise.allSettled(
    selectedFeeds.map(async (feed) => {
      const response = await fetch('/market-feed', {
        method: 'POST',
        headers: {'Content-Type':'application/json','X-Session':window.__FINSIGHT_CONFIG__?.sessionToken ?? ''},
        body: JSON.stringify({feed:feed.url}),
        signal,
      });
      if (!response.ok) {
        throw new Error(`Feed ${feed.id} returned HTTP ${response.status}`);
      }
      const xml = await response.text();
      return parseFeedXml(xml, feed);
    }),
  );

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const allArticles: ParsedRssArticle[] = [];
  let succeededFeeds = 0;

  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    succeededFeeds += 1;
    for (const article of res.value) {
      if (!matchesStrictRegion(article.title, article.summary, region)) continue;
      const titleKey = article.title.toLowerCase().slice(0, 80);
      if (seenUrls.has(article.url) || seenTitles.has(titleKey)) continue;
      seenUrls.add(article.url);
      seenTitles.add(titleKey);
      allArticles.push(article);
    }
  }

  if (succeededFeeds === 0) {
    throw new Error('All live RSS feeds failed to respond.');
  }

  // Filter by requested category first; sort newest-first with gentle preference for matching sources
  allArticles.sort((a, b) => b.timestamp - a.timestamp);

  let chosen: ParsedRssArticle[];
  if (category === 'all') {
    // Pick up to 2 per source first for diversity across publishers
    const perSource = new Map<string, number>();
    const diverse: ParsedRssArticle[] = [];
    const overflow: ParsedRssArticle[] = [];
    for (const article of allArticles) {
      const count = perSource.get(article.sourceName) ?? 0;
      if (count < 2) {
        diverse.push(article);
        perSource.set(article.sourceName, count + 1);
      } else {
        overflow.push(article);
      }
    }
    chosen = [...diverse, ...overflow].slice(0, 6);
  } else {
    chosen = allArticles.filter((article) => article.category === category).slice(0, 6);
  }

  const items: NewsItem[] = chosen.map((article) => ({
    title: article.title,
    category: article.category,
    dateLabel: formatRssDate(article.timestamp, lang),
    summary: article.summary,
    impact: '',
    sentiment: article.sentiment,
    sourceName: article.sourceName,
    sourceUrl: article.url,
  }));

  const uniqueSources = new Map<string, NewsSource>();
  for (const article of chosen) {
    if (!uniqueSources.has(article.url)) {
      uniqueSources.set(article.url, {
        url: article.url,
        title: `${article.sourceName} — ${article.title}`.slice(0, 90),
      });
    }
  }

  const publishers = Array.from(new Set(chosen.map((a) => a.sourceName)));
  const regionName = REGION_LABELS[region][lang];
  const categoryName = CATEGORY_LABELS[category][lang];

  const summary =
    items.length === 0
      ? ''
      : lang === 'de'
        ? `${items.length} gefilterte Wirtschaftsmeldungen (${regionName} · ${categoryName}) ausschließlich aus Wirtschafts-, Energie- und Zentralbank-Feeds (${publishers.join(', ')}).`
        : `${items.length} filtered economic headlines (${regionName} · ${categoryName}) exclusively from economics, energy, and central bank feeds (${publishers.join(', ')}).`;

  return {
    region,
    category,
    lang,
    provider: 'rss',
    updatedAt: new Date().toISOString(),
    summary,
    items,
    sources: Array.from(uniqueSources.values()).slice(0, 8),
  };
}

