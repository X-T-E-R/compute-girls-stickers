import type {
  AssetRef,
  CatalogData,
  CharacterMeta,
  FilterState,
  FormatMeta,
  KindMeta,
  PackMeta,
  StickerItem,
} from './types';

export interface TagCount {
  tag: string;
  count: number;
}

export interface PackGroupMeta {
  key: string;
  label: string;
  accent?: string;
}

export interface GroupedPackSection {
  key: string;
  label: string;
  accent?: string;
  items: Array<{ pack: PackMeta; count: number }>;
}

export interface ResolvedCatalog {
  data: CatalogData;
  catalogUrl: URL;
  mediaRoot: URL;
  assetUrl: (relPath: string) => string;
  charMap: Map<string, CharacterMeta>;
  packMap: Map<string, PackMeta>;
  packGroupMap: Map<string, PackGroupMeta>;
  kindMap: Map<string, KindMeta>;
  formatMap: Map<string, FormatMeta>;
  availableFormats: FormatMeta[];
  stickerMap: Map<string, StickerItem>;
  allTags: TagCount[];
}

const PROTOCOL_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/;

export function assertSafeRelativePath(relPath: string): string {
  if (
    !relPath ||
    relPath.startsWith('/') ||
    relPath.includes('\\') ||
    relPath.split('/').includes('..') ||
    PROTOCOL_RE.test(relPath)
  ) {
    throw new Error(`Unsafe asset path rejected: "${relPath}"`);
  }
  return relPath;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === 'string');
}

function parseAssetRef(raw: unknown, label: string): AssetRef {
  if (!isObject(raw) || typeof raw.path !== 'string' || typeof raw.bytes !== 'number') {
    throw new Error(`Invalid asset ref at ${label}`);
  }
  return { path: raw.path, bytes: raw.bytes };
}

function parseOptionalAssetRef(raw: unknown, label: string): AssetRef | undefined {
  if (raw === undefined || raw === null) return undefined;
  return parseAssetRef(raw, label);
}

