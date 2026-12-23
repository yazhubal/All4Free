const CATEGORY_LABELS = {
  all: 'Alle Fitnessgeräte',
  dumbbells: 'Hanteln & Gewichte',
  barbells: 'Langhanteln & Bänke',
  machines: 'Geräte & Cardio',
  accessories: 'Matten, Yoga & Zubehör',
};

const SORT_LABELS = {
  newest: 'Neueste zuerst',
  plz_asc: 'PLZ aufsteigend',
  plz_desc: 'PLZ absteigend',
  town_asc: 'Stadt A bis Z',
  region_asc: 'Bundesland A bis Z',
  category_asc: 'Kategorie A bis Z',
};

const state = {
  allItems: [],
  itemsById: new Map(),
  category: 'all',
  query: '',
  region: 'all',
  location: '',
  sort: 'newest',
  loading: false,
  fetchedAt: null,
};

// DOM Elements
const els = {
  grid: document.getElementById('listings-grid'),
  emptyState: document.getElementById('empty-state'),
  errorBanner: document.getElementById('error-banner'),
  visibleCount: document.getElementById('visible-count'),
  lastUpdated: document.getElementById('last-updated'),
  statusLive: document.getElementById('results-status'),
  categoryTabs: document.getElementById('category-tabs'),
  searchInput: document.getElementById('search-input'),
  regionSelect: document.getElementById('region-select'),
  locationInput: document.getElementById('location-input'),
  sortSelect: document.getElementById('sort-select'),
  refreshBtn: document.getElementById('refresh-btn'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),
  emptyResetBtn: document.getElementById('empty-reset-btn'),
  filterForm: document.getElementById('filter-form'),
  dialog: document.getElementById('listing-dialog'),
  dialogCloseBtn: document.getElementById('dialog-close-btn'),
  dialogImage: document.getElementById('dialog-image'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogCategory: document.getElementById('dialog-category'),
  dialogPlz: document.getElementById('dialog-plz'),
  dialogTown: document.getElementById('dialog-town'),
  dialogRegion: document.getElementById('dialog-region'),
  dialogDate: document.getElementById('dialog-date'),
  dialogDescription: document.getElementById('dialog-description'),
  dialogExternalLink: document.getElementById('dialog-external-link'),
};

// Mandatory Safari fallback for <dialog closedby="any">
if (els.dialog && !('closedBy' in HTMLDialogElement.prototype)) {
  els.dialog.addEventListener('click', (event) => {
    if (event.target !== els.dialog) return;
    const rect = els.dialog.getBoundingClientRect();
    const isDialogContent =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (isDialogContent) return;
    els.dialog.close();
  });
}

els.dialogCloseBtn?.addEventListener('click', () => {
  els.dialog.close();
});

/**
 * Reorder existing DOM nodes in-place using moveBefore() with append() fallback.
 */
function reorderNodes(container, orderedNodes) {
  const move = Object.hasOwn(Element.prototype, 'moveBefore')
    ? (node) => container.moveBefore(node, null)
    : (node) => container.append(node);

  for (const node of orderedNodes) {
    move(node);
  }
}

function reorderWithTransition(container, orderedNodes) {
  const update = () => reorderNodes(container, orderedNodes);
  // Skip view transition for very large lists (> 150 items) for smooth INP
  if (orderedNodes.length > 150) {
    update();
    return;
  }
  if (typeof container.startViewTransition === 'function') {
    container.startViewTransition(update);
  } else if (typeof document.startViewTransition === 'function') {
    document.startViewTransition(update);
  } else {
    update();
  }
}

function compareItems(a, b, sort) {
  switch (sort) {
    case 'plz_asc':
      return (a.plz || '99999').localeCompare(b.plz || '99999');
    case 'plz_desc':
      return (b.plz || '00000').localeCompare(a.plz || '00000');
    case 'town_asc':
      return a.town.localeCompare(b.town, 'de');
    case 'region_asc':
      return (
        a.region.localeCompare(b.region, 'de') ||
        (a.plz || '99999').localeCompare(b.plz || '99999')
      );
    case 'category_asc':
      return (
        (CATEGORY_LABELS[a.category] || a.category).localeCompare(
          CATEGORY_LABELS[b.category] || b.category,
          'de'
        ) || b.timestamp - a.timestamp
      );
    case 'newest':
    default:
      return b.timestamp - a.timestamp;
  }
}

function showSkeletons(count = 6) {
  els.emptyState.hidden = true;
  els.grid.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const skel = document.createElement('div');
    skel.className = 'skeleton-card';
    skel.setAttribute('aria-hidden', 'true');
    skel.innerHTML = `
      <div class="skeleton-media"></div>
      <div class="skeleton-body">
        <div class="skeleton-line short"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line medium"></div>
      </div>
    `;
    frag.append(skel);
  }
  els.grid.append(frag);
}

