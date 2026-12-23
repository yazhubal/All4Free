import * as cheerio from 'cheerio';
import { resolveRegion } from './plzRegions.js';

const BASE_URL = 'https://www.kleinanzeigen.de';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes polite cache

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
};

export const CATEGORIES = [
  {
    id: 'all',
    label: 'Alle Fitnessgeräte',
    shortLabel: 'Alle',
    queries: ['hanteln', 'hantelbank', 'fitnessgerät', 'ergometer', 'fitness'],
  },
  {
    id: 'dumbbells',
    label: 'Hanteln & Gewichte',
    shortLabel: 'Hanteln',
    queries: ['hanteln', 'kurzhantel', 'kettlebell', 'hantelscheiben'],
    keywords: [
      'hantel',
      'kurzhantel',
      'kettlebell',
      'gewicht',
      'scheibe',
      'dumbbell',
      'kugelhantel',
      'manschette',
    ],
  },
  {
    id: 'barbells',
    label: 'Langhanteln & Bänke',
    shortLabel: 'Bänke & Racks',
    queries: ['hantelbank', 'langhantel', 'kraftstation'],
    keywords: [
      'langhantel',
      'hantelbank',
      'bank',
      'drückerbank',
      'barbell',
      'sz-stange',
      'sz stange',
      'squat',
      'rack',
      'kraftstation',
      'kraftturm',
      'dip',
      'klimmzug',
      'powertower',
    ],
  },
  {
    id: 'machines',
    label: 'Geräte & Cardio',
    shortLabel: 'Geräte & Cardio',
    queries: ['ergometer', 'heimtrainer', 'crosstrainer', 'fitnessgerät'],
    keywords: [
      'ergometer',
      'heimtrainer',
      'crosstrainer',
      'laufband',
      'rudergerät',
      'stepper',
      'trampolin',
      'vibrationsplatte',
      'bauchtrainer',
      'rückentrainer',
      'beinpresse',
      'latzug',
      'gerät',
      'maschine',
      'spinning',
      'fahrradtrainer',
      'ellipsentrainer',
      'ab roller',
      'abtrainer',
    ],
  },
  {
    id: 'accessories',
    label: 'Matten, Yoga & Zubehör',
    shortLabel: 'Zubehör',
    queries: ['fitnessmatte', 'gymnastikball', 'boxsack', 'yogamatte'],
    keywords: [
      'matte',
      'yoga',
      'pilates',
      'gymnastik',
      'ball',
      'faszien',
      'band',
      'bänder',
      'springseil',
      'boxsack',
      'boxhandschuh',
      'balance',
      'hula',
      'reifen',
      'rolle',
      'wheel',
      'rad',
      'liegestütz',
      'griff',
      'zubehör',
      'schlinge',
      'trx',
    ],
  },
];

// Wanted / exchange / non-gym patterns to strictly reject
const WANTED_PATTERNS = [
  /^\s*suche\b/i,
  /\bsuche\s+(dringend|kostenlos|günstig|hantel|fitness|geräte|ergometer|bank)/i,
  /\bgesucht\b/i,
  /\bwer\s+hat\b.*\bzu\s+verschenken/i,
  /\btausche\b/i,
  /\bzu\s+tauschen\b/i,
];

const NON_FREE_PRICE_PATTERN = /\b\d+[.,]?\d*\s*€|\bvb\b/i;

const GYM_RELEVANCE_TERMS = [
  'fitness',
  'gym',
  'hantel',
  'gewicht',
  'kettlebell',
  'barbell',
  'dumbbell',
  'ergometer',
  'heimtrainer',
  'crosstrainer',
  'laufband',
  'rudergerät',
  'stepper',
  'kraftstation',
  'kraft',
  'training',
  'trainer',
  'sport',
  'workout',
  'muskel',
  'bauch',
  'rücken',
  'yoga',
  'pilates',
  'gymnastik',
  'klimmzug',
  'liegestütz',
  'boxsack',
  'box',
  'trampolin',
  'faszien',
  'vibrationsplatte',
  'hula',
  'springseil',
  'matte',
  'scheibe',
  'stange',
  'bank',
  'rack',
  'cardio',
  'spinning',
  'balance',
  'expande',
  'medizinball',
  'pezziball',
  'kettle',
  'shaker',
  'protein',
];

const cache = new Map();

/**
 * Parse German Kleinanzeigen relative date strings into a sortable epoch timestamp.
 * Examples: "Heute, 15:12", "Gestern, 09:45", "21.12.2026"
 */
