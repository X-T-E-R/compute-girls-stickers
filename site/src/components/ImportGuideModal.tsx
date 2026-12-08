import { useEffect, useRef } from 'preact/hooks';
import { IconClose } from '../icons';
import type { ToastState } from '../types';

interface ImportGuideModalProps {
  open: boolean;
  catalogHref: string;
  toast: ToastState | null;
  onClose: () => void;
}

export function ImportGuideModal({ open, catalogHref, toast, onClose }: ImportGuideModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  if (!open) {
    return <dialog ref={dialogRef} class="guide-dialog" />;
  }

  return (
    <dialog
      ref={dialogRef}
      class="guide-dialog"
      aria-label="多端导入与快捷键指南"
      onCancel={(ev) => {
        ev.preventDefault();
        onClose();
      }}
      onClick={(ev) => {
        if (ev.target === dialogRef.current) onClose();
      }}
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
      <div class="guide-shell">
        <header class="guide-head">
          <h2>多端导入规范与快捷键</h2>
          <button
            type="button"
            class="icon-btn"
            aria-label="关闭指南"
            onClick={onClose}
          >
            <IconClose size={17} />
          </button>
        </header>

        <div class="guide-body">
          <section class="guide-block">
            <h3>微信个人自定义表情（上限 ≤ 1 MB）</h3>
            <ol>
              <li>
                <strong>推荐格式</strong>：选用「微信 240 GIF」（实测均重约 280 KB、峰值 ~416 KB，稳过个人自定义表情 1 MB 上限）。
              </li>
              <li>
                <strong>手机添加</strong>：点开大图后<strong>长按原图保存</strong>，在微信任意聊天框打开表情收藏面板 → 点击「+」导入。
              </li>
              <li>
                <strong>电脑批量添加</strong>：在专辑顶部点「整套下载 ZIP」或用自选篮打包，解压后拖入微信文件传输助手，右键逐个添加为表情。
              </li>
              <li>
                <strong>边界说明</strong>：本馆 240 GIF 面向<strong>个人聊天添加</strong>；微信表情开放平台商店投稿（2024 年 5 月后卡通类审稿上限收紧为 100 KB）需另行抽帧压缩，不可直接提审。
              </li>
            </ol>
          </section>

          <section class="guide-block">
            <h3>飞书企业 / 个人表情（400×400 ≤ 800 KB）</h3>
            <ol>
              <li>
                <strong>推荐格式</strong>：直接选择「高清 400 GIF」（400×400 透明循环，实测 ≤ 781 KB），与飞书官方自定义表情尺寸与体积上限完美契合，可直接上传无需二次缩放。
              </li>
              <li>
                <strong>QQ / Discord</strong>：同样推荐「高清 400 GIF」上传，或在卡片上直接点击 <code>MD</code> / 详情内「复制直链」粘贴分享。
              </li>
            </ol>
          </section>

          <section class="guide-block">
            <h3>Telegram 动态贴纸包（512px WebM）</h3>
            <ol>
              <li>
                切换到「TG 512 WebM」下载单张或整套预构建 ZIP（VP9 Alpha 透明视频贴纸，体积约 215 KB/枚）。
              </li>
              <li>
                在 Telegram 联系官方机器人 <code>@Stickers</code>，发送 <code>/newvideo</code> 按提示上传 <code>.webm</code> 即可发布。
              </li>
            </ol>
          </section>

          <section class="guide-block">
            <h3>剪贴板边界与 GitHub / 开放 API</h3>
            <ol>
              <li>
                <strong>剪贴板边界</strong>：现代浏览器标准剪贴板仅允许写入 <code>image/png</code> 首帧静图；如需完整动效请点「下载」或手机长按原图保存。
              </li>
              <li>
                <strong>GitHub PR / Issue</strong>：详情弹窗提供「复制 GitHub 128px 缩略图」（<code>&lt;img width="128"&gt;</code>），避免原图撑爆评论区。
              </li>
              <li>
                <strong>开放数据接口</strong>：全站数据通过 CORS 开放的{' '}
                <a href={catalogHref} target="_blank" rel="noopener noreferrer">
                  <code>catalog.json</code>
                </a>{' '}
                提供，可直接接入机器人、Raycast 或社区插件。
              </li>
            </ol>
          </section>

          <section class="guide-block">
            <h3>键盘效率流</h3>
            <div class="shortcut-grid">
              <div>
                <kbd>/</kbd> 或 <kbd>Ctrl/⌘ K</kbd>
                <span>聚焦搜索（支持中文、拼音全拼/首字母）</span>
              </div>
              <div>
                <kbd>↑</kbd> / <kbd>↓</kbd>（或 <kbd>Alt+↑/↓</kbd>）
                <span>快速切换上一套 / 下一套专辑</span>
              </div>
              <div>
                <kbd>[</kbd>
                <span>折叠 / 展开左侧专辑栏</span>
              </div>
              <div>
                <kbd>←</kbd> / <kbd>→</kbd>
                <span>详情弹窗内切换上一枚 / 下一枚</span>
              </div>
              <div>
                <kbd>Esc</kbd>
                <span>关闭弹窗或移动抽屉</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </dialog>
  );
}