function createCardElement(item) {
  const article = document.createElement('article');
  article.className = 'listing-card';
  article.dataset.id = item.id;

  // Media region: direct child <img> only if image exists
  if (item.imageUrl) {
    const img = document.createElement('img');
    img.src = item.imageUrl;
    img.alt = item.title;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.remove());
    article.append(img);
  }

  // Header region
  const header = document.createElement('header');
  const badges = document.createElement('div');
  badges.className = 'card-badges';

  const freeBadge = document.createElement('span');
  freeBadge.className = 'badge badge-free';
  freeBadge.textContent = 'Zu verschenken';

  const catBadge = document.createElement('span');
  catBadge.className = 'badge badge-category';
  catBadge.textContent = CATEGORY_LABELS[item.category] || item.category;

  badges.append(freeBadge, catBadge);

  const heading = document.createElement('h3');
  const cardLink = document.createElement('a');
  cardLink.className = 'card-link';
  cardLink.href = item.url;
  cardLink.textContent = item.title;
  cardLink.addEventListener('click', (event) => {
    // Allow cmd/ctrl/middle-click to open external URL directly; normal click opens quick preview
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openListingDialog(item);
  });

  heading.append(cardLink);
  header.append(badges, heading);

  // Content region
  const content = document.createElement('div');
  content.className = 'card-content';

  if (item.description) {
    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = item.description;
    content.append(desc);
  }

  const meta = document.createElement('div');
  meta.className = 'card-meta';

  const locRow = document.createElement('div');
  locRow.className = 'meta-row';
  locRow.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
      <circle cx="12" cy="10" r="3"></circle>
    </svg>
  `;
  if (item.plz) {
    const plzSpan = document.createElement('span');
    plzSpan.className = 'meta-plz';
    plzSpan.textContent = item.plz;
    locRow.append(plzSpan);
  }
  const townSpan = document.createElement('span');
  townSpan.className = 'meta-town';
  townSpan.textContent = item.town;
  locRow.append(townSpan);

  const regionRow = document.createElement('div');
  regionRow.className = 'meta-row';
  regionRow.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon>
      <line x1="9" y1="3" x2="9" y2="18"></line>
      <line x1="15" y1="6" x2="15" y2="21"></line>
    </svg>
  `;
  const regionSpan = document.createElement('span');
  regionSpan.className = 'meta-region';
  regionSpan.textContent = item.region;
  regionRow.append(regionSpan);

  meta.append(locRow, regionRow);
  content.append(meta);

  // Footer region with independent external link
  const footer = document.createElement('footer');
  const dateSpan = document.createElement('span');
  dateSpan.className = 'card-date';
  dateSpan.textContent = item.dateText || 'Aktuell';

  const extLink = document.createElement('a');
  extLink.className = 'card-ext-link';
  extLink.href = item.url;
  extLink.target = '_blank';
  extLink.rel = 'noopener noreferrer';
  extLink.innerHTML = `
    <span>Anzeige</span>
    <span class="visually-hidden"> ${item.title} auf Kleinanzeigen öffnen</span>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
      <polyline points="15 3 21 3 21 9"></polyline>
      <line x1="10" y1="14" x2="21" y2="3"></line>
    </svg>
  `;

  footer.append(dateSpan, extLink);

  article.append(header, content, footer);
  return article;
}

