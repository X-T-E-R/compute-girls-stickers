import { useEffect, useRef } from 'preact/hooks';
import type { ResolvedCatalog } from '../catalog';
import { getStickerAsset, getStickerFormats } from '../catalog';
import {
  buildGithubHtmlSnippet,
  buildMarkdownSnippet,
  copyFirstFramePng,
  copyText,
  downloadSingleSticker,
  formatBytes,
} from '../download';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconClose,
  IconCode,
  IconCopy,
  IconDownload,
  IconLink,
  IconPlus,
  IconStar,
} from '../icons';
import type { FormatMeta, StickerItem, ToastState } from '../types';

interface LightboxProps {
  sticker: StickerItem | null;
  list: StickerItem[];
  catalog: ResolvedCatalog;
  selectedFormat: string;
  inBasket: boolean;
  isFavorite: boolean;
  toast: ToastState | null;
  onClose: () => void;
  onNavigate: (next: StickerItem) => void;
  onToggleBasket: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onSelectPack: (packId: string) => void;
  onSelectChar: (charId: string) => void;
  onToast: (message: string, tone?: 'info' | 'warn') => void;
}

export function Lightbox({
  sticker,
  list,
  catalog,
  selectedFormat,
  inBasket,
  isFavorite,
  toast,
  onClose,
  onNavigate,
  onToggleBasket,
  onToggleFavorite,
  onSelectPack,
  onSelectChar,
  onToast,
}: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const currentIdx = sticker ? list.findIndex((s) => s.id === sticker.id) : -1;
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < list.length - 1;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (sticker) {
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [sticker]);

  useEffect(() => {
    if (!sticker) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft' && hasPrev) {
        ev.preventDefault();
        const prev = list[currentIdx - 1];
        if (prev) onNavigate(prev);
      } else if (ev.key === 'ArrowRight' && hasNext) {
        ev.preventDefault();
        const next = list[currentIdx + 1];
        if (next) onNavigate(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sticker, list, currentIdx, hasPrev, hasNext, onNavigate]);

  if (!sticker) {
    return <dialog ref={dialogRef} class="lightbox-dialog" />;
  }

  const pack = catalog.packMap.get(sticker.packId);
  // Lightbox hero uses crisp 400px hd_gif when available, falling back to 240px wechat_gif
  const heroAsset = sticker.hd_gif ?? sticker.wechat_gif;
  const heroHref = catalog.assetUrl(heroAsset.path);
  const wechatHref = catalog.assetUrl(sticker.wechat_gif.path);
  const posterHref = catalog.assetUrl(sticker.poster_webp.path);
  const formats = getStickerFormats(sticker, catalog.data.formats);
  const activeFormatAsset =
    getStickerAsset(sticker, selectedFormat) ?? sticker.wechat_gif;
  const activeDirectHref = catalog.assetUrl(activeFormatAsset.path);

  const primaryTitle = sticker.caption || sticker.meaning || sticker.id;
  const showMeaningSub =
    Boolean(sticker.meaning) && sticker.meaning !== sticker.caption;

  const handleDownload = async (meta: FormatMeta, path: string) => {
    try {
      await downloadSingleSticker(sticker, pack, meta, catalog.assetUrl(path));
      onToast(`已开始下载 ${meta.shortLabel}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '下载失败', 'warn');
    }
  };

  const handleCopyPng = () => {
    // Synchronous inside click stack for Safari ClipboardItem activation
    void copyFirstFramePng(posterHref).then(
      () => {
        onToast('已复制首帧静图 PNG；保留动效请点下载或长按原图保存');
      },
      (err) => {
        onToast(
          err instanceof Error
            ? err.message
            : '剪贴板写入失败，请点下载或长按保存',
          'warn',
        );
      },
    );
  };

  const handleCopyLink = async () => {
    try {
      await copyText(activeDirectHref);
      onToast('已复制动图直链');
    } catch {
      onToast('复制直链失败，请手动右键复制链接', 'warn');
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      await copyText(buildMarkdownSnippet(sticker, activeDirectHref));
      onToast('已复制 Markdown 图片代码');
    } catch {
      onToast('复制 Markdown 失败', 'warn');
    }
  };

  const handleCopyGithubHtml = async () => {
    try {
      await copyText(buildGithubHtmlSnippet(sticker, wechatHref, 128));
      onToast('已复制 GitHub 128px 缩略图 HTML');
    } catch {
      onToast('复制 GitHub 缩略图代码失败', 'warn');
    }
  };

  const handleBackdropClick = (ev: MouseEvent) => {
    if (ev.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      class="lightbox-dialog"
      aria-label={`表情详情：${primaryTitle}`}
      onCancel={(ev) => {
        ev.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          data-testid="dialog-toast"
          class={`toast-pill is-in-dialog${toast.tone === 'warn' ? ' is-warn' : ''}`}
        >
          {toast.message}
        </div>
      )}
      <div class="lightbox-shell">
        <div class="lightbox-head">
          <div class="lightbox-nav-meta">
            <button
              type="button"
              class="icon-btn"
              disabled={!hasPrev}
              aria-label="上一枚表情"
              title="上一枚 (←)"
              onClick={() => {
                const prev = list[currentIdx - 1];
                if (prev) onNavigate(prev);
              }}
            >
              <IconArrowLeft size={16} />
            </button>
            <span class="lightbox-counter">
              {currentIdx >= 0 ? `${currentIdx + 1} / ${list.length}` : ''}
            </span>
            <button
              type="button"
              class="icon-btn"
              disabled={!hasNext}
              aria-label="下一枚表情"
              title="下一枚 (→)"
              onClick={() => {
                const next = list[currentIdx + 1];
                if (next) onNavigate(next);
              }}
            >
              <IconArrowRight size={16} />
            </button>
            {sticker.hd_gif && (
              <span class="lightbox-res-pill">400px 高清预览</span>
            )}
          </div>
          <button
            type="button"
            class="icon-btn"
            aria-label="关闭详情"
            title="关闭 (Esc)"
            onClick={onClose}
          >
            <IconClose size={17} />
          </button>
        </div>

        <div class="lightbox-body">
          <div class="lightbox-visual">
            <div class="lightbox-hero-stage stage-light">
              <img
                src={heroHref}
                alt={primaryTitle}
                width={260}
                height={260}
                class="lightbox-hero-img"
              />
            </div>
            <p class="lightbox-touch-tip">
              手机微信 / Safari 长按上方原图可直接保存或发给朋友（保留动效）
            </p>

            <div class="wechat-dual-preview" aria-label="微信 112px 真实聊天尺寸双底预览">
              <div class="wechat-swatch swatch-light">
                <span class="swatch-label">微信浅色 · 112px</span>
                <div class="swatch-frame">
                  <img
                    src={wechatHref}
                    alt={`${primaryTitle} 微信浅色预览`}
                    width={112}
                    height={112}
                  />
                </div>
              </div>
              <div class="wechat-swatch swatch-dark">
                <span class="swatch-label">微信深色 · 112px</span>
                <div class="swatch-frame">
                  <img
                    src={wechatHref}
                    alt={`${primaryTitle} 微信深色预览`}
                    width={112}
                    height={112}
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="lightbox-info">
            <div class="lightbox-title-block">
              <h2 class="lightbox-title">{primaryTitle}</h2>
              {showMeaningSub && (
                <p class="lightbox-meaning">含义：{sticker.meaning}</p>
              )}
            </div>

            <div class="lightbox-meta-chips">
              {pack && (
                <button
                  type="button"
                  class="meta-link-chip"
                  onClick={() => {
                    onSelectPack(pack.id);
                    onClose();
                  }}
                >
                  专辑：{pack.title}
                </button>
              )}
              {sticker.characters.map((cid) => {
                const ch = catalog.charMap.get(cid);
                if (!ch) return null;
                return (
                  <button
                    key={cid}
                    type="button"
                    class="meta-link-chip"
                    onClick={() => {
                      onSelectChar(cid);
                      onClose();
                    }}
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
              {!sticker.hasText && <span class="meta-static-chip">无字纯动作</span>}
              {sticker.tags.map((tag) => (
                <span key={tag} class="meta-static-chip">
                  {tag}
                </span>
              ))}
            </div>

            <div class="lightbox-downloads">
              <div class="lightbox-section-label">下载原动图</div>
              <div class="dl-btn-stack">
                {formats.map(({ meta, asset }, idx) => (
                  <button
                    key={meta.id}
                    type="button"
                    class={`dl-format-btn${meta.id === selectedFormat || (idx === 0 && !formats.some((f) => f.meta.id === selectedFormat)) ? ' is-primary' : ''}`}
                    onClick={() => void handleDownload(meta, asset.path)}
                  >
                    <span class="dl-format-main">
                      <IconDownload size={15} />
                      <span>{meta.label}</span>
                    </span>
                    <span class="dl-format-size">{formatBytes(asset.bytes)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div class="lightbox-secondary-group">
              <div class="lightbox-section-label">快捷复制与收藏</div>
              <div class="lightbox-secondary-actions">
                <button
                  type="button"
                  class="secondary-btn"
                  onClick={handleCopyPng}
                >
                  <IconCopy size={14} />
                  <span>复制首帧 PNG</span>
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  onClick={() => void handleCopyLink()}
                >
                  <IconLink size={14} />
                  <span>复制直链</span>
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  onClick={() => void handleCopyMarkdown()}
                >
                  <IconCode size={14} />
                  <span>复制 Markdown</span>
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  data-testid="copy-gh-128"
                  onClick={() => void handleCopyGithubHtml()}
                >
                  <IconCode size={14} />
                  <span>复制 GitHub 128px 缩略图</span>
                </button>
                <button
                  type="button"
                  class={`secondary-btn${isFavorite ? ' is-fav' : ''}`}
                  onClick={() => onToggleFavorite(sticker.id)}
                >
                  <IconStar size={14} filled={isFavorite} />
                  <span>{isFavorite ? '已收藏' : '收藏标星'}</span>
                </button>
                <button
                  type="button"
                  class={`secondary-btn${inBasket ? ' is-active' : ''}`}
                  onClick={() => onToggleBasket(sticker.id)}
                >
                  {inBasket ? <IconCheck size={14} /> : <IconPlus size={14} />}
                  <span>{inBasket ? '已在表情篮' : '加入表情篮'}</span>
                </button>
              </div>
            </div>

            <div class="lightbox-credit">
              <div>{sticker.credit || pack?.credit || catalog.data.site.credits}</div>
              {sticker.characters.map((cid) => {
                const ch = catalog.charMap.get(cid);
                if (!ch?.originCredit) return null;
                return (
                  <div key={cid} class="lightbox-origin-credit">
                    {ch.name}：{ch.originCredit}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
