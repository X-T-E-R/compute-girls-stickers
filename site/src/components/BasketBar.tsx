import { useState } from 'preact/hooks';
import type { ResolvedCatalog } from '../catalog';
import { getStickerAsset } from '../catalog';
import {
  BASKET_WARN_BYTES,
  copyText,
  downloadBasketZip,
  formatBytes,
} from '../download';
import { IconBasket, IconDownload, IconShare, IconTrash } from '../icons';
import { buildBasketShareUrl } from '../state';

interface BasketBarProps {
  basketIds: string[];
  multiSelect: boolean;
  selectedFormat: string;
  catalog: ResolvedCatalog;
  onChangeFormat: (fmt: string) => void;
  onClear: () => void;
  onExitMultiSelect: () => void;
  onToast: (msg: string, tone?: 'info' | 'warn') => void;
}

export function BasketBar({
  basketIds,
  multiSelect,
  selectedFormat,
  catalog,
  onChangeFormat,
  onClear,
  onExitMultiSelect,
  onToast,
}: BasketBarProps) {
  const [packing, setPacking] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [customName, setCustomName] = useState('');

  if (!multiSelect && basketIds.length === 0) {
    return null;
  }

  let totalBytes = 0;
  let availableCount = 0;
  for (const id of basketIds) {
    const st = catalog.stickerMap.get(id);
    if (!st) continue;
    const asset = getStickerAsset(st, selectedFormat);
    if (asset) {
      totalBytes += asset.bytes;
      availableCount += 1;
    }
  }

  const exceedsBudget = totalBytes > BASKET_WARN_BYTES;

  const handlePack = async () => {
    if (packing || basketIds.length === 0) return;
    setPacking(true);
    setProgressText(`0 / ${availableCount}`);
    try {
      const result = await downloadBasketZip(
        basketIds,
        catalog,
        selectedFormat,
        customName,
        (done, total) => setProgressText(`${done} / ${total}`),
      );
      const skipNote = result.skipped > 0 ? `（跳过 ${result.skipped} 枚无该格式）` : '';
      onToast(
        `已打包 ${result.count} 枚（${formatBytes(result.bytes)}）${skipNote}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : '打包 ZIP 失败', 'warn');
    } finally {
      setPacking(false);
      setProgressText('');
    }
  };

  const handleShare = async () => {
    if (basketIds.length === 0) return;
    try {
      const shareUrl = buildBasketShareUrl(basketIds);
      await copyText(shareUrl);
      onToast(`已复制 ${basketIds.length} 枚自选表情篮分享链接`);
    } catch {
      onToast('复制分享链接失败', 'warn');
    }
  };

  return (
    <aside class="basket-bar" aria-label="自选表情篮">
      <div class="basket-inner">
        <div class="basket-summary">
          <span class="basket-icon-badge" aria-hidden="true">
            <IconBasket size={15} />
          </span>
          <div class="basket-meta">
            <strong>
              {basketIds.length > 0
                ? `已选 ${basketIds.length} 枚`
                : '多选模式：点击任意卡片加入表情篮'}
            </strong>
            {basketIds.length > 0 && (
              <span class="basket-size">
                预计 {formatBytes(totalBytes)}
                {availableCount < basketIds.length
                  ? `（仅 ${availableCount} 枚含此格式）`
                  : ''}
              </span>
            )}
          </div>
          {exceedsBudget && (
            <span class="basket-warn-pill">
              超过 32 MB，建议分批打包或直接下载整套预构建 ZIP
            </span>
          )}
        </div>

        <div class="basket-actions">
          {basketIds.length > 0 && (
            <input
              type="text"
              class="basket-name-input"
              value={customName}
              maxLength={32}
              placeholder="自定义包名（可选）"
              aria-label="自定义 ZIP 包名"
              onInput={(ev) => setCustomName((ev.target as HTMLInputElement).value)}
            />
          )}

          <select
            class="basket-fmt-select"
            aria-label="打包格式"
            value={selectedFormat}
            onChange={(ev) => onChangeFormat((ev.target as HTMLSelectElement).value)}
          >
            {catalog.availableFormats.map((f) => (
              <option key={f.id} value={f.id}>
                {f.shortLabel}
              </option>
            ))}
          </select>

          {basketIds.length > 0 && (
            <>
              <button
                type="button"
                class="basket-ghost-btn"
                title="复制 #bag 分享链接"
                onClick={() => void handleShare()}
              >
                <IconShare size={14} />
                <span>分享</span>
              </button>
              <button
                type="button"
                class="basket-ghost-btn"
                title="清空表情篮"
                onClick={onClear}
              >
                <IconTrash size={14} />
                <span>清空</span>
              </button>
            </>
          )}

          {multiSelect && (
            <button
              type="button"
              class="basket-ghost-btn"
              onClick={onExitMultiSelect}
            >
              完成选择
            </button>
          )}

          <button
            type="button"
            class="basket-primary-btn"
            disabled={packing || availableCount === 0}
            onClick={() => void handlePack()}
          >
            <IconDownload size={14} />
            <span>
              {packing ? `打包中 ${progressText}` : '打包下载 ZIP'}
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