function parseCatalogBoundary(raw: unknown): CatalogData {
  if (!isObject(raw)) {
    throw new Error('Catalog JSON root must be an object');
  }
  if (raw.schemaVersion !== 1) {
    throw new Error(`Unsupported catalog schemaVersion: ${String(raw.schemaVersion)}`);
  }
  if (typeof raw.mediaBaseUrl !== 'string' || !raw.mediaBaseUrl.trim()) {
    throw new Error('Missing catalog.mediaBaseUrl');
  }
  if (!isObject(raw.site) || typeof raw.site.name !== 'string') {
    throw new Error('Missing catalog.site metadata');
  }
  const rawLicense = isObject(raw.site.license) ? raw.site.license : {};
  const site: CatalogData['site'] = {
    name: raw.site.name,
    subtitle: typeof raw.site.subtitle === 'string' ? raw.site.subtitle : '',
    repoUrl: typeof raw.site.repoUrl === 'string' ? raw.site.repoUrl : '',
    accent: typeof raw.site.accent === 'string' ? raw.site.accent : '#C9522E',
    notice: typeof raw.site.notice === 'string' ? raw.site.notice : '',
    license: {
      code: typeof rawLicense.code === 'string' ? rawLicense.code : 'AGPL-3.0',
      art: typeof rawLicense.art === 'string' ? rawLicense.art : 'CC BY-NC-ND 4.0',
      artUrl: typeof rawLicense.artUrl === 'string' ? rawLicense.artUrl : '',
    },
    credits: typeof raw.site.credits === 'string' ? raw.site.credits : '',
  };

  if (
    !Array.isArray(raw.kinds) ||
    !Array.isArray(raw.formats) ||
    !Array.isArray(raw.characters) ||
    !Array.isArray(raw.packs) ||
    !Array.isArray(raw.stickers)
  ) {
    throw new Error('Catalog is missing required arrays (kinds/formats/characters/packs/stickers)');
  }

  const kinds: KindMeta[] = raw.kinds.map((item, idx) => {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.label !== 'string') {
      throw new Error(`Invalid kinds[${idx}]`);
    }
    return { id: item.id, label: item.label };
  });

  const formats: FormatMeta[] = raw.formats.map((item, idx) => {
    if (
      !isObject(item) ||
      typeof item.id !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.ext !== 'string'
    ) {
      throw new Error(`Invalid formats[${idx}]`);
    }
    return {
      id: item.id,
      label: item.label,
      shortLabel: typeof item.shortLabel === 'string' ? item.shortLabel : item.label,
      ext: item.ext,
      mime: typeof item.mime === 'string' ? item.mime : 'application/octet-stream',
      desc: typeof item.desc === 'string' ? item.desc : '',
    };
  });

  const characters: CharacterMeta[] = raw.characters.map((item, idx) => {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
      throw new Error(`Invalid characters[${idx}]`);
    }
    return {
      id: item.id,
      name: item.name,
      aliases: isStringArray(item.aliases) ? item.aliases : [],
      py: typeof item.py === 'string' ? item.py : '',
      accent: typeof item.accent === 'string' ? item.accent : site.accent,
      avatar: typeof item.avatar === 'string' ? item.avatar : '',
      originCredit: typeof item.originCredit === 'string' ? item.originCredit : '',
    };
  });

  const packs: PackMeta[] = raw.packs.map((item, idx) => {
    if (
      !isObject(item) ||
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.kind !== 'string'
    ) {
      throw new Error(`Invalid packs[${idx}]`);
    }
    const packZip: Record<string, AssetRef> = {};
    if (isObject(item.pack_zip)) {
      for (const [fmtKey, zval] of Object.entries(item.pack_zip)) {
        packZip[fmtKey] = parseAssetRef(zval, `packs[${idx}].pack_zip.${fmtKey}`);
      }
    }
    return {
      id: item.id,
      title: item.title,
      intro: typeof item.intro === 'string' ? item.intro : '',
      kind: item.kind,
      characters: isStringArray(item.characters) ? item.characters : [],
      cover: typeof item.cover === 'string' ? item.cover : '',
      py: typeof item.py === 'string' ? item.py : '',
      pack_zip: packZip,
      credit: typeof item.credit === 'string' ? item.credit : '',
    };
  });

  const stickers: StickerItem[] = raw.stickers.map((item, idx) => {
    if (!isObject(item) || typeof item.id !== 'string' || typeof item.packId !== 'string') {
      throw new Error(`Invalid stickers[${idx}]`);
    }
    return {
      id: item.id,
      packId: item.packId,
      characters: isStringArray(item.characters) ? item.characters : [],
      caption: typeof item.caption === 'string' ? item.caption : '',
      meaning: typeof item.meaning === 'string' ? item.meaning : '',
      hasText: Boolean(item.hasText),
      tags: isStringArray(item.tags) ? item.tags : [],
      py: typeof item.py === 'string' ? item.py : '',
      poster_webp: parseAssetRef(item.poster_webp, `stickers[${idx}].poster_webp`),
      wechat_gif: parseAssetRef(item.wechat_gif, `stickers[${idx}].wechat_gif`),
      hd_gif: parseOptionalAssetRef(item.hd_gif, `stickers[${idx}].hd_gif`),
      tg_webm: parseOptionalAssetRef(item.tg_webm, `stickers[${idx}].tg_webm`),
      credit: typeof item.credit === 'string' ? item.credit : undefined,
    };
  });

  return {
    schemaVersion: 1,
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : undefined,
    mediaBaseUrl: raw.mediaBaseUrl,
    site,
    kinds,
    formats,
    characters,
    packs,
    stickers,
  };
}

export function getStickerAsset(sticker: StickerItem, formatId: string): AssetRef | undefined {
  if (formatId === 'wechat_gif') return sticker.wechat_gif;
  if (formatId === 'hd_gif') return sticker.hd_gif;
  if (formatId === 'tg_webm') return sticker.tg_webm;
  return undefined;
}

export function getStickerFormats(
  sticker: StickerItem,
  formats: FormatMeta[],
): Array<{ meta: FormatMeta; asset: AssetRef }> {
  const out: Array<{ meta: FormatMeta; asset: AssetRef }> = [];
  for (const meta of formats) {
    const asset = getStickerAsset(sticker, meta.id);
    if (asset && asset.path) {
      out.push({ meta, asset });
    }
  }
  return out;
}

