import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrapeListings, CATEGORIES } from './src/scraper.js';
import { BUNDESLAENDER } from './src/plzRegions.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || (process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1');

app.disable('x-powered-by');
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/**
 * Sort listings server-side as well as supporting instant client-side DOM reordering.
 */
function sortListings(items, sort = 'newest') {
  const sorted = [...items];
  switch (sort) {
    case 'plz_asc':
      sorted.sort((a, b) => (a.plz || '99999').localeCompare(b.plz || '99999'));
      break;
    case 'plz_desc':
      sorted.sort((a, b) => (b.plz || '00000').localeCompare(a.plz || '00000'));
      break;
    case 'town_asc':
      sorted.sort((a, b) => a.town.localeCompare(b.town, 'de'));
      break;
    case 'region_asc':
      sorted.sort(
        (a, b) =>
          a.region.localeCompare(b.region, 'de') ||
          (a.plz || '99999').localeCompare(b.plz || '99999')
      );
      break;
    case 'category_asc':
      sorted.sort(
        (a, b) =>
          a.category.localeCompare(b.category, 'de') || b.timestamp - a.timestamp
      );
      break;
    case 'newest':
    default:
      sorted.sort((a, b) => b.timestamp - a.timestamp);
      break;
  }
  return sorted;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    categories: CATEGORIES.map(({ id, label, shortLabel }) => ({
      id,
      label,
      shortLabel,
    })),
    regions: BUNDESLAENDER,
  });
});

app.get('/api/listings', async (req, res) => {
  try {
    const category = String(req.query.category || 'all');
    const query = String(req.query.q || '').trim();
    const region = String(req.query.region || '').trim();
    const location = String(req.query.location || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'newest');
    const bypassCache = req.query.refresh === '1' || req.query.refresh === 'true';

    const { items, fetchedAt, cached, errors } = await scrapeListings({
      category,
      query,
      bypassCache,
    });

    // Compute counts per category & region before applying narrow filters
    const categoryCounts = { all: items.length };
    const regionCounts = {};
    for (const item of items) {
      categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
      regionCounts[item.region] = (regionCounts[item.region] || 0) + 1;
    }

    let filtered = items;

    if (region && region !== 'all') {
      filtered = filtered.filter((item) => item.region === region);
    }

    if (location) {
      filtered = filtered.filter(
        (item) =>
          item.plz.startsWith(location) ||
          item.town.toLowerCase().includes(location) ||
          item.region.toLowerCase().includes(location)
      );
    }

    const sorted = sortListings(filtered, sort);

    res.json({
      items: sorted,
      meta: {
        total: sorted.length,
        unfilteredTotal: items.length,
        fetchedAt: new Date(fetchedAt).toISOString(),
        cached,
        categoryCounts,
        regionCounts,
        warnings: errors.length ? errors : undefined,
      },
    });
  } catch (err) {
    console.error('Scrape error:', err);
    res.status(502).json({
      error: 'Konnte Kleinanzeigen aktuell nicht abrufen. Bitte versuche es gleich erneut.',
      details: err.message,
    });
  }
});

// Fallback to SPA index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`All4Free server running at http://localhost:${PORT}`);
});
