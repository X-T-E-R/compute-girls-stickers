import { useEffect, useRef, useState } from 'preact/hooks';
import { animPool } from '../animPool';
import type { ResolvedCatalog } from '../catalog';
import { getStickerAsset } from '../catalog';
import { IconCheck, IconDownload, IconPlus, IconStar } from '../icons';
import type { StageBg, StickerItem } from '../types';

interface StickerCardProps {
  sticker: StickerItem;
  catalog: ResolvedCatalog;
  stageBg: StageBg;
  selectedFormat: string;
  multiSelect: boolean;
  inBasket: boolean;
  isFavorite: boolean;
  eager: boolean;
  onOpen: (sticker: StickerItem) => void;
  onToggleBasket: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onQuickDownload: (sticker: StickerItem) => void;
  onQuickCopyPng: (sticker: StickerItem) => void;
  onQuickCopyMd: (sticker: StickerItem) => void;
}

export function StickerCard({
  sticker,
  catalog,
  stageBg,
  selectedFormat,
  multiSelect,
  inBasket,
  isFavorite,
  eager,
  onOpen,
  onToggleBasket,
  onToggleFavorite,
  onQuickDownload,
  onQuickCopyPng,
  onQuickCopyMd,
}: StickerCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const [animating, setAnimating] = useState(false);

  const posterHref = catalog.assetUrl(sticker.poster_webp.path);
  // Grid strictly uses 240px wechat_gif (NEVER 400px hd_gif) to preserve memory budget
  const animHref = catalog.assetUrl(sticker.wechat_gif.path);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    return animPool.register(sticker.id, el, animHref, setAnimating);
  }, [sticker.id, animHref]);

  const primaryLabel = sticker.caption || sticker.meaning || sticker.id;
  const secondaryMeaning =
    sticker.caption && sticker.meaning && sticker.caption !== sticker.meaning
      ? sticker.meaning
      : '';
  const firstChar = sticker.characters[0]
    ? catalog.charMap.get(sticker.characters[0])
    : undefined;
  const extraCharCount = Math.max(0, sticker.characters.length - 1);

  const activeAsset =
    getStickerAsset(sticker, selectedFormat) ?? sticker.wechat_gif;
  const activeFmtMeta =
    catalog.formatMap.get(selectedFormat) ?? catalog.availableFormats[0];

  const handleCardClick = () => {
    if (multiSelect) {
      onToggleBasket(sticker.id);
    } else {
      onOpen(sticker);
    }
  };

  const handleKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      handleCardClick();
    }
  };

  return (
    <article
      ref={cardRef}
      class={`sticker-card${inBasket ? ' is-selected' : ''}${multiSelect ? ' is-multi' : ''}${animating ? ' is-animating' : ''}`}
      data-sticker-id={sticker.id}
      tabIndex={0}
      role="button"
      aria-pressed={multiSelect ? inBasket : undefined}
      aria-label={`${primaryLabel}${firstChar ? ` · ${firstChar.name}` : ''}`}
      onClick={handleCardClick}
      onKeyDown={handleKeyDown}
      onPointerEnter={() => animPool.requestManual(sticker.id)}
      onPointerLeave={() => animPool.clearManual(sticker.id)}
      onFocus={() => animPool.requestManual(sticker.id)}
      onBlur={() => animPool.clearManual(sticker.id)}
    >
      <div class={`sticker-stage stage-${stageBg}`}>
        <img
          src={animating ? animHref : posterHref}
          alt={primaryLabel}
          width={240}
          height={240}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          class="sticker-img"
        />

        {(multiSelect || inBasket) && (
          <span
            class={`card-select-mark${inBasket ? ' is-checked' : ''}`}
            aria-hidden="true"
          >
            {inBasket ? <IconCheck size={12} /> : null}
          </span>
        )}

        <div class="card-corner-right" onClick={(ev) => ev.stopPropagation()}>
          <button
            type="button"
            class={`card-fav-btn${isFavorite ? ' is-fav' : ''}`}
            aria-label={isFavorite ? `取消收藏 ${primaryLabel}` : `收藏 ${primaryLabel}`}
            aria-pressed={isFavorite}
            title={isFavorite ? '移出我的收藏' : '加入我的收藏'}
            onClick={(ev) => {
              ev.stopPropagation();
              onToggleFavorite(sticker.id);
            }}
          >
            <IconStar size={13} filled={isFavorite} />
          </button>
          <span
            class={`card-live-dot${animating ? ' is-live' : ''}`}
            title={animating ? '正在播放动图' : '悬停播放动图'}
            aria-hidden="true"
          >
            GIF
          </span>
        </div>

        {!multiSelect && (
          <div class="card-quick-bar" onClick={(ev) => ev.stopPropagation()}>
            <button
              type="button"
              class="card-quick-btn is-primary-act"
              title={`下载 ${activeFmtMeta?.shortLabel ?? 'GIF'} (${Math.round(activeAsset.bytes / 1024)} KB)`}
              aria-label={`下载 ${primaryLabel}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onQuickDownload(sticker);
              }}
            >
              <IconDownload size={12} />
              <span class="quick-btn-label">下载</span>
            </button>
            <button
              type="button"
              class="card-quick-btn"
              title="复制首帧静图 PNG"
              aria-label={`复制首帧 PNG ${primaryLabel}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onQuickCopyPng(sticker);
              }}
            >
              <span>PNG</span>
            </button>
            <button
              type="button"
              class="card-quick-btn"
              title="复制 Markdown 图片语法"
              aria-label={`复制 Markdown ${primaryLabel}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onQuickCopyMd(sticker);
              }}
            >
              <span>MD</span>
            </button>
            <button
              type="button"
              class={`card-quick-btn${inBasket ? ' is-in-basket' : ''}`}
              title={inBasket ? '移出表情篮' : '加入自选表情篮'}
              aria-label={inBasket ? `移出表情篮 ${primaryLabel}` : `加入表情篮 ${primaryLabel}`}
              onClick={(ev) => {
                ev.stopPropagation();
                onToggleBasket(sticker.id);
              }}
            >
              {inBasket ? <IconCheck size={12} /> : <IconPlus size={12} />}
              <span class="quick-btn-label">{inBasket ? '已选' : '进篮'}</span>
            </button>
          </div>
        )}
      </div>

      <div class="card-foot">
        <div class="card-title-row">
          <span class="card-caption" title={primaryLabel}>
            {primaryLabel}
          </span>
          {!sticker.hasText && <span class="card-notext-badge">无字</span>}
        </div>
        <div class="card-sub-row">
          {firstChar ? (
            <span class="card-char-chip">
              <span
                class="char-dot"
                style={{ backgroundColor: firstChar.accent }}
                aria-hidden="true"
              />
              <span>
                {firstChar.name}
                {extraCharCount > 0 ? ` +${extraCharCount}` : ''}
              </span>
            </span>
          ) : (
            <span class="card-sub-text">{secondaryMeaning || sticker.packId}</span>
          )}
          {secondaryMeaning && firstChar && (
            <span class="card-sub-text" title={secondaryMeaning}>
              {secondaryMeaning}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
