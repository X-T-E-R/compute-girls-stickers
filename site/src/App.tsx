import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { animPool } from './animPool';
import type { ResolvedCatalog } from './catalog';
import {
  countByPack,
  filterStickers,
  getStickerAsset,
  loadCatalog,
  sampleRandomStickers,
} from './catalog';
import { AlbumHero } from './components/AlbumHero';
import { BasketBar } from './components/BasketBar';
import { ImportGuideModal } from './components/ImportGuideModal';
import { Lightbox } from './components/Lightbox';
import { Sidebar } from './components/Sidebar';
import { StickerCard } from './components/StickerCard';
import {
  buildMarkdownSnippet,
  copyFirstFramePng,
  copyText,
  downloadSingleSticker,
} from './download';
import {
  IconBasket,
  IconGithub,
  IconHelp,
  IconMenu,
  IconPause,
  IconPlay,
  IconSidebar,
} from './icons';
import {
  clampGridCols,
  GRID_COL_PRESETS,
  loadSavedBasket,
  loadSavedFavorites,
  loadSavedGridCols,
  loadSidebarCollapsed,
  MAX_GRID_COLS,
  MIN_GRID_COLS,
  readFiltersFromUrl,
  saveBasket,
  saveFavorites,
  saveFormatPreference,
  saveGridCols,
  saveSidebarCollapsed,
  writeFiltersToUrl,
} from './state';
import type {
  FilterState,
  NavScope,
  StageBg,
  StickerItem,
  ToastState,
} from './types';

const PAGE_BATCH = 48;

const DEFAULT_FILTERS: FilterState = {
  scope: 'pack',
  pack: '',
  q: '',
  chars: [],
  kind: '',
  text: 'all',
  tag: '',
  bg: 'light',
  fmt: 'wechat_gif',
};

const PRESET_TITLES: Record<number, string> = {
  4: '4 列（大画幅）',
  6: '6 列（默认）',
  8: '8 列（高密）',
};

