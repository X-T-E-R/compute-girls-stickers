import type { ResolvedCatalog } from './catalog';
import type { FilterState, NavScope, StageBg, TextFilter } from './types';

const STORAGE_BASKET_KEY = 'aigirl_sticker_basket_v1';
const STORAGE_FMT_KEY = 'aigirl_sticker_fmt_v1';
const STORAGE_FAVS_KEY = 'aigirl_sticker_favs_v2';
const STORAGE_COLS_KEY = 'aigirl_sticker_cols_v3';
const STORAGE_COLLAPSED_KEY = 'aigirl_sticker_sidebar_collapsed_v2';

export const MIN_GRID_COLS = 3;
export const MAX_GRID_COLS = 8;
export const DEFAULT_GRID_COLS = 6;
export const GRID_COL_PRESETS = [4, 6, 8] as const;

export function clampGridCols(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GRID_COLS;
  return Math.max(MIN_GRID_COLS, Math.min(MAX_GRID_COLS, Math.round(value)));
}

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore private-mode / quota storage failures
  }
}

export function loadSavedFormat(defaultFmt: string, validFormatIds: Set<string>): string {
  const saved = safeStorageGet(STORAGE_FMT_KEY);
  if (saved && validFormatIds.has(saved)) return saved;
  return defaultFmt;
}

export function saveFormatPreference(fmt: string): void {
  safeStorageSet(STORAGE_FMT_KEY, fmt);
}

export function loadSavedGridCols(): number {
  const saved = safeStorageGet(STORAGE_COLS_KEY);
  if (saved === null) return DEFAULT_GRID_COLS;
  const parsed = Number.parseInt(saved, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_GRID_COLS;
  return clampGridCols(parsed);
}

export function saveGridCols(cols: number): void {
  safeStorageSet(STORAGE_COLS_KEY, String(clampGridCols(cols)));
}

export function loadSidebarCollapsed(): boolean {
  return safeStorageGet(STORAGE_COLLAPSED_KEY) === '1';
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  safeStorageSet(STORAGE_COLLAPSED_KEY, collapsed ? '1' : '0');
}

export function loadSavedFavorites(validStickerIds: Set<string>): string[] {
  const raw = safeStorageGet(STORAGE_FAVS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const pruned = Array.from(
      new Set(parsed.filter((x): x is string => typeof x === 'string' && validStickerIds.has(x))),
    );
    if (pruned.length !== parsed.length) {
      saveFavorites(pruned);
    }
    return pruned;
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  safeStorageSet(STORAGE_FAVS_KEY, JSON.stringify(ids));
}

export function loadSavedBasket(validStickerIds: Set<string>): string[] {
  const hash = window.location.hash;
  if (hash.startsWith('#bag=')) {
    try {
      const rawIds = decodeURIComponent(hash.slice(5))
        .split(',')
        .map((s) => s.trim())
        .filter((id) => validStickerIds.has(id));
      if (rawIds.length > 0) {
        const uniq = Array.from(new Set(rawIds));
        saveBasket(uniq);
        return uniq;
      }
    } catch {
      // Malformed percent-encoding from truncated share link; fall back to localStorage
    }
  }
  const raw = safeStorageGet(STORAGE_BASKET_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((x): x is string => typeof x === 'string' && validStickerIds.has(x))),
    );
  } catch {
    return [];
  }
}

export function saveBasket(ids: string[]): void {
  safeStorageSet(STORAGE_BASKET_KEY, JSON.stringify(ids));
}

export function readFiltersFromUrl(catalog: ResolvedCatalog): FilterState {
  const params = new URLSearchParams(window.location.search);
  const validFormatIds = new Set(catalog.availableFormats.map((f) => f.id));
  const defaultFmt = catalog.availableFormats[0]?.id ?? 'wechat_gif';
  const defaultPackId = catalog.data.packs[0]?.id ?? '';

  const q = params.get('q') ?? '';
  const rawChars = params.get('chars') ?? '';
  const rawLegacyChar = params.get('char') ?? '';
  const parsedChars: string[] = [];
  const seenChars = new Set<string>();
  const candidates = rawChars
    ? rawChars.split(',').map((s) => s.trim())
    : rawLegacyChar
      ? [rawLegacyChar.trim()]
      : [];
  for (const cid of candidates) {
    if (cid && catalog.charMap.has(cid) && !seenChars.has(cid)) {
      seenChars.add(cid);
      parsedChars.push(cid);
    }
  }

  const rawKind = params.get('kind') ?? '';
  const kind = catalog.kindMap.has(rawKind) ? rawKind : '';

  const rawText = params.get('text') ?? 'all';
  const text: TextFilter = rawText === 'text' || rawText === 'notext' ? rawText : 'all';

  const rawTag = params.get('tag') ?? '';
  const validTags = new Set(catalog.allTags.map((t) => t.tag));
  const tag = validTags.has(rawTag) ? rawTag : '';

  const rawPack = params.get('pack') ?? '';
  const validPack = catalog.packMap.has(rawPack) ? rawPack : '';

  const rawScope = params.get('scope') ?? '';
  const legacyView = params.get('view') ?? '';
  const hasFacetQuery = Boolean(
    q.trim() || parsedChars.length > 0 || kind || text !== 'all' || tag,
  );

  let scope: NavScope = 'pack';
  let pack = validPack;

  if (rawScope === 'all' || rawScope === 'fav' || rawScope === 'random') {
    scope = rawScope;
    pack = '';
  } else if (legacyView === 'all') {
    scope = 'all';
    pack = '';
  } else if (validPack) {
    scope = 'pack';
    pack = validPack;
  } else if (hasFacetQuery) {
    scope = 'all';
    pack = '';
  } else {
    scope = defaultPackId ? 'pack' : 'all';
    pack = defaultPackId;
  }

  const rawBg = params.get('bg') ?? 'light';
  const bg: StageBg = rawBg === 'dark' || rawBg === 'checker' ? rawBg : 'light';

  const rawFmt = params.get('fmt') ?? '';
  const fmt = validFormatIds.has(rawFmt) ? rawFmt : loadSavedFormat(defaultFmt, validFormatIds);

  return {
    scope,
    pack,
    q,
    chars: parsedChars,
    kind,
    text,
    tag,
    bg,
    fmt,
  };
}

export function writeFiltersToUrl(
  filters: FilterState,
  defaultPackId: string,
  defaultFmt: string,
): void {
  const url = new URL(window.location.href);
  const params = new URLSearchParams();

  const hasFacet = Boolean(
    filters.q.trim() ||
      filters.chars.length > 0 ||
      filters.kind ||
      filters.text !== 'all' ||
      filters.tag,
  );

  if (filters.scope === 'pack') {
    if (filters.pack && (filters.pack !== defaultPackId || hasFacet)) {
      params.set('pack', filters.pack);
    }
  } else {
    params.set('scope', filters.scope);
  }

  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.chars.length > 0) params.set('chars', filters.chars.join(','));
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.text !== 'all') params.set('text', filters.text);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.bg !== 'light') params.set('bg', filters.bg);
  if (filters.fmt && filters.fmt !== defaultFmt) params.set('fmt', filters.fmt);

  const query = params.toString();
  const next = `${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(null, '', next);
  }
}

export function buildBasketShareUrl(ids: string[]): string {
  const url = new URL(window.location.href);
  url.hash = ids.length > 0 ? `bag=${encodeURIComponent(ids.join(','))}` : '';
  return url.href;
}