export async function loadCatalog(): Promise<ResolvedCatalog> {
  const catalogUrl = new URL('./data/catalog.json', document.baseURI);
  const res = await fetch(catalogUrl.href, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to load catalog (${res.status} ${res.statusText})`);
  }
  const raw: unknown = await res.json();
  const data = parseCatalogBoundary(raw);
  const mediaRoot = new URL(data.mediaBaseUrl, catalogUrl);

  const assetUrl = (p: string): string => {
    const safe = assertSafeRelativePath(p);
    return new URL(safe, mediaRoot).href;
  };

  const charMap = new Map<string, CharacterMeta>();
  const charOrder = new Map<string, number>();
  for (let i = 0; i < data.characters.length; i++) {
    const c = data.characters[i]!;
    charMap.set(c.id, c);
    charOrder.set(c.id, i);
  }

  const kindMap = new Map<string, KindMeta>();
  const kindOrder = new Map<string, number>();
  for (let i = 0; i < data.kinds.length; i++) {
    const k = data.kinds[i]!;
    kindMap.set(k.id, k);
    kindOrder.set(k.id, i);
  }

  // Deterministic character-first sorting (100% data-driven, zero hardcoded IDs):
  // 1. Single-character packs grouped by catalog.characters order (preserving original pack order within each character)
  // 2. Multi-character packs grouped by catalog.kinds order, then ordered by primary/secondary character index
  const INF = Number.MAX_SAFE_INTEGER;
  const packGroupMap = new Map<string, PackGroupMeta>();
  const indexedPacks = data.packs.map((pack, origIdx) => {
    const soloCharId =
      pack.characters.length === 1 && charOrder.has(pack.characters[0]!)
        ? pack.characters[0]!
        : null;
    if (soloCharId) {
      const ch = charMap.get(soloCharId)!;
      packGroupMap.set(pack.id, {
        key: `char:${soloCharId}`,
        label: ch.name,
        accent: ch.accent,
      });
      return {
        pack,
        origIdx,
        tier: 0,
        primaryRank: charOrder.get(soloCharId) ?? INF,
        secondaryRank: 0,
      };
    }

    const kRank = kindOrder.get(pack.kind) ?? data.kinds.length;
    const kLabel = kindMap.get(pack.kind)?.label ?? pack.kind;
    packGroupMap.set(pack.id, {
      key: `kind:${pack.kind}`,
      label: kLabel,
    });
    const primaryRank =
      pack.characters.length > 0
        ? (charOrder.get(pack.characters[0]!) ?? INF)
        : INF;
    const secondaryRank =
      pack.characters.length > 1
        ? (charOrder.get(pack.characters[1]!) ?? INF)
        : INF;
    return {
      pack,
      origIdx,
      tier: 1 + kRank,
      primaryRank,
      secondaryRank,
    };
  });

  indexedPacks.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.primaryRank - b.primaryRank ||
      a.secondaryRank - b.secondaryRank ||
      a.origIdx - b.origIdx,
  );

  const sortedPacks = indexedPacks.map((entry) => entry.pack);
  const packOrder = new Map<string, number>();
  const packMap = new Map<string, PackMeta>();
  for (let i = 0; i < sortedPacks.length; i++) {
    const p = sortedPacks[i]!;
    packMap.set(p.id, p);
    packOrder.set(p.id, i);
  }

  // Reorder stickers to follow the character-sorted pack order (preserving within-pack order)
  const sortedStickers = data.stickers
    .map((sticker, origIdx) => ({
      sticker,
      packRank: packOrder.get(sticker.packId) ?? INF,
      origIdx,
    }))
    .sort((a, b) => a.packRank - b.packRank || a.origIdx - b.origIdx)
    .map((entry) => entry.sticker);

  const sortedData: CatalogData = {
    ...data,
    packs: sortedPacks,
    stickers: sortedStickers,
  };

  const formatMap = new Map<string, FormatMeta>();
  for (const f of sortedData.formats) formatMap.set(f.id, f);

  const stickerMap = new Map<string, StickerItem>();
  const tagCounts = new Map<string, number>();
  for (const s of sortedData.stickers) {
    stickerMap.set(s.id, s);
    for (const tag of s.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const allTags: TagCount[] = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-CN'));

  const availableFormats = sortedData.formats.filter((f) =>
    sortedData.stickers.some((s) => Boolean(getStickerAsset(s, f.id))),
  );

  return {
    data: sortedData,
    catalogUrl,
    mediaRoot,
    assetUrl,
    charMap,
    packMap,
    packGroupMap,
    kindMap,
    formatMap,
    availableFormats: availableFormats.length > 0 ? availableFormats : sortedData.formats,
    stickerMap,
    allTags,
  };
}

function scoreStickerQuery(
  sticker: StickerItem,
  pack: PackMeta | undefined,
  charMap: Map<string, CharacterMeta>,
  tokens: string[],
): number {
  let total = 0;
  const cap = sticker.caption.toLowerCase();
  const mean = sticker.meaning.toLowerCase();
  const tagsJoined = sticker.tags.join(' ').toLowerCase();
  const py = sticker.py.toLowerCase();
  const packTitle = (pack?.title ?? '').toLowerCase();
  const packPy = (pack?.py ?? '').toLowerCase();
  const packId = sticker.packId.toLowerCase();
  const stickerId = sticker.id.toLowerCase();

  let charBlob = '';
  for (const cid of sticker.characters) {
    const ch = charMap.get(cid);
    if (ch) {
      charBlob += ` ${ch.name} ${ch.aliases.join(' ')} ${ch.py} ${ch.id}`;
    } else {
      charBlob += ` ${cid}`;
    }
  }
  charBlob = charBlob.toLowerCase();

  for (const tok of tokens) {
    let best = 0;
    if (cap === tok) best = Math.max(best, 12);
    else if (mean === tok) best = Math.max(best, 10);
    else if (cap.includes(tok)) best = Math.max(best, 9);
    else if (mean.includes(tok)) best = Math.max(best, 8);
    if (py.includes(tok)) best = Math.max(best, 7);
    if (tagsJoined.includes(tok)) best = Math.max(best, 6);
    if (charBlob.includes(tok)) best = Math.max(best, 5);
    if (packTitle.includes(tok) || packPy.includes(tok) || packId.includes(tok)) {
      best = Math.max(best, 4);
    }
    if (stickerId.includes(tok)) best = Math.max(best, 3);
    if (best === 0) return 0;
    total += best;
  }
  return total;
}

export interface FilterOptions {
  ignorePack?: boolean;
  ignoreChar?: boolean;
  ignoreScope?: boolean;
  favSet?: Set<string>;
}

export function filterStickers(
  catalog: ResolvedCatalog,
  filters: FilterState,
  options?: FilterOptions,
): StickerItem[] {
  const qNorm = filters.q.trim().toLowerCase();
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const selectedChars =
    !options?.ignoreChar && filters.chars.length > 0
      ? new Set(filters.chars)
      : null;
  const scored: Array<{ item: StickerItem; score: number; index: number }> = [];

  for (let i = 0; i < catalog.data.stickers.length; i++) {
    const item = catalog.data.stickers[i]!;
    const pack = catalog.packMap.get(item.packId);

    if (!options?.ignoreScope && filters.scope === 'fav' && options?.favSet && !options.favSet.has(item.id)) {
      continue;
    }
    if (!options?.ignorePack && filters.scope === 'pack' && filters.pack && item.packId !== filters.pack) {
      continue;
    }
    if (selectedChars && !item.characters.some((cid) => selectedChars.has(cid))) {
      continue;
    }
    if (filters.kind && pack?.kind !== filters.kind) {
      continue;
    }
    if (filters.text === 'text' && !item.hasText) {
      continue;
    }
    if (filters.text === 'notext' && item.hasText) {
      continue;
    }
    if (filters.tag && !item.tags.includes(filters.tag)) {
      continue;
    }

    if (tokens.length > 0) {
      const score = scoreStickerQuery(item, pack, catalog.charMap, tokens);
      if (score <= 0) continue;
      scored.push({ item, score, index: i });
    } else {
      scored.push({ item, score: 0, index: i });
    }
  }

  if (tokens.length > 0) {
    scored.sort((a, b) => b.score - a.score || a.index - b.index);
  }

  return scored.map((entry) => entry.item);
}

export function groupFilteredPacks(
  catalog: ResolvedCatalog,
  filteredPacks: Array<{ pack: PackMeta; count: number }>,
): GroupedPackSection[] {
  const sections: GroupedPackSection[] = [];
  for (const entry of filteredPacks) {
    const meta = catalog.packGroupMap.get(entry.pack.id) ?? {
      key: `kind:${entry.pack.kind}`,
      label: catalog.kindMap.get(entry.pack.kind)?.label ?? entry.pack.kind,
    };
    const last = sections[sections.length - 1];
    if (last && last.key === meta.key) {
      last.items.push(entry);
    } else {
      sections.push({
        key: meta.key,
        label: meta.label,
        accent: meta.accent,
        items: [entry],
      });
    }
  }
  return sections;
}

export function countByPack(stickers: StickerItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const s of stickers) {
    counts.set(s.packId, (counts.get(s.packId) ?? 0) + 1);
  }
  return counts;
}

export function sampleRandomStickers(pool: StickerItem[], count: number): StickerItem[] {
  const copy = pool.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy.slice(0, Math.min(count, copy.length));
}
