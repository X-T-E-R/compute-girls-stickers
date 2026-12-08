import type { ResolvedCatalog } from './catalog';
import { getStickerAsset } from './catalog';
import type { FormatMeta, PackMeta, StickerItem } from './types';

export const BASKET_WARN_BYTES = 32 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function sanitizePiece(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '')
    .trim()
    .replace(/\s+/g, '_');
  return cleaned.slice(0, 40) || fallback;
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildStickerFilename(
  sticker: StickerItem,
  pack: PackMeta | undefined,
  formatMeta: FormatMeta,
): string {
  const slug = sticker.id.split('/').pop() ?? sticker.id;
  const packTitle = sanitizePiece(pack?.title ?? sticker.packId, sticker.packId);
  const label = sanitizePiece(sticker.caption || sticker.meaning, slug);
  const shortId = sanitizePiece(slug, 'sticker');
  return `${packTitle}_${label}_${shortId}.${formatMeta.ext}`;
}

export function buildMarkdownSnippet(sticker: StickerItem, absoluteHref: string): string {
  const alt = (sticker.caption || sticker.meaning || sticker.id).replace(/[\[\]]/g, '');
  return `![${alt}](${absoluteHref})`;
}

export function buildGithubHtmlSnippet(
  sticker: StickerItem,
  absoluteHref: string,
  width = 128,
): string {
  const alt = escapeHtmlAttr(sticker.caption || sticker.meaning || sticker.id);
  const src = escapeHtmlAttr(absoluteHref);
  return `<img src="${src}" alt="${alt}" width="${width}">`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 4000);
}

export async function downloadSingleSticker(
  sticker: StickerItem,
  pack: PackMeta | undefined,
  formatMeta: FormatMeta,
  href: string,
): Promise<void> {
  const filename = buildStickerFilename(sticker, pack, formatMeta);
  const res = await fetch(href);
  if (!res.ok) {
    throw new Error(`下载失败 (${res.status})`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, filename);
}

async function renderPosterToPngBlob(posterHref: string): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('无法加载首帧图片'));
    img.src = posterHref;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 240;
  canvas.height = img.naturalHeight || 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('无法生成 PNG 数据'));
      },
      'image/png',
    );
  });
}

/**
 * Safari-safe synchronous Promise-based ClipboardItem write.
 * Passes Promise<Blob> inside the click gesture stack so WebKit activation never expires.
 */
export async function copyFirstFramePng(posterHref: string): Promise<void> {
  if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
    throw new Error('当前浏览器不支持图片剪贴板，请直接点击下载或长按图片保存');
  }
  const pngPromise = renderPosterToPngBlob(posterHref);
  const item = new window.ClipboardItem({ 'image/png': pngPromise });
  await navigator.clipboard.write([item]);
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('复制失败');
}

export interface BasketZipResult {
  bytes: number;
  count: number;
  skipped: number;
  filename: string;
}

export async function downloadBasketZip(
  stickerIds: string[],
  catalog: ResolvedCatalog,
  formatId: string,
  customPackName?: string,
  onProgress?: (done: number, total: number) => void,
): Promise<BasketZipResult> {
  const formatMeta =
    catalog.formatMap.get(formatId) ??
    catalog.availableFormats[0] ?? {
      id: 'wechat_gif',
      label: '微信 240 GIF',
      shortLabel: '微信 GIF',
      ext: 'gif',
      mime: 'image/gif',
      desc: '',
    };

  const resolved: Array<{
    sticker: StickerItem;
    pack: PackMeta | undefined;
    href: string;
    arcname: string;
  }> = [];

  const usedNames = new Set<string>();
  let skipped = 0;

  for (const id of stickerIds) {
    const sticker = catalog.stickerMap.get(id);
    if (!sticker) {
      skipped += 1;
      continue;
    }
    const asset = getStickerAsset(sticker, formatMeta.id);
    if (!asset) {
      skipped += 1;
      continue;
    }
    const pack = catalog.packMap.get(sticker.packId);
    let arcname = buildStickerFilename(sticker, pack, formatMeta);
    if (usedNames.has(arcname)) {
      const dot = arcname.lastIndexOf('.');
      const stem = dot > 0 ? arcname.slice(0, dot) : arcname;
      const ext = dot > 0 ? arcname.slice(dot) : '';
      let n = 2;
      while (usedNames.has(`${stem}_${n}${ext}`)) n += 1;
      arcname = `${stem}_${n}${ext}`;
    }
    usedNames.add(arcname);
    resolved.push({
      sticker,
      pack,
      href: catalog.assetUrl(asset.path),
      arcname,
    });
  }

  if (resolved.length === 0) {
    throw new Error(`选中的表情在「${formatMeta.shortLabel}」格式下暂无可打包文件`);
  }

  // Lazy-load client-zip ONLY on click
  const { downloadZip } = await import('client-zip');

  const files: Array<{ name: string; input: Uint8Array | string; lastModified: Date }> = [];
  const now = new Date();
  let completed = 0;

  for (const item of resolved) {
    const res = await fetch(item.href);
    if (!res.ok) {
      throw new Error(`拉取文件失败：${item.arcname} (${res.status})`);
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    files.push({ name: item.arcname, input: buf, lastModified: now });
    completed += 1;
    onProgress?.(completed, resolved.length);
  }

  const trimmedName = (customPackName ?? '').trim();
  const displayPackTitle = trimmedName || `${catalog.data.site.name}自选表情包`;

  const creditsLines = [
    `${displayPackTitle}`,
    `导出格式: ${formatMeta.label}`,
    `包含数量: ${resolved.length} 枚`,
    `来源站点: ${window.location.origin}${window.location.pathname}`,
    `开源仓库: ${catalog.data.site.repoUrl}`,
    '',
    '版权与署名说明:',
    catalog.data.site.notice,
    catalog.data.site.credits,
    '',
    '包含清单:',
    ...resolved.map((r) => `- ${r.arcname} (${r.sticker.id})`),
  ];

  files.push({
    name: 'CREDITS.txt',
    input: creditsLines.join('\n') + '\n',
    lastModified: now,
  });

  const zipBlob = await downloadZip(files).blob();
  const safeStem = trimmedName
    ? sanitizePiece(trimmedName, 'custom_stickers')
    : `${sanitizePiece(catalog.data.site.name, 'stickers')}_自选${resolved.length}枚`;
  const filename = trimmedName
    ? `${safeStem}_${resolved.length}枚_${formatMeta.id}.zip`
    : `${safeStem}_${formatMeta.id}.zip`;
  triggerBlobDownload(zipBlob, filename);

  return {
    bytes: zipBlob.size,
    count: resolved.length,
    skipped,
    filename,
  };
}