export function parseGermanDate(dateText) {
  const raw = (dateText || '').trim();
  const now = new Date();

  const todayMatch = raw.match(/Heute,\s*(\d{1,2}):(\d{2})/i);
  if (todayMatch) {
    const d = new Date(now);
    d.setHours(Number(todayMatch[1]), Number(todayMatch[2]), 0, 0);
    return d.getTime();
  }

  const yesterdayMatch = raw.match(/Gestern,\s*(\d{1,2}):(\d{2})/i);
  if (yesterdayMatch) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    d.setHours(Number(yesterdayMatch[1]), Number(yesterdayMatch[2]), 0, 0);
    return d.getTime();
  }

  const dmyMatch = raw.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dmyMatch) {
    const d = new Date(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]) - 1,
      Number(dmyMatch[1]),
      12,
      0,
      0
    );
    return d.getTime();
  }

  return 0;
}

/**
 * Categorize a listing into one of our fitness equipment categories.
 * Evaluates specific categories (barbells/benches, machines) before broader
 * substring matches like "hantel" so "Hantelbank" and "Langhantel" classify accurately.
 */
export function classifyCategory(title, description, fallbackQuery = '') {
  const titleLower = title.toLowerCase();
  const fullHaystack = `${title} ${description} ${fallbackQuery}`.toLowerCase();
  const priorityOrder = ['barbells', 'machines', 'dumbbells', 'accessories'];

  // First pass: check title for high precision
  for (const catId of priorityOrder) {
    const cat = CATEGORIES.find((c) => c.id === catId);
    if (!cat?.keywords) continue;
    if (cat.keywords.some((kw) => titleLower.includes(kw))) {
      return catId;
    }
  }

  // Second pass: check full description + query
  for (const catId of priorityOrder) {
    const cat = CATEGORIES.find((c) => c.id === catId);
    if (!cat?.keywords) continue;
    if (cat.keywords.some((kw) => fullHaystack.includes(kw))) {
      return catId;
    }
  }

  return 'accessories';
}

/**
 * Ensure the listing is strictly a FREE OFFER ("Zu verschenken" Angebot)
 * and relevant to gym / fitness equipment.
 */
function isStrictlyFreeOffer(title, description, priceText, requireGymRelevance = true) {
  const fullText = `${title} ${description}`;

  // Reject wanted ("Suche") and swap ("Tausche") ads
  for (const pattern of WANTED_PATTERNS) {
    if (pattern.test(title) || pattern.test(description.slice(0, 120))) {
      return false;
    }
  }

  // Reject any listing showing a euro price or VB
  if (priceText && NON_FREE_PRICE_PATTERN.test(priceText)) {
    return false;
  }

  if (requireGymRelevance) {
    const lower = fullText.toLowerCase();
    const matchesGym = GYM_RELEVANCE_TERMS.some((term) => lower.includes(term));
    if (!matchesGym) {
      return false;
    }
  }

  return true;
}

/**
 * Build a Kleinanzeigen search URL strictly locked to:
 * - Category c192 ("Zu verschenken")
 * - anzeige:angebote (Offers ONLY, never "Gesuche"/Wanted)
 */