function openListingDialog(item) {
  els.dialogTitle.textContent = item.title;
  els.dialogCategory.textContent = CATEGORY_LABELS[item.category] || item.category;
  els.dialogPlz.textContent = item.plz || '–';
  els.dialogTown.textContent = item.town || '–';
  els.dialogRegion.textContent = item.region || 'Deutschland';
  els.dialogDate.textContent = item.dateText || 'Aktuell';
  els.dialogDescription.textContent =
    item.description || 'Keine weitere Beschreibung in der Vorschau vorhanden.';
  els.dialogExternalLink.href = item.url;

  if (item.imageUrl) {
    els.dialogImage.src = item.imageUrl;
    els.dialogImage.alt = item.title;
    els.dialogImage.hidden = false;
  } else {
    els.dialogImage.hidden = true;
    els.dialogImage.removeAttribute('src');
  }

  els.dialog.showModal();
}

function getFilteredAndSortedItems() {
  const loc = state.location.trim().toLowerCase();
  const filtered = state.allItems.filter((item) => {
    if (state.category !== 'all' && !state.query && item.category !== state.category) {
      return false;
    }
    if (state.region !== 'all' && item.region !== state.region) {
      return false;
    }
    if (loc) {
      const matchesLoc =
        (item.plz && item.plz.startsWith(loc)) ||
        item.town.toLowerCase().includes(loc) ||
        item.region.toLowerCase().includes(loc);
      if (!matchesLoc) return false;
    }
    return true;
  });

  filtered.sort((a, b) => compareItems(a, b, state.sort));
  return filtered;
}

function updateResetVisibility() {
  const hasFilters =
    state.category !== 'all' ||
    state.region !== 'all' ||
    state.location.trim() !== '' ||
    state.query.trim() !== '' ||
    state.sort !== 'newest';
  els.resetFiltersBtn.hidden = !hasFilters;
}

function updateCategoryCounts() {
  const counts = {
    all: state.allItems.length,
    dumbbells: 0,
    barbells: 0,
    machines: 0,
    accessories: 0,
  };
  for (const item of state.allItems) {
    if (Object.hasOwn(counts, item.category)) {
      counts[item.category] += 1;
    }
  }
  for (const [catId, count] of Object.entries(counts)) {
    const badge = document.querySelector(`[data-count-for="${catId}"]`);
    if (badge) badge.textContent = String(count);
  }
}

function renderListings({ animateReorder = false, announce = false } = {}) {
  const visibleItems = getFilteredAndSortedItems();
  updateResetVisibility();

  els.visibleCount.textContent =
    visibleItems.length === 1
      ? '1 kostenloses Angebot gefunden'
      : `${visibleItems.length} kostenlose Angebote gefunden`;

  if (visibleItems.length === 0) {
    els.grid.innerHTML = '';
    els.emptyState.hidden = false;
    if (announce) {
      els.statusLive.textContent = 'Keine kostenlosen Angebote für diese Filter gefunden.';
    }
    return;
  }

  els.emptyState.hidden = true;

  // Reuse existing DOM cards by data-id so sort reorders nodes in-place!
  const existingMap = new Map();
  for (const child of els.grid.children) {
    if (child.dataset?.id) {
      existingMap.set(child.dataset.id, child);
    }
  }

  const targetIds = new Set(visibleItems.map((i) => i.id));
  for (const [id, node] of existingMap.entries()) {
    if (!targetIds.has(id)) {
      node.remove();
      existingMap.delete(id);
    }
  }

  const orderedNodes = visibleItems.map((item) => {
    const existing = existingMap.get(item.id);
    if (existing) return existing;
    const created = createCardElement(item);
    els.grid.append(created);
    return created;
  });

  if (animateReorder) {
    reorderWithTransition(els.grid, orderedNodes);
  } else {
    reorderNodes(els.grid, orderedNodes);
  }

  if (announce) {
    const sortLabel = SORT_LABELS[state.sort] || state.sort;
    els.statusLive.textContent = `Sortiert nach ${sortLabel}, ${visibleItems.length} kostenlose Angebote`;
  }
}

function formatUpdatedTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `Stand: ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  } catch {
    return '';
  }
}

async function fetchMeta() {
  try {
    const res = await fetch('/api/meta');
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.regions)) {
      const frag = document.createDocumentFragment();
      for (const region of data.regions) {
        const opt = document.createElement('option');
        opt.value = region;
        opt.textContent = region;
        frag.append(opt);
      }
      els.regionSelect.append(frag);
    }
  } catch {
    // Non-critical; select stays functional with "Alle Bundesländer"
  }
}

async function loadListings({ refresh = false } = {}) {
  state.loading = true;
  els.errorBanner.hidden = true;
  els.refreshBtn.classList.add('is-loading');
  els.refreshBtn.disabled = true;

  if (state.allItems.length === 0 || refresh) {
    showSkeletons(6);
  }

  const params = new URLSearchParams();
  // When searching a custom keyword, fetch live from Kleinanzeigen for that keyword;
  // otherwise fetch 'all' so switching categories & regions is instantaneous!
  if (state.query.trim()) {
    params.set('q', state.query.trim());
  } else {
    params.set('category', 'all');
  }
  if (refresh) {
    params.set('refresh', '1');
  }

  try {
    const res = await fetch(`/api/listings?${params.toString()}`);
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'Fehler beim Laden der Angebote.');
    }

    state.allItems = Array.isArray(payload.items) ? payload.items : [];
    state.itemsById = new Map(state.allItems.map((item) => [item.id, item]));
    state.fetchedAt = payload.meta?.fetchedAt || new Date().toISOString();

    els.lastUpdated.textContent = formatUpdatedTime(state.fetchedAt);
    updateCategoryCounts();
    els.grid.innerHTML = '';
    renderListings({ animateReorder: false, announce: true });
  } catch (err) {
    els.grid.innerHTML = '';
    els.errorBanner.textContent =
      err.message || 'Kleinanzeigen konnte gerade nicht geladen werden.';
    els.errorBanner.hidden = false;
    els.visibleCount.textContent = 'Fehler beim Laden';
  } finally {
    state.loading = false;
    els.refreshBtn.classList.remove('is-loading');
    els.refreshBtn.disabled = false;
  }
}

// Event Listeners
els.categoryTabs.addEventListener('click', (event) => {
  const btn = event.target.closest('.cat-tab');
  if (!btn) return;
  const nextCat = btn.dataset.category;
  if (!nextCat || nextCat === state.category) return;

  state.category = nextCat;
  for (const tab of els.categoryTabs.querySelectorAll('.cat-tab')) {
    tab.setAttribute('aria-selected', String(tab.dataset.category === nextCat));
  }
  renderListings({ animateReorder: true, announce: true });
});

els.regionSelect.addEventListener('change', () => {
  state.region = els.regionSelect.value;
  renderListings({ animateReorder: true, announce: true });
});

els.sortSelect.addEventListener('change', () => {
  state.sort = els.sortSelect.value;
  renderListings({ animateReorder: true, announce: true });
});

let locationDebounce = null;
els.locationInput.addEventListener('input', () => {
  clearTimeout(locationDebounce);
  locationDebounce = setTimeout(() => {
    state.location = els.locationInput.value;
    renderListings({ animateReorder: false, announce: true });
  }, 140);
});

let searchDebounce = null;
els.searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    const nextQ = els.searchInput.value.trim();
    if (nextQ !== state.query) {
      state.query = nextQ;
      loadListings({ refresh: false });
    }
  }, 450);
});

els.filterForm.addEventListener('submit', (event) => {
  event.preventDefault();
  clearTimeout(searchDebounce);
  state.query = els.searchInput.value.trim();
  loadListings({ refresh: false });
});

els.refreshBtn.addEventListener('click', () => {
  loadListings({ refresh: true });
});

function resetAllFilters() {
  const hadQuery = state.query.trim() !== '';
  state.category = 'all';
  state.region = 'all';
  state.location = '';
  state.query = '';
  state.sort = 'newest';

  els.searchInput.value = '';
  els.regionSelect.value = 'all';
  els.locationInput.value = '';
  els.sortSelect.value = 'newest';
  for (const tab of els.categoryTabs.querySelectorAll('.cat-tab')) {
    tab.setAttribute('aria-selected', String(tab.dataset.category === 'all'));
  }

  if (hadQuery) {
    loadListings({ refresh: false });
  } else {
    renderListings({ animateReorder: true, announce: true });
  }
}

els.resetFiltersBtn.addEventListener('click', resetAllFilters);
els.emptyResetBtn.addEventListener('click', resetAllFilters);

// Init
await fetchMeta();
await loadListings({ refresh: false });
