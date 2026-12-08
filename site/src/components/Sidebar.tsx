import type { RefObject } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ResolvedCatalog } from '../catalog';
import { groupFilteredPacks } from '../catalog';
import {
  IconBrand,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconGrid,
  IconRefresh,
  IconSearch,
  IconShuffle,
  IconStar,
} from '../icons';
import type { FilterState, NavScope, PackMeta, TextFilter } from '../types';

interface SidebarProps {
  catalog: ResolvedCatalog;
  filters: FilterState;
  filteredPacks: Array<{ pack: PackMeta; count: number }>;
  allMatchingCount: number;
  favoritesCount: number;
  searchInputRef: RefObject<HTMLInputElement>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
  onToggleChar: (charId: string) => void;
  onClearChars: () => void;
  onSelectScope: (scope: NavScope) => void;
  onSelectPack: (packId: string) => void;
  onRefreshRandom: () => void;
  onResetFilters: () => void;
}

export function Sidebar({
  catalog,
  filters,
  filteredPacks,
  allMatchingCount,
  favoritesCount,
  searchInputRef,
  mobileOpen,
  onCloseMobile,
  onUpdateFilters,
  onToggleChar,
  onClearChars,
  onSelectScope,
  onSelectPack,
  onRefreshRandom,
  onResetFilters,
}: SidebarProps) {
  const [tagsOpen, setTagsOpen] = useState(Boolean(filters.tag));
  const activePackBtnRef = useRef<HTMLButtonElement>(null);

  const { site, packs, stickers, characters, kinds } = catalog.data;
  const selectedCharSet = useMemo(() => new Set(filters.chars), [filters.chars]);
  const groupedPacks = useMemo(
    () => groupFilteredPacks(catalog, filteredPacks),
    [catalog, filteredPacks],
  );
  const hasFacetFilters = Boolean(
    filters.q.trim() ||
      filters.chars.length > 0 ||
      filters.kind ||
      filters.text !== 'all' ||
      filters.tag,
  );

  // Keep active album scrolled into view when navigating via keyboard
  useEffect(() => {
    if (filters.scope === 'pack' && activePackBtnRef.current) {
      activePackBtnRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [filters.scope, filters.pack]);

  const handleAlbumListKeyDown = (ev: KeyboardEvent) => {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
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
    if (nextPack) {
      onSelectPack(nextPack.pack.id);
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          class="sidebar-backdrop"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      )}
      <aside
        class={`app-sidebar${mobileOpen ? ' is-mobile-open' : ''}`}
        aria-label="专辑列表与筛选器"
      >
        <div class="sidebar-top">
          <div class="sidebar-brand-row">
            <a
              href={window.location.pathname}
              class="sidebar-brand-link"
              onClick={(ev) => {
                ev.preventDefault();
                onResetFilters();
                if (packs[0]) onSelectPack(packs[0].id);
                onCloseMobile();
              }}
            >
              <span class="brand-mark" aria-hidden="true">
                <IconBrand size={16} />
              </span>
              <div class="sidebar-brand-text">
                <span class="sidebar-title">{site.name}</span>
                <span class="sidebar-stats" data-testid="catalog-stats">
                  {packs.length} 套 · {stickers.length} 枚 · {characters.length} 位角色
                </span>
              </div>
            </a>
            <button
              type="button"
              class="icon-btn sidebar-mobile-close"
              aria-label="关闭侧边栏"
              onClick={onCloseMobile}
            >
              <IconClose size={16} />
            </button>
          </div>

          <label class="sidebar-search">
            <span class="search-ico" aria-hidden="true">
              <IconSearch size={14} />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              value={filters.q}
              placeholder="搜文案、角色或拼音首字母…"
              aria-label="搜索表情包"
              onInput={(ev) => {
                const val = (ev.target as HTMLInputElement).value;
                onUpdateFilters({
                  q: val,
                  ...(val.trim() && (filters.scope === 'pack' || filters.scope === 'random')
                    ? { scope: 'all', pack: '' }
                    : {}),
                });
              }}
            />
            {filters.q ? (
              <button
                type="button"
                class="search-clear-btn"
                aria-label="清空搜索"
                onClick={() => onUpdateFilters({ q: '' })}
              >
                <IconClose size={12} />
              </button>
            ) : (
              <kbd class="search-kbd" aria-hidden="true">
                /
              </kbd>
            )}
          </label>

          {/* Top Multi-Select Character Selector — always visible above fold */}
          <div class="sb-char-block" data-testid="char-selector">
            <div class="sb-subhead">
              <span class="sb-subhead-left">
                <span>角色筛选</span>
                {filters.chars.length > 0 ? (
                  <span class="sb-char-sel-badge" data-testid="char-selected-count">
                    已选 {filters.chars.length} 位
                  </span>
                ) : (
                  <span class="sb-char-hint">可多选</span>
                )}
              </span>
              <span class="sb-subhead-actions">
                {filters.chars.length > 0 ? (
                  <button
                    type="button"
                    class="sb-reset-link"
                    data-testid="char-clear-btn"
                    onClick={onClearChars}
                  >
                    全部 / 清空
                  </button>
                ) : hasFacetFilters ? (
                  <button
                    type="button"
                    class="sb-reset-link"
                    onClick={onResetFilters}
                  >
                    重置筛选
                  </button>
                ) : null}
              </span>
            </div>
            <div
              class="sb-char-grid"
              role="group"
              aria-label="角色多选筛选"
            >
              {characters.map((ch) => {
                const active = selectedCharSet.has(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={active}
                    data-char-id={ch.id}
                    title={active ? `取消选择 ${ch.name}` : `选择 ${ch.name}（可多选）`}
                    class={`sb-char-chip${active ? ' is-active' : ''}`}
                    style={
                      active
                        ? {
                            borderColor: ch.accent,
                            boxShadow: `0 0 0 1.5px ${ch.accent}33`,
                            backgroundColor: `${ch.accent}14`,
                          }
                        : undefined
                    }
                    onClick={() => onToggleChar(ch.id)}
                  >
                    <span class="sb-char-chip-avatar">
                      {ch.avatar ? (
                        <img
                          src={catalog.assetUrl(ch.avatar)}
                          alt=""
                          width={24}
                          height={24}
                          loading="eager"
                          decoding="async"
                        />
                      ) : (
                        <span>{ch.name.slice(0, 1)}</span>
                      )}
                      {active && (
                        <span
                          class="sb-char-check"
                          style={{ backgroundColor: ch.accent }}
                          aria-hidden="true"
                        >
                          <IconCheck size={9} />
                        </span>
                      )}
                    </span>
                    <span class="sb-char-chip-name">{ch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div class="sidebar-filters">
            {kinds.length > 1 && (
              <div class="sb-seg-row" role="group" aria-label="组合筛选">
                <button
                  type="button"
                  class={`sb-seg-btn${filters.kind === '' ? ' is-active' : ''}`}
                  onClick={() => onUpdateFilters({ kind: '' })}
                >
                  全部
                </button>
                {kinds.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    class={`sb-seg-btn${filters.kind === k.id ? ' is-active' : ''}`}
                    onClick={() =>
                      onUpdateFilters({
                        kind: filters.kind === k.id ? '' : k.id,
                      })
                    }
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            )}

            <div class="sb-seg-row" role="group" aria-label="文字筛选">
              {(
                [
                  { id: 'all', label: '全字态' },
                  { id: 'text', label: '带字' },
                  { id: 'notext', label: '无字' },
                ] as Array<{ id: TextFilter; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  class={`sb-seg-btn${filters.text === t.id ? ' is-active' : ''}`}
                  onClick={() => onUpdateFilters({ text: t.id })}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {catalog.allTags.length > 0 && (
              <div class="sb-tags-block">
                <button
                  type="button"
                  class={`sb-tags-toggle${tagsOpen ? ' is-open' : ''}`}
                  aria-expanded={tagsOpen}
                  onClick={() => setTagsOpen((v) => !v)}
                >
                  <span>
                    情绪标签{filters.tag ? ` · ${filters.tag}` : ''}
                  </span>
                  <IconChevronDown size={13} class="sb-chev" />
                </button>
                {tagsOpen && (
                  <div class="sb-tags-list">
                    {catalog.allTags.map(({ tag, count }) => {
                      const active = filters.tag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          class={`sb-tag-pill${active ? ' is-active' : ''}`}
                          onClick={() =>
                            onUpdateFilters({
                              tag: active ? '' : tag,
                              ...(!active && (filters.scope === 'pack' || filters.scope === 'random')
                                ? { scope: 'all', pack: '' }
                                : {}),
                            })
                          }
                        >
                          <span>{tag}</span>
                          <span class="sb-pill-num">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div class="sb-divider" />

          <nav class="sb-virtual-nav" aria-label="快捷视图">
            <button
              type="button"
              class={`sb-nav-row${filters.scope === 'all' ? ' is-active' : ''}`}
              data-testid="nav-all"
              onClick={() => {
                onSelectScope('all');
                onCloseMobile();
              }}
            >
              <span class="sb-nav-left">
                <IconGrid size={13} />
                <span>{hasFacetFilters ? '全部匹配表情' : '全部表情'}</span>
              </span>
              <span class="sb-nav-count">{allMatchingCount}</span>
            </button>

            <button
              type="button"
              class={`sb-nav-row${filters.scope === 'fav' ? ' is-active' : ''}`}
              data-testid="nav-favorites"
              onClick={() => {
                onSelectScope('fav');
                onCloseMobile();
              }}
            >
              <span class="sb-nav-left">
                <IconStar size={13} filled={favoritesCount > 0} />
                <span>我的收藏</span>
              </span>
              <span class="sb-nav-count">{favoritesCount}</span>
            </button>

            <div class={`sb-nav-row-wrap${filters.scope === 'random' ? ' is-active' : ''}`}>
              <button
                type="button"
                class={`sb-nav-row sb-nav-random${filters.scope === 'random' ? ' is-active' : ''}`}
                data-testid="nav-random"
                onClick={() => {
                  onSelectScope('random');
                  onCloseMobile();
                }}
              >
                <span class="sb-nav-left">
                  <IconShuffle size={13} />
                  <span>手气不错 16</span>
                </span>
              </button>
              <button
                type="button"
                class="sb-random-refresh"
                title="换一批 16 枚"
                aria-label="换一批随机表情"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onRefreshRandom();
                }}
              >
                <IconRefresh size={11} />
                <span>换一批</span>
              </button>
            </div>
          </nav>

          <div class="sb-divider" />

          <div class="sb-album-list-head">
            <span>专辑列表 ({filteredPacks.length})</span>
            <span class="sb-kbd-hint" title="键盘方向键切换专辑">↑ / ↓</span>
          </div>
        </div>

        <div
          class="sb-album-scroll"
          role="listbox"
          aria-label="专辑列表"
          tabIndex={0}
          onKeyDown={handleAlbumListKeyDown}
        >
          {groupedPacks.length === 0 ? (
            <div class="sb-album-empty">
              当前筛选下暂无匹配专辑
            </div>
          ) : (
            groupedPacks.map((section) => (
              <div
                key={section.key}
                class="sb-album-group"
                data-group-key={section.key}
              >
                <div class="sb-album-group-head">
                  <span class="sb-album-group-label">
                    {section.accent && (
                      <span
                        class="char-dot"
                        style={{ backgroundColor: section.accent }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{section.label}</span>
                  </span>
                  <span class="sb-album-group-count">{section.items.length}</span>
                </div>
                {section.items.map(({ pack, count }) => {
                  const active = filters.scope === 'pack' && filters.pack === pack.id;
                  const kindLabel = catalog.kindMap.get(pack.kind)?.label ?? pack.kind;
                  return (
                    <button
                      key={pack.id}
                      ref={active ? activePackBtnRef : undefined}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-pack-id={pack.id}
                      data-pack-kind={pack.kind}
                      data-pack-chars={pack.characters.join(',')}
                      class={`sb-album-item${active ? ' is-active' : ''}`}
                      onClick={() => {
                        onSelectPack(pack.id);
                        onCloseMobile();
                      }}
                    >
                      <span class="sb-album-thumb">
                        <img
                          src={catalog.assetUrl(pack.cover)}
                          alt=""
                          width={36}
                          height={36}
                          loading="lazy"
                          decoding="async"
                        />
                      </span>
                      <span class="sb-album-meta">
                        <span class="sb-album-title">{pack.title}</span>
                        <span class="sb-album-sub">
                          <span class="sb-album-dots" aria-hidden="true">
                            {pack.characters.slice(0, 3).map((cid) => {
                              const ch = catalog.charMap.get(cid);
                              return (
                                <span
                                  key={cid}
                                  class="char-dot"
                                  style={{ backgroundColor: ch?.accent ?? '#888' }}
                                />
                              );
                            })}
                          </span>
                          <span>{kindLabel}</span>
                        </span>
                      </span>
                      <span class="sb-album-count">{count}</span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <footer class="sidebar-foot">
          <a
            href={catalog.catalogUrl.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            catalog.json
          </a>
          {site.repoUrl && (
            <a href={site.repoUrl} target="_blank" rel="noopener noreferrer">
              GitHub · {site.license.code}
            </a>
          )}
          <span>{site.license.art}</span>
        </footer>
      </aside>
    </>
  );
}