export function App() {
  const [catalog, setCatalog] = useState<ResolvedCatalog | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [basketIds, setBasketIds] = useState<string[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);
  const [gridCols, setGridCols] = useState<number>(() => loadSavedGridCols());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadSidebarCollapsed(),
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [multiSelect, setMultiSelect] = useState(false);
  const [smallAutoPlay, setSmallAutoPlay] = useState(true);
  const [largeAutoPlay, setLargeAutoPlay] = useState(false);
  const [randomSeed, setRandomSeed] = useState(1);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH);
  const [activeSticker, setActiveSticker] = useState<StickerItem | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'warn' = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    let alive = true;
    void loadCatalog()
      .then((resolved) => {
        if (!alive) return;
        document.title = resolved.data.site.name;
        document.documentElement.style.setProperty(
          '--accent',
          resolved.data.site.accent || '#C9522E',
        );

        const initialFilters = readFiltersFromUrl(resolved);
        const validIds = new Set(resolved.data.stickers.map((s) => s.id));
        const initialBasket = loadSavedBasket(validIds);
        const initialFavs = loadSavedFavorites(validIds);

        setCatalog(resolved);
        setFilters(initialFilters);
        setBasketIds(initialBasket);
        setFavIds(initialFavs);
      })
      .catch((err) => {
        if (!alive) return;
        setLoadError(err instanceof Error ? err.message : '加载表情目录失败');
      });
    return () => {
      alive = false;
    };
  }, []);

  // Sync URL on popstate
  useEffect(() => {
    if (!catalog) return;
    const onPop = () => {
      setFilters(readFiltersFromUrl(catalog));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [catalog]);

  const defaultPackId = catalog?.data.packs[0]?.id ?? '';
  const defaultFmt = catalog?.availableFormats[0]?.id ?? 'wechat_gif';

  const updateFilters = useCallback(
    (patch: Partial<FilterState>) => {
      setFilters((prev) => {
        let next: FilterState = { ...prev, ...patch };
        if (patch.fmt) {
          saveFormatPreference(patch.fmt);
        }

        const facetChanged =
          patch.q !== undefined ||
          patch.chars !== undefined ||
          patch.kind !== undefined ||
          patch.text !== undefined ||
          patch.tag !== undefined;

        if (
          catalog &&
          facetChanged &&
          patch.scope === undefined &&
          patch.pack === undefined &&
          next.scope === 'pack'
        ) {
          const matched = filterStickers(catalog, next, {
            ignorePack: true,
            ignoreScope: true,
          });
          const counts = countByPack(matched);
          if (!next.pack || (counts.get(next.pack) ?? 0) === 0) {
            const firstMatchPack = catalog.data.packs.find(
              (p) => (counts.get(p.id) ?? 0) > 0,
            );
            if (firstMatchPack) {
              next = { ...next, scope: 'pack', pack: firstMatchPack.id };
            } else {
              next = { ...next, scope: 'all', pack: '' };
            }
          }
        }

        writeFiltersToUrl(next, defaultPackId, defaultFmt);
        return next;
      });
      if (
        patch.scope !== undefined ||
        patch.pack !== undefined ||
        patch.q !== undefined ||
        patch.chars !== undefined ||
        patch.kind !== undefined ||
        patch.text !== undefined ||
        patch.tag !== undefined
      ) {
        setVisibleLimit(PAGE_BATCH);
      }
    },
    [catalog, defaultPackId, defaultFmt],
  );

  const handleResetFilters = useCallback(() => {
    updateFilters({
      q: '',
      chars: [],
      kind: '',
      text: 'all',
      tag: '',
    });
  }, [updateFilters]);

  const handleToggleChar = useCallback(
    (charId: string) => {
      const exists = filters.chars.includes(charId);
      const nextChars = exists
        ? filters.chars.filter((id) => id !== charId)
        : [...filters.chars, charId];
      updateFilters({ chars: nextChars });
    },
    [filters.chars, updateFilters],
  );

  const handleClearChars = useCallback(() => {
    updateFilters({ chars: [] });
  }, [updateFilters]);

  const handleSelectScope = useCallback(
    (scope: NavScope) => {
      if (scope === 'random') {
        setRandomSeed((n) => n + 1);
      }
      updateFilters({ scope, pack: '' });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [updateFilters],
  );

  const handleSelectPack = useCallback(
    (packId: string) => {
      updateFilters({ scope: 'pack', pack: packId });
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [updateFilters],
  );

  const handleRefreshRandom = useCallback(() => {
    setRandomSeed((n) => n + 1);
    if (filters.scope !== 'random') {
      updateFilters({ scope: 'random', pack: '' });
    }
  }, [filters.scope, updateFilters]);

  const handleChangeGridCols = useCallback((cols: number) => {
    const clamped = clampGridCols(cols);
    setGridCols(clamped);
    saveGridCols(clamped);
  }, []);

  const handleToggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      saveSidebarCollapsed(next);
      return next;
    });
  }, []);

  const toggleBasket = useCallback((id: string) => {
    setBasketIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      saveBasket(next);
      return next;
    });
  }, []);

  const toggleAllInBasket = useCallback(
    (ids: string[], allSelected: boolean) => {
      setBasketIds((prev) => {
        const idSet = new Set(ids);
        const next = allSelected
          ? prev.filter((x) => !idSet.has(x))
          : Array.from(new Set([...prev, ...ids]));
        saveBasket(next);
        return next;
      });
      showToast(
        allSelected ? `已从表情篮移出 ${ids.length} 枚` : `已将 ${ids.length} 枚全部加入表情篮`,
      );
    },
    [showToast],
  );

  const clearBasket = useCallback(() => {
    setBasketIds([]);
    saveBasket([]);
    showToast('已清空自选表情篮');
  }, [showToast]);

  const toggleFavorite = useCallback(
    (id: string) => {
      setFavIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
        saveFavorites(next);
        showToast(exists ? '已移出我的收藏' : '已加入我的收藏');
        return next;
      });
    },
    [showToast],
  );

  const handleQuickDownload = useCallback(
    (sticker: StickerItem) => {
      if (!catalog) return;
      const asset = getStickerAsset(sticker, filters.fmt) ?? sticker.wechat_gif;
      const fmtMeta =
        (getStickerAsset(sticker, filters.fmt)
          ? catalog.formatMap.get(filters.fmt)
          : catalog.formatMap.get('wechat_gif')) ?? catalog.availableFormats[0];
      if (!fmtMeta) return;
      const pack = catalog.packMap.get(sticker.packId);
      void downloadSingleSticker(
        sticker,
        pack,
        fmtMeta,
        catalog.assetUrl(asset.path),
      ).then(
        () => showToast(`已下载 ${fmtMeta.shortLabel}`),
        (err) =>
          showToast(
            err instanceof Error ? err.message : '下载失败，请稍后重试',
            'warn',
          ),
      );
    },
    [catalog, filters.fmt, showToast],
  );

  const handleQuickCopyPng = useCallback(
    (sticker: StickerItem) => {
      if (!catalog) return;
      const posterHref = catalog.assetUrl(sticker.poster_webp.path);
      // Synchronous inside click stack for Safari ClipboardItem activation
      void copyFirstFramePng(posterHref).then(
        () => showToast('已复制首帧静图 PNG；保留动效请点下载或长按原图保存'),
        (err) =>
          showToast(
            err instanceof Error ? err.message : '复制首帧失败，请点下载保存',
            'warn',
          ),
      );
    },
    [catalog, showToast],
  );

  const handleQuickCopyMd = useCallback(
    (sticker: StickerItem) => {
      if (!catalog) return;
      const asset = getStickerAsset(sticker, filters.fmt) ?? sticker.wechat_gif;
      const snippet = buildMarkdownSnippet(sticker, catalog.assetUrl(asset.path));
      void copyText(snippet).then(
        () => showToast('已复制 Markdown 图片代码'),
        () => showToast('复制 Markdown 失败', 'warn'),
      );
    },
    [catalog, filters.fmt, showToast],
  );

  const favSet = useMemo(() => new Set(favIds), [favIds]);
  const basketSet = useMemo(() => new Set(basketIds), [basketIds]);

  // All stickers matching facet filters (ignoring scope/pack) — drives sidebar album list & All view
  const allMatchingStickers = useMemo(
    () =>
      catalog
        ? filterStickers(catalog, filters, { ignorePack: true, ignoreScope: true })
        : [],
    [catalog, filters],
  );

  const packMatchCounts = useMemo(
    () => countByPack(allMatchingStickers),
    [allMatchingStickers],
  );

  const filteredPacks = useMemo(() => {
    if (!catalog) return [];
    const hasFacet = Boolean(
      filters.q.trim() ||
        filters.chars.length > 0 ||
        filters.kind ||
        filters.text !== 'all' ||
        filters.tag,
    );
    return catalog.data.packs
      .map((pack) => ({ pack, count: packMatchCounts.get(pack.id) ?? 0 }))
      .filter((entry) => (!hasFacet ? true : entry.count > 0));
  }, [catalog, filters, packMatchCounts]);

  const randomSample = useMemo(() => {
    if (filters.scope !== 'random') return [];
    const pool = allMatchingStickers.length > 0
      ? allMatchingStickers
      : catalog?.data.stickers ?? [];
    void randomSeed;
    return sampleRandomStickers(pool, 16);
  }, [filters.scope, allMatchingStickers, catalog, randomSeed]);

  const displayStickers = useMemo(() => {
    if (!catalog) return [];
    if (filters.scope === 'random') return randomSample;
    if (filters.scope === 'fav') {
      return filterStickers(catalog, filters, { ignorePack: true, favSet });
    }
    if (filters.scope === 'all') {
      return allMatchingStickers;
    }
    return filterStickers(catalog, filters);
  }, [catalog, filters, randomSample, favSet, allMatchingStickers]);

  const isSmallPool = displayStickers.length > 0 && displayStickers.length <= 16;
  const activeAutoPlay = isSmallPool ? smallAutoPlay : largeAutoPlay;

  // Keep AnimationPool v2 synced with view mode & modal visibility
  useEffect(() => {
    animPool.configure(isSmallPool ? 'small' : 'large', activeAutoPlay);
  }, [isSmallPool, activeAutoPlay, displayStickers]);

  useEffect(() => {
    animPool.setModalPaused(activeSticker !== null || guideOpen);
  }, [activeSticker, guideOpen]);

  // Global keyboard shortcuts: /, Cmd/Ctrl+K, [, Alt+Up/Down, Esc
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileDrawerOpen(true);
          window.setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 20);
        } else {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
        return;
      }

      if (ev.key === 'Escape' && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
        return;
      }

      if (activeSticker || guideOpen || inEditable) return;

      if (ev.key === '/') {
        ev.preventDefault();
        if (window.innerWidth < 1024) {
          setMobileDrawerOpen(true);
          window.setTimeout(() => searchInputRef.current?.focus(), 20);
        } else {
          searchInputRef.current?.focus();
        }
        return;
      }

      if (ev.key === '[' && window.innerWidth >= 1024) {
        ev.preventDefault();
        handleToggleSidebar();
        return;
      }

      if (
        (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) ||
        (!ev.altKey &&
          !ev.ctrlKey &&
          !ev.metaKey &&
          filters.scope === 'pack' &&
          (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') &&
          target === document.body)
      ) {
        if (filteredPacks.length === 0) return;
        ev.preventDefault();
        const curIdx = filteredPacks.findIndex((p) => p.pack.id === filters.pack);
        const nextIdx =
          ev.key === 'ArrowDown'
            ? curIdx < 0
              ? 0
              : (curIdx + 1) % filteredPacks.length
            : curIdx <= 0
              ? filteredPacks.length - 1
              : curIdx - 1;
        const nextPack = filteredPacks[nextIdx];
        if (nextPack) handleSelectPack(nextPack.pack.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeSticker,
    guideOpen,
    mobileDrawerOpen,
    filters.scope,
    filters.pack,
    filteredPacks,
    handleToggleSidebar,
    handleSelectPack,
  ]);

  if (loadError) {
    return (
      <main class="state-shell">
        <div class="state-card">
          <h1>目录数据未能加载</h1>
          <p>{loadError}</p>
          <p class="state-hint">
            请确认 <code>./data/catalog.json</code> 已通过{' '}
            <code>scripts/build_catalog.py</code> 生成并通过 HTTP 服务访问。
          </p>
          <button
            type="button"
            class="primary-pill-btn"
            onClick={() => window.location.reload()}
          >
            重新加载
          </button>
        </div>
      </main>
    );
  }

  if (!catalog) {
    return (
      <main class="state-shell">
        <div class="state-card is-loading">
          <div class="loading-bar" aria-hidden="true" />
          <p>正在读取表情目录…</p>
        </div>
      </main>
    );
  }

  const { site, characters } = catalog.data;
  const activePack =
    filters.scope === 'pack' && filters.pack
      ? catalog.packMap.get(filters.pack)
      : undefined;

  const visibleStickers = displayStickers.slice(0, visibleLimit);
  const remainingCount = Math.max(0, displayStickers.length - visibleStickers.length);
  const hasFacetFilters = Boolean(
    filters.q.trim() ||
      filters.chars.length > 0 ||
      filters.kind ||
      filters.text !== 'all' ||
      filters.tag,
  );
  const selectedCharSet = new Set(filters.chars);
  const sliderPct =
    ((gridCols - MIN_GRID_COLS) / (MAX_GRID_COLS - MIN_GRID_COLS)) * 100;

  const breadcrumbLabel =
    filters.scope === 'pack' && activePack
      ? activePack.title
      : filters.scope === 'fav'
        ? '我的收藏'
        : filters.scope === 'random'
          ? '手气不错 16'
          : '全部表情';

  return (
    <div
      class={`app-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${multiSelect || basketIds.length > 0 ? ' has-basket-bar' : ''}`}
    >
      <Sidebar
        catalog={catalog}
        filters={filters}
        filteredPacks={filteredPacks}
        allMatchingCount={allMatchingStickers.length}
        favoritesCount={favIds.length}
        searchInputRef={searchInputRef}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        onUpdateFilters={updateFilters}
        onToggleChar={handleToggleChar}
        onClearChars={handleClearChars}
        onSelectScope={handleSelectScope}
        onSelectPack={handleSelectPack}
        onRefreshRandom={handleRefreshRandom}
        onResetFilters={handleResetFilters}
      />

      <div class="main-column">
        <header class="stage-topbar">
          <div class="topbar-left">
            <button
              type="button"
              class="mobile-drawer-trigger"
              aria-label="打开专辑与筛选菜单"
              aria-expanded={mobileDrawerOpen}
              data-testid="mobile-drawer-btn"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <IconMenu size={16} />
              <span class="mobile-trigger-label">{breadcrumbLabel}</span>
            </button>

            <button
              type="button"
              class="icon-btn desktop-sidebar-toggle"
              aria-label={sidebarCollapsed ? '展开左侧专辑栏' : '折叠左侧专辑栏'}
              title={sidebarCollapsed ? '展开左侧栏 ([)' : '折叠左侧栏 ([)'}
              onClick={handleToggleSidebar}
            >
              <IconSidebar size={15} />
            </button>

            <div class="topbar-breadcrumb">
              <span class="crumb-title">{breadcrumbLabel}</span>
              <span class="crumb-count">{displayStickers.length} 枚</span>
              {filters.q.trim() && (
                <span class="crumb-filter-chip">搜：{filters.q.trim()}</span>
              )}
              {filters.chars.length === 1 && (
                <span class="crumb-filter-chip">
                  {catalog.charMap.get(filters.chars[0]!)?.name ?? filters.chars[0]}
                </span>
              )}
              {filters.chars.length > 1 && (
                <span class="crumb-filter-chip">
                  {filters.chars.length} 位角色
                </span>
              )}
              {filters.tag && (
                <span class="crumb-filter-chip">{filters.tag}</span>
              )}
            </div>
          </div>

          <div class="topbar-right">
            <div
              class="tb-cols-control"
              role="group"
              aria-label="每行显示列数"
              data-testid="cols-control"
            >
              <div class="tb-cols-presets">
                {GRID_COL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    class={`tb-cols-preset-btn${gridCols === preset ? ' is-active' : ''}`}
                    aria-pressed={gridCols === preset}
                    data-cols-preset={preset}
                    title={PRESET_TITLES[preset] ?? `${preset} 列`}
                    onClick={() => handleChangeGridCols(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="range"
                class="tb-cols-slider"
                min={MIN_GRID_COLS}
                max={MAX_GRID_COLS}
                step={1}
                value={gridCols}
                aria-label="拖拽调节每行显示列数"
                aria-valuemin={MIN_GRID_COLS}
                aria-valuemax={MAX_GRID_COLS}
                aria-valuenow={gridCols}
                aria-valuetext={`${gridCols} 列`}
                data-testid="cols-slider"
                style={{ '--slider-pct': `${sliderPct}%` } as Record<string, string>}
                onInput={(ev) =>
                  handleChangeGridCols(
                    Number((ev.target as HTMLInputElement).value),
                  )
                }
              />
              <span class="tb-cols-badge" data-testid="cols-value">
                {gridCols}列
              </span>
            </div>

            <div class="tb-seg-group stage-bg-group" role="group" aria-label="舞台底色">
              {(
                [
                  { id: 'light', label: '浅灰', swatch: 'dot-light' },
                  { id: 'dark', label: '深黑', swatch: 'dot-dark' },
                  { id: 'checker', label: '棋盘格', swatch: 'dot-checker' },
                ] as Array<{ id: StageBg; label: string; swatch: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  class={`tb-seg-btn with-dot${filters.bg === opt.id ? ' is-active' : ''}`}
                  aria-pressed={filters.bg === opt.id}
                  aria-label={opt.label}
                  title={`舞台底色：${opt.label}`}
                  onClick={() => updateFilters({ bg: opt.id })}
                >
                  <span class={`swatch-dot ${opt.swatch}`} aria-hidden="true" />
                  <span class="bg-label-txt">{opt.label}</span>
                </button>
              ))}
            </div>

            <select
              class="tb-fmt-select"
              aria-label="默认下载格式"
              title="默认下载与打包格式"
              value={filters.fmt}
              onChange={(ev) =>
                updateFilters({ fmt: (ev.target as HTMLSelectElement).value })
              }
            >
              {catalog.availableFormats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>

            {!isSmallPool && (
              <button
                type="button"
                class={`tb-pill-btn${largeAutoPlay ? ' is-active' : ''}`}
                aria-pressed={largeAutoPlay}
                aria-label="自动播放"
                title="自动播放视口可见表情（低功耗限流）"
                onClick={() => setLargeAutoPlay((v) => !v)}
              >
                {largeAutoPlay ? <IconPause size={12} /> : <IconPlay size={12} />}
                <span class="tb-hide-sm">自动播放</span>
              </button>
            )}

            <button
              type="button"
              class={`tb-pill-btn${multiSelect ? ' is-active-accent' : ''}`}
              aria-pressed={multiSelect}
              onClick={() => setMultiSelect((v) => !v)}
            >
              <IconBasket size={13} />
              <span>
                多选{basketIds.length > 0 ? ` (${basketIds.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              class="tb-icon-link"
              title="导入指南与快捷键"
              aria-label="导入指南与快捷键"
              onClick={() => setGuideOpen(true)}
            >
              <IconHelp size={15} />
              <span class="tb-hide-lg">导入指南</span>
            </button>

            {site.repoUrl && (
              <a
                href={site.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="tb-icon-link tb-hide-md"
                title={`开源仓库 (${site.license.code})`}
              >
                <IconGithub size={15} />
                <span>{site.license.code}</span>
              </a>
            )}
          </div>
        </header>

        {/* Mobile-only quick character avatar strip for 1-tap multi-select */}
        <div class="mobile-char-strip" aria-label="快捷角色筛选">
          <button
            type="button"
            class={`m-char-chip${filters.chars.length === 0 ? ' is-active' : ''}`}
            onClick={handleClearChars}
          >
            全部
          </button>
          {characters.map((ch) => {
            const active = selectedCharSet.has(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                aria-pressed={active}
                class={`m-char-chip${active ? ' is-active' : ''}`}
                style={
                  active
                    ? {
                        borderColor: ch.accent,
                        backgroundColor: ch.accent,
                        color: '#ffffff',
                      }
                    : undefined
                }
                onClick={() => handleToggleChar(ch.id)}
              >
                {ch.avatar && (
                  <img
                    src={catalog.assetUrl(ch.avatar)}
                    alt=""
                    width={20}
                    height={20}
                    loading="eager"
                  />
                )}
                <span>{ch.name}</span>
              </button>
            );
          })}
        </div>

        <main class="stage-canvas">
          <AlbumHero
            scope={filters.scope}
            pack={activePack}
            stickers={displayStickers}
            catalog={catalog}
            stageBg={filters.bg}
            selectedFormat={filters.fmt}
            basketSet={basketSet}
            autoPlayActive={activeAutoPlay}
            isSmallPool={isSmallPool}
            onToggleAutoPlay={() => {
              if (isSmallPool) setSmallAutoPlay((v) => !v);
              else setLargeAutoPlay((v) => !v);
            }}
            onToggleAllInBasket={toggleAllInBasket}
            onSelectChar={(cid) =>
              updateFilters({ chars: [cid], scope: 'all', pack: '' })
            }
            onRefreshRandom={handleRefreshRandom}
          />

          {filters.scope === 'all' && (
            <div class="all-view-head">
              <div class="all-view-copy">
                <h1>
                  {hasFacetFilters ? '筛选结果' : '全部表情'}
                </h1>
                <span class="all-view-meta">
                  共 {displayStickers.length} 枚
                  {isSmallPool
                    ? ' · 少量结果已自动开启动效'
                    : ' · 悬停或聚焦卡片播放动效'}
                </span>
              </div>
              {hasFacetFilters && (
                <button
                  type="button"
                  class="reset-filter-btn"
                  onClick={handleResetFilters}
                >
                  清空筛选条件
                </button>
              )}
            </div>
          )}

          {displayStickers.length === 0 ? (
            <div class="empty-state">
              <h2>
                {filters.scope === 'fav'
                  ? '还没有收藏的表情'
                  : '没有找到匹配的表情'}
              </h2>
              <p>
                {filters.scope === 'fav'
                  ? '点击任意卡片右上角的星标按钮，即可把常用反应收进这里。'
                  : '试试更短的关键词、拼音首字母，或放宽左侧筛选条件。'}
              </p>
              <button
                type="button"
                class="primary-pill-btn"
                onClick={() => {
                  if (filters.scope === 'fav') {
                    handleSelectPack(defaultPackId);
                  } else {
                    handleResetFilters();
                  }
                }}
              >
                {filters.scope === 'fav' ? '去逛逛表情专辑' : '重置全部筛选'}
              </button>
            </div>
          ) : (
            <>
              <div
                class={`sticker-grid cols-${gridCols}`}
                data-testid="sticker-grid"
                data-grid-cols={gridCols}
              >
                {visibleStickers.map((st, idx) => (
                  <StickerCard
                    key={st.id}
                    sticker={st}
                    catalog={catalog}
                    stageBg={filters.bg}
                    selectedFormat={filters.fmt}
                    multiSelect={multiSelect}
                    inBasket={basketSet.has(st.id)}
                    isFavorite={favSet.has(st.id)}
                    eager={idx < 16}
                    onOpen={setActiveSticker}
                    onToggleBasket={toggleBasket}
                    onToggleFavorite={toggleFavorite}
                    onQuickDownload={handleQuickDownload}
                    onQuickCopyPng={handleQuickCopyPng}
                    onQuickCopyMd={handleQuickCopyMd}
                  />
                ))}
              </div>

              {remainingCount > 0 && (
                <div class="load-more-wrap">
                  <button
                    type="button"
                    class="load-more-btn"
                    onClick={() => setVisibleLimit((n) => n + PAGE_BATCH)}
                  >
                    加载更多（剩余 {remainingCount} 枚）
                  </button>
                  <span class="load-more-hint">
                    当前已显示 {visibleStickers.length} / {displayStickers.length} 枚
                  </span>
                </div>
              )}
            </>
          )}

          <footer class="stage-footer">
            <div class="footer-copy">
              <strong>{site.name}</strong>
              <span>{site.subtitle}</span>
            </div>
            <p class="footer-notice">{site.notice}</p>
            <div class="footer-meta">
              <span>{site.credits}</span>
              <span class="footer-links">
                {site.license.artUrl ? (
                  <a
                    href={site.license.artUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    素材许可：{site.license.art}
                  </a>
                ) : (
                  <span>素材许可：{site.license.art}</span>
                )}
                {site.repoUrl && (
                  <a
                    href={site.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    GitHub ({site.license.code})
                  </a>
                )}
              </span>
            </div>
          </footer>
        </main>
      </div>

      <BasketBar
        basketIds={basketIds}
        multiSelect={multiSelect}
        selectedFormat={filters.fmt}
        catalog={catalog}
        onChangeFormat={(fmt) => updateFilters({ fmt })}
        onClear={clearBasket}
        onExitMultiSelect={() => setMultiSelect(false)}
        onToast={showToast}
      />

      <Lightbox
        sticker={activeSticker}
        list={displayStickers}
        catalog={catalog}
        selectedFormat={filters.fmt}
        inBasket={activeSticker ? basketSet.has(activeSticker.id) : false}
        isFavorite={activeSticker ? favSet.has(activeSticker.id) : false}
        toast={activeSticker ? toast : null}
        onClose={() => setActiveSticker(null)}
        onNavigate={setActiveSticker}
        onToggleBasket={toggleBasket}
        onToggleFavorite={toggleFavorite}
        onSelectPack={(packId) => handleSelectPack(packId)}
        onSelectChar={(charId) =>
          updateFilters({ chars: [charId], scope: 'all', pack: '' })
        }
        onToast={showToast}
      />

      <ImportGuideModal
        open={guideOpen}
        catalogHref={catalog.catalogUrl.href}
        toast={guideOpen && !activeSticker ? toast : null}
        onClose={() => setGuideOpen(false)}
      />

      {toast && !activeSticker && !guideOpen && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          data-testid="page-toast"
          class={`toast-pill${toast.tone === 'warn' ? ' is-warn' : ''}`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
