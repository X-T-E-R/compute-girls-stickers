import { useState } from 'preact/hooks';
import type { ResolvedCatalog } from '../catalog';
import { getStickerAsset } from '../catalog';
import { downloadBasketZip, formatBytes } from '../download';
import {
  IconBasket,
  IconCheck,
  IconDownload,
  IconPause,
  IconPlay,
  IconRefresh,
  IconStar,
} from '../icons';
import type { NavScope, PackMeta, StageBg, StickerItem } from '../types';

interface AlbumHeroProps {
  scope: NavScope;
  pack: PackMeta | undefined;
  stickers: StickerItem[];
  catalog: ResolvedCatalog;
  stageBg: StageBg;
  selectedFormat: string;
  basketSet: Set<string>;
  autoPlayActive: boolean;
  isSmallPool: boolean;
  onToggleAutoPlay: () => void;
  onToggleAllInBasket: (ids: string[], allSelected: boolean) => void;
  onSelectChar: (charId: string) => void;
  onRefreshRandom: () => void;
}

export function AlbumHero({
  scope,
  pack,
  stickers,
  catalog,
  stageBg,
  selectedFormat,
  basketSet,
  autoPlayActive,
  isSmallPool,
  onToggleAutoPlay,
  onToggleAllInBasket,
  onSelectChar,
  onRefreshRandom,
}: AlbumHeroProps) {
  const [packZipBusy, setPackZipBusy] = useState<string | null>(null);
  const stickerIds = stickers.map((s) => s.id);
  const allInBasket =
    stickerIds.length > 0 && stickerIds.every((id) => basketSet.has(id));

  if (scope === 'pack' && pack) {
    const kindLabel = catalog.kindMap.get(pack.kind)?.label ?? pack.kind;
    const preferredZip =
      pack.pack_zip[selectedFormat] ?? Object.values(pack.pack_zip)[0];
    const preferredFmtId = preferredZip
      ? (pack.pack_zip[selectedFormat] ? selectedFormat : Object.keys(pack.pack_zip)[0])
      : selectedFormat;
    const preferredFmtLabel = preferredFmtId
      ? (catalog.formatMap.get(preferredFmtId)?.shortLabel ?? preferredFmtId)
      : 'ZIP';
    const dynamicBytes = preferredZip
      ? preferredZip.bytes
      : stickers.reduce((acc, s) => acc + (getStickerAsset(s, selectedFormat)?.bytes ?? 0), 0);

    const handleDynamicPackZip = async () => {
      if (packZipBusy || stickerIds.length === 0) return;
      setPackZipBusy(`0/${stickerIds.length}`);
      try {
        await downloadBasketZip(
          stickerIds,
          catalog,
          selectedFormat,
          pack.title,
          (done, total) => setPackZipBusy(`${done}/${total}`),
        );
      } finally {
        setPackZipBusy(null);
      }
    };

    const coverSticker =
      stickers.find((s) => s.poster_webp.path === pack.cover) ?? stickers[0];
    const heroImgHref = autoPlayActive && coverSticker
      ? catalog.assetUrl(coverSticker.wechat_gif.path)
      : catalog.assetUrl(pack.cover);

    return (
      <section class="album-hero" aria-label={`专辑：${pack.title}`}>
        <div class="album-hero-left">
          <div class={`album-hero-cover stage-${stageBg}`}>
            <img
              src={heroImgHref}
              alt={pack.title}
              width={72}
              height={72}
              loading="eager"
              decoding="async"
            />
          </div>
          <div class="album-hero-copy">
            <div class="album-hero-title-row">
              <h1 class="album-hero-title">{pack.title}</h1>
              <span class="hero-tag">{kindLabel}</span>
              <span class="hero-tag">{stickers.length} 枚</span>
            </div>
            {pack.intro && <p class="album-hero-intro">{pack.intro}</p>}
            <div class="album-hero-chars">
              {pack.characters.map((cid) => {
                const ch = catalog.charMap.get(cid);
                if (!ch) return null;
                return (
                  <button
                    key={cid}
                    type="button"
                    class="hero-char-pill"
                    onClick={() => onSelectChar(cid)}
                  >
                    <span
                      class="char-dot"
                      style={{ backgroundColor: ch.accent }}
                      aria-hidden="true"
                    />
                    <span>{ch.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div class="album-hero-actions">
          <button
            type="button"
            class={`hero-sec-btn${autoPlayActive ? ' is-live' : ''}`}
            aria-pressed={autoPlayActive}
            onClick={onToggleAutoPlay}
          >
            {autoPlayActive ? <IconPause size={13} /> : <IconPlay size={13} />}
            <span>{autoPlayActive ? '省电静帧' : '本套全员开动'}</span>
          </button>

          <button
            type="button"
            class={`hero-sec-btn${allInBasket ? ' is-active' : ''}`}
            disabled={stickerIds.length === 0}
            onClick={() => onToggleAllInBasket(stickerIds, allInBasket)}
          >
            {allInBasket ? <IconCheck size={14} /> : <IconBasket size={14} />}
            <span>
              {allInBasket
                ? '移出本套'
                : `全选本套入篮 (+${stickerIds.length})`}
            </span>
          </button>

          {preferredZip ? (
            <a
              href={catalog.assetUrl(preferredZip.path)}
              download={`${pack.title}_${preferredFmtId ?? 'pack'}.zip`}
              class="hero-primary-btn"
              data-testid="pack-zip-download"
            >
              <IconDownload size={14} />
              <span>
                整套 {preferredFmtLabel} ({formatBytes(preferredZip.bytes)})
              </span>
            </a>
          ) : (
            <button
              type="button"
              class="hero-primary-btn"
              data-testid="pack-zip-download"
              disabled={stickerIds.length === 0 || packZipBusy !== null}
              onClick={() => void handleDynamicPackZip()}
            >
              <IconDownload size={14} />
              <span>
                {packZipBusy
                  ? `打包中 ${packZipBusy}...`
                  : `整套 ${preferredFmtLabel} (${formatBytes(dynamicBytes)})`}
              </span>
            </button>
          )}
        </div>
      </section>
    );
  }

  if (scope === 'random') {
    return (
      <section class="album-hero is-compact" aria-label="手气不错">
        <div class="album-hero-copy">
          <div class="album-hero-title-row">
            <h1 class="album-hero-title">手气不错 · 随机 16 枚</h1>
            <span class="hero-tag">{stickers.length} 枚</span>
          </div>
          <p class="album-hero-intro">
            从当前筛选池随机抽取的鲜活动图组合，随时点击换一批发现好玩的反应。
          </p>
        </div>
        <div class="album-hero-actions">
          <button
            type="button"
            class={`hero-sec-btn${autoPlayActive ? ' is-live' : ''}`}
            onClick={onToggleAutoPlay}
          >
            {autoPlayActive ? <IconPause size={13} /> : <IconPlay size={13} />}
            <span>{autoPlayActive ? '省电静帧' : '全员开动'}</span>
          </button>
          <button
            type="button"
            class="hero-primary-btn"
            onClick={onRefreshRandom}
          >
            <IconRefresh size={14} />
            <span>换一批</span>
          </button>
        </div>
      </section>
    );
  }

  if (scope === 'fav') {
    return (
      <section class="album-hero is-compact" aria-label="我的收藏">
        <div class="album-hero-copy">
          <div class="album-hero-title-row">
            <h1 class="album-hero-title">我的收藏</h1>
            <span class="hero-tag">
              <IconStar size={11} filled /> {stickers.length} 枚
            </span>
          </div>
          <p class="album-hero-intro">
            星标收藏保存在本机浏览器中，跨专辑随时直取，一键打包带走。
          </p>
        </div>
        {stickers.length > 0 && (
          <div class="album-hero-actions">
            {isSmallPool && (
              <button
                type="button"
                class={`hero-sec-btn${autoPlayActive ? ' is-live' : ''}`}
                onClick={onToggleAutoPlay}
              >
                {autoPlayActive ? <IconPause size={13} /> : <IconPlay size={13} />}
                <span>{autoPlayActive ? '省电静帧' : '全员开动'}</span>
              </button>
            )}
            <button
              type="button"
              class={`hero-sec-btn${allInBasket ? ' is-active' : ''}`}
              onClick={() => onToggleAllInBasket(stickerIds, allInBasket)}
            >
              {allInBasket ? <IconCheck size={14} /> : <IconBasket size={14} />}
              <span>
                {allInBasket ? '全部移出篮' : `收藏全入篮 (+${stickerIds.length})`}
              </span>
            </button>
          </div>
        )}
      </section>
    );
  }

  return null;
}