function buildSearchUrl(query, page = 1) {
  const slug = encodeURIComponent(
    String(query || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
  );
  const pageSegment = page > 1 ? `seite:${page}/` : '';
  return `${BASE_URL}/s-zu-verschenken/anzeige:angebote/${pageSegment}${slug}/k0c192`;
}

/**
 * Parse a single Kleinanzeigen search results HTML page into normalized listing objects.
 */
export function parseSearchHtml(html, sourceQuery = '', requireGymRelevance = true) {
  const $ = cheerio.load(html);
  const items = [];

  $('article[data-adid]').each((_, el) => {
    const $article = $(el);
    const id = $article.attr('data-adid')?.trim();
    const href = $article.attr('data-href')?.trim();
    if (!id || !href) return;

    // Extract JSON-LD metadata if available (cleanest title, description, high-res image)
    let ld = null;
    const ldScript = $article.find('script[type="application/ld+json"]').first().text();
    if (ldScript) {
      try {
        ld = JSON.parse(ldScript);
      } catch {
        ld = null;
      }
    }

    const title = (
      ld?.title ||
      $article.find('h2 a, h3 a').first().text() ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();

    const description = (
      ld?.description ||
      $article.find('p').first().text() ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();

    if (!title) return;

    // Location (PLZ + Town)
    const locationSvg = $article.find('svg[data-title="locationOutline"]').first();
    const locationRaw = locationSvg.parent().find('span').first().text().trim();
    const locMatch = locationRaw.match(/^(\d{5})\s+(.+)$/);
    const plz = locMatch ? locMatch[1] : '';
    const town = locMatch ? locMatch[2].trim() : locationRaw || 'Unbekannt';

    // Date posted
    const calendarSvg = $article.find('svg[data-title="calendarOutline"]').first();
    const dateText = calendarSvg.parent().find('span').first().text().trim() || 'Aktuell';
    const timestamp = parseGermanDate(dateText);

    // Image & alt text (alt text often contains Bundesland, e.g. "Bayern - Bruckmühl")
    const $img = $article.find('img').first();
    const imgAlt = $img.attr('alt') || '';
    const imageUrl =
      ld?.contentUrl ||
      $img.attr('srcset')?.split(',')[0]?.trim().split(' ')[0] ||
      $img.attr('src') ||
      null;

    // Image count badge if present
    const imageCountText = $article.find('[data-image-container] div').last().text().trim();
    const imageCount = /^\d+$/.test(imageCountText) ? Number(imageCountText) : imageUrl ? 1 : 0;

    // Check any price text (on c192 it is blank or "Zu verschenken")
    const priceText = $article
      .find('[class*="price"], .aditem-main--middle--price-shipping--price')
      .text()
      .trim();

    if (!isStrictlyFreeOffer(title, description, priceText, requireGymRelevance)) {
      return;
    }

    const region = resolveRegion(plz, imgAlt);
    const category = classifyCategory(title, description, sourceQuery);
    const url = href.startsWith('http') ? href : `${BASE_URL}${href}`;

    items.push({
      id,
      title,
      description,
      url,
      imageUrl,
      imageCount,
      plz,
      town,
      region,
      dateText,
      timestamp,
      category,
      priceLabel: 'Zu verschenken',
      isFreeVerified: true,
      sourceQuery,
    });
  });

  return items;
}

/**
 * Fetch and parse a single Kleinanzeigen query with caching.
 */
async function fetchQuery(query, { bypassCache = false, requireGymRelevance = true } = {}) {
  const key = `${query.toLowerCase().trim()}::${requireGymRelevance}`;
  const cached = cache.get(key);
  if (!bypassCache && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { items: cached.items, fetchedAt: cached.fetchedAt, fromCache: true };
  }

  const url = buildSearchUrl(query, 1);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Kleinanzeigen HTTP ${res.status} for "${query}"`);
    }
    const html = await res.text();
    const items = parseSearchHtml(html, query, requireGymRelevance);
    const fetchedAt = Date.now();
    cache.set(key, { items, fetchedAt });
    return { items, fetchedAt, fromCache: false };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Scrape free gym & fitness listings for a category or custom search term.
 */
export async function scrapeListings({
  category = 'all',
  query = '',
  bypassCache = false,
} = {}) {
  const trimmedQuery = String(query || '').trim();
  const catObj = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];

  const queriesToRun = trimmedQuery
    ? [trimmedQuery]
    : catObj.queries;

  const requireGymRelevance = !trimmedQuery;

  const settled = await Promise.allSettled(
    queriesToRun.map((q) => fetchQuery(q, { bypassCache, requireGymRelevance }))
  );

  const deduped = new Map();
  let latestFetchedAt = 0;
  let anyLiveFetch = false;
  const errors = [];

  for (const result of settled) {
    if (result.status === 'fulfilled') {
      const { items, fetchedAt, fromCache } = result.value;
      if (fetchedAt > latestFetchedAt) latestFetchedAt = fetchedAt;
      if (!fromCache) anyLiveFetch = true;
      for (const item of items) {
        if (!deduped.has(item.id)) {
          deduped.set(item.id, item);
        }
      }
    } else {
      errors.push(result.reason?.message || 'Fetch failed');
    }
  }

  let allItems = Array.from(deduped.values());

  // If a specific category was chosen (and not a custom free-text search), filter cleanly
  if (category !== 'all' && !trimmedQuery) {
    const strictCategoryItems = allItems.filter((item) => item.category === category);
    if (strictCategoryItems.length > 0) {
      allItems = strictCategoryItems;
    }
  }

  return {
    items: allItems,
    fetchedAt: latestFetchedAt || Date.now(),
    cached: !anyLiveFetch,
    errors,
  };
}
