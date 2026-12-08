#!/usr/bin/env python3
"""
Real Chromium E2E DoFC verification for AI-Girl Animated Sticker Gallery v2.2:
- Checks bundle hygiene (0 hardcoded character/pack IDs, 0 UI emoji)
- Serves built site/dist/ at BOTH root `/` and subpath `/compute-girls-stickers/`
- Verifies Desktop 1440px default 6-col grid geometry, column slider + 4/6/8 presets + persistence,
  top multi-select character picker (always visible above fold, ?chars= sync + ?char= legacy compat),
  zero-hardcode character-first grouped album sorting,
  single-pack auto-play (F1 80ms slow server 16/16 + <=5 concurrency), Favorites persistence,
  Random 16, pinyin search, dark stage + custom-named client-zip archive,
  upgraded hd_gif Lightbox + GitHub 128px copy + top-layer <dialog> toast,
  1280x720 laptop sidebar scroll safety (>=200px album scroll + visible char picker),
  mobile 390px 2-col big cards + slide-over drawer + 0px horizontal overflow,
  and Zero-Hardcode Swap Test with synthetic `测试猫娘` catalog
- Captures @2x screenshots in review/
"""

from __future__ import annotations

import http.server
import json
import re
import shutil
import sys
import tempfile
import threading
import time
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_ROOT / "site" / "dist"
REVIEW_DIR = REPO_ROOT / "review"


def assert_bundle_hygiene() -> None:
    for js in (DIST_DIR / "assets").glob("*.js"):
        text = js.read_text(encoding="utf-8")
        for forbidden in [
            "feiyuniang",
            "claude_girl",
            "hajimi_gemini",
            "gpt_dragon",
            "yellow_frog",
            "克劳德娘",
            "肥鱼娘",
            "哈基米娘",
            "小龙娘",
            "FY-V1",
            "CL-V1",
        ]:
            assert forbidden not in text, f"Hardcoded string {forbidden} found in {js.name}!"
        emojis = re.findall(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", text)
        assert not emojis, f"UI Emoji found in {js.name}: {emojis}"


def build_swap_test_dir(tmp_root: Path) -> Path:
    """Create a temp copy of dist/ with a brand-new synthetic catalog.json (no rebuild!)."""
    swap_dir = tmp_root / "swap_dist"
    shutil.copytree(DIST_DIR / "assets", swap_dir / "assets")
    shutil.copy2(DIST_DIR / "index.html", swap_dir / "index.html")

    orig_cat = json.loads((DIST_DIR / "data" / "catalog.json").read_text(encoding="utf-8"))
    sample_stickers = orig_cat["stickers"][:3]

    (swap_dir / "media" / "posters" / "CAT-V1").mkdir(parents=True, exist_ok=True)
    (swap_dir / "media" / "wechat" / "CAT-V1").mkdir(parents=True, exist_ok=True)
    (swap_dir / "media" / "hd" / "CAT-V1").mkdir(parents=True, exist_ok=True)
    (swap_dir / "media" / "packs").mkdir(parents=True, exist_ok=True)

    synth_stickers = []
    zip_files = []
    labels = [("喵呜测试", "打招呼"), ("热插拔成功", "零硬编码"), ("", "无字卖萌")]

    for idx, src_st in enumerate(sample_stickers):
        slug = f"0{idx + 1}_cat_test"
        poster_src = DIST_DIR / "media" / src_st["poster_webp"]["path"]
        wechat_src = DIST_DIR / "media" / src_st["wechat_gif"]["path"]
        hd_src = DIST_DIR / "media" / src_st["hd_gif"]["path"]

        poster_rel = f"posters/CAT-V1/{slug}.webp"
        wechat_rel = f"wechat/CAT-V1/{slug}.gif"
        hd_rel = f"hd/CAT-V1/{slug}.gif"

        shutil.copy2(poster_src, swap_dir / "media" / poster_rel)
        shutil.copy2(wechat_src, swap_dir / "media" / wechat_rel)
        shutil.copy2(hd_src, swap_dir / "media" / hd_rel)
        zip_files.append((f"{slug}.gif", swap_dir / "media" / wechat_rel))

        cap, mean = labels[idx]
        synth_stickers.append(
            {
                "id": f"CAT-V1/{slug}",
                "packId": "CAT-V1",
                "characters": ["test_catgirl"],
                "caption": cap,
                "meaning": mean,
                "hasText": bool(cap),
                "tags": ["测试"],
                "py": f"ceshimaoniang csmn {slug}",
                "poster_webp": {"path": poster_rel, "bytes": (swap_dir / "media" / poster_rel).stat().st_size},
                "wechat_gif": {"path": wechat_rel, "bytes": (swap_dir / "media" / wechat_rel).stat().st_size},
                "hd_gif": {"path": hd_rel, "bytes": (swap_dir / "media" / hd_rel).stat().st_size},
                "credit": "Synthetic Swap Test Asset",
            }
        )

    pack_zip_rel = "packs/CAT-V1_wechat.zip"
    with zipfile.ZipFile(swap_dir / "media" / pack_zip_rel, "w", compression=zipfile.ZIP_STORED) as zf:
        for arc, fp in zip_files:
            zf.writestr(arc, fp.read_bytes())
        zf.writestr("CREDITS.txt", "Synthetic Swap Test\n")

    synth_catalog = {
        "schemaVersion": 1,
        "generatedAt": "2026-12-08T00:00:00Z",
        "mediaBaseUrl": "../media/",
        "site": {
            "name": "猫娘热插拔验证馆",
            "subtitle": "零重编动态切换测试",
            "repoUrl": "https://example.invalid/swap-test",
            "accent": "#0F766E",
            "notice": "这是合成热插拔测试页脚声明，用于验证零硬编码。",
            "license": {"code": "MIT", "art": "CC0-1.0", "artUrl": ""},
            "credits": "Swap Test Credits",
        },
        "kinds": [{"id": "solo", "label": "单人"}],
        "formats": [
            {"id": "wechat_gif", "label": "微信 240 GIF", "shortLabel": "微信 GIF", "ext": "gif", "mime": "image/gif", "desc": ""},
            {"id": "hd_gif", "label": "高清 400 GIF", "shortLabel": "高清 GIF", "ext": "gif", "mime": "image/gif", "desc": ""},
            {"id": "tg_webm", "label": "TG 512 WebM", "shortLabel": "TG WebM", "ext": "webm", "mime": "video/webm", "desc": ""},
        ],
        "characters": [
            {
                "id": "test_catgirl",
                "name": "测试猫娘",
                "aliases": ["热插拔猫娘"],
                "py": "ceshimaoniang csmn",
                "accent": "#0F766E",
                "avatar": synth_stickers[0]["poster_webp"]["path"],
                "originCredit": "热插拔测试角色",
            }
        ],
        "packs": [
            {
                "id": "CAT-V1",
                "title": "猫娘首测辑",
                "intro": "3 枚热插拔验证表情（故意不含 tg_webm）。",
                "kind": "solo",
                "characters": ["test_catgirl"],
                "cover": synth_stickers[0]["poster_webp"]["path"],
                "py": "maoniangshouceji mnscj",
                "pack_zip": {
                    "wechat_gif": {
                        "path": pack_zip_rel,
                        "bytes": (swap_dir / "media" / pack_zip_rel).stat().st_size,
                    }
                },
                "credit": "Swap Test Pack Credit",
            }
        ],
        "stickers": synth_stickers,
    }

    (swap_dir / "data").mkdir(parents=True, exist_ok=True)
    (swap_dir / "data" / "catalog.json").write_text(
        json.dumps(synth_catalog, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return swap_dir


class MultiMountHandler(http.server.SimpleHTTPRequestHandler):
    mounts: dict[str, Path] = {}
    slow_lock = threading.Lock()
    slow_in_flight = 0
    slow_max_concurrent = 0
    slow_total = 0

    def do_GET(self) -> None:
        clean = self.path.split("?", 1)[0]
        if clean.startswith("/slow-f1/media/wechat/GD-V1/") and clean.endswith(".gif"):
            with self.slow_lock:
                MultiMountHandler.slow_in_flight += 1
                MultiMountHandler.slow_total += 1
                if MultiMountHandler.slow_in_flight > MultiMountHandler.slow_max_concurrent:
                    MultiMountHandler.slow_max_concurrent = MultiMountHandler.slow_in_flight
            try:
                time.sleep(0.08)
                super().do_GET()
            finally:
                with self.slow_lock:
                    MultiMountHandler.slow_in_flight -= 1
            return
        super().do_GET()

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        for prefix, root_dir in self.mounts.items():
            if prefix != "/" and (clean == prefix.rstrip("/") or clean.startswith(prefix)):
                rel = clean[len(prefix):] if clean.startswith(prefix) else ""
                target = root_dir / rel.lstrip("/")
                if target.is_dir():
                    target = target / "index.html"
                return str(target)
        root_dir = self.mounts["/"]
        target = root_dir / clean.lstrip("/")
        if target.is_dir():
            target = target / "index.html"
        return str(target)

    def log_message(self, format: str, *args: object) -> None:
        return


def start_server(swap_dir: Path) -> tuple[http.server.ThreadingHTTPServer, int]:
    class Handler(MultiMountHandler):
        mounts = {
            "/compute-girls-stickers/": DIST_DIR,
            "/slow-f1/": DIST_DIR,
            "/swap-test/": swap_dir,
            "/": DIST_DIR,
        }

    class QuietThreadingServer(http.server.ThreadingHTTPServer):
        allow_reuse_address = True
        daemon_threads = True

        def handle_error(self, request, client_address) -> None:
            return

    httpd = QuietThreadingServer(("127.0.0.1", 0), Handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def assert_images_loaded(page) -> int:
    stats = page.evaluate(
        """() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          const inViewport = imgs.filter(i => {
            if (i.offsetParent === null) return false;
            const r = i.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
          });
          const broken = inViewport.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src);
          return { total: imgs.length, visible: inViewport.length, broken };
        }"""
    )
    assert not stats["broken"], f"Broken in-viewport images: {stats['broken'][:5]}"
    assert stats["visible"] > 0, "Expected at least 1 visible image in viewport"
    return int(stats["visible"])


def main() -> int:
    assert_bundle_hygiene()
    REVIEW_DIR.mkdir(parents=True, exist_ok=True)
    tmp_dir = Path(tempfile.mkdtemp(prefix="sticker_v2_dofc_"))
    swap_dir = build_swap_test_dir(tmp_dir)
    httpd, port = start_server(swap_dir)
    base = f"http://127.0.0.1:{port}"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # 1. Desktop 1440x900 @2x — Default 6-Col Landing + Visible Char Multi-Select + Character-Grouped Sidebar
            ctx = browser.new_context(
                viewport={"width": 1440, "height": 900},
                device_scale_factor=2,
                accept_downloads=True,
                permissions=["clipboard-read", "clipboard-write"],
            )
            page = ctx.new_page()
            console_errors: list[str] = []
            failed_reqs: list[str] = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: console_errors.append(str(e)))
            page.on("response", lambda r: failed_reqs.append(f"{r.status} {r.url}") if r.status >= 400 else None)

            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            # Allow progressive 4-card batch auto-play to upgrade visible cards
            page.wait_for_timeout(700)

            cat_doc = json.loads((DIST_DIR / "data" / "catalog.json").read_text(encoding="utf-8"))
            expected_stats = f"{len(cat_doc['packs'])} 套 · {len(cat_doc['stickers'])} 枚 · {len(cat_doc['characters'])} 位角色"
            stats_text = page.locator('[data-testid="catalog-stats"]').inner_text()
            assert stats_text == expected_stats, f"Unexpected stats: {stats_text!r} != {expected_stats!r}"

            landing_cards = page.locator('[data-testid="sticker-grid"] .sticker-card').count()
            assert landing_cards == 16, f"Expected default landing pack (16 stickers), got {landing_cards}"

            geom = page.evaluate(
                """() => {
                  const sb = document.querySelector('.app-sidebar').getBoundingClientRect();
                  const sbTop = document.querySelector('.sidebar-top');
                  const sbTopRect = sbTop.getBoundingClientRect();
                  const charBox = document.querySelector('[data-testid="char-selector"]').getBoundingClientRect();
                  const charChips = Array.from(document.querySelectorAll('[data-testid="char-selector"] .sb-char-chip'));
                  const allCharsVisible = charChips.length > 0 && charChips.every(el => {
                    const r = el.getBoundingClientRect();
                    return r.width > 30 && r.height > 24 && r.top >= sbTopRect.top - 1 && r.bottom <= sbTopRect.bottom + 1 && r.bottom <= window.innerHeight;
                  });
                  const cards = Array.from(document.querySelectorAll('.sticker-card'));
                  const firstTop = cards[0].getBoundingClientRect().top;
                  const row1Count = cards.filter(c => Math.abs(c.getBoundingClientRect().top - firstTop) < 4).length;
                  const card = cards[0].getBoundingClientRect();
                  const img = document.querySelector('.sticker-card .sticker-img').getBoundingClientRect();
                  const gifs = Array.from(document.querySelectorAll('.sticker-card .sticker-img')).filter(i => i.src.endsWith('.gif')).length;
                  const hdInGrid = Array.from(document.querySelectorAll('.sticker-card .sticker-img')).filter(i => i.src.includes('/media/hd/')).length;
                  const albumScrollH = Math.round(document.querySelector('.sb-album-scroll').getBoundingClientRect().height);
                  return {
                    sidebarW: Math.round(sb.width),
                    row1Count,
                    cardW: Math.round(card.width),
                    imgW: Math.round(img.width),
                    colsBadge: document.querySelector('[data-testid="cols-value"]').textContent.trim(),
                    sliderVal: document.querySelector('[data-testid="cols-slider"]').value,
                    charCount: charChips.length,
                    allCharsVisible,
                    charBoxBottom: Math.round(charBox.bottom),
                    sbTopScrollOverflow: sbTop.scrollHeight - sbTop.clientHeight,
                    albumScrollH,
                    activeGifs: gifs,
                    hdInGrid,
                    overflow: document.documentElement.scrollWidth - window.innerWidth
                  };
                }"""
            )
            assert geom["sidebarW"] == 288, f"Expected 288px sidebar at 1440px, got {geom}"
            assert geom["row1Count"] == 6, f"Expected default 6 cards per row at 1440px, got {geom}"
            assert geom["colsBadge"] == "6列" and geom["sliderVal"] == "6", f"Slider state mismatch: {geom}"
            assert 166 <= geom["cardW"] <= 186, f"Expected ~174px card at 6 cols, got {geom}"
            assert 140 <= geom["imgW"] <= 165, f"Expected ~148-156px art at 6 cols, got {geom}"
            assert geom["charCount"] == len(cat_doc["characters"]) and geom["allCharsVisible"], (
                f"Character multi-select not fully visible above fold: {geom}"
            )
            assert geom["sbTopScrollOverflow"] <= 2, f".sidebar-top unexpectedly clipped/scrolling: {geom}"
            assert geom["albumScrollH"] >= 300, f"Desktop 1440x900 album scroll too short: {geom}"
            assert geom["activeGifs"] >= 4, f"Expected single-pack auto-play gifs active, got {geom}"
            assert geom["hdInGrid"] == 0, f"400px hd_gif must NEVER play in grid: {geom}"
            assert geom["overflow"] <= 0, f"Desktop horizontal overflow: {geom}"
            vis_imgs_landing = assert_images_loaded(page)

            # Assert default character-first contiguous album sorting & grouping
            album_order_info = page.evaluate(
                """() => {
                  const groups = Array.from(document.querySelectorAll('.sb-album-group')).map(g => ({
                    key: g.getAttribute('data-group-key'),
                    label: g.querySelector('.sb-album-group-label').textContent.trim(),
                    packs: Array.from(g.querySelectorAll('.sb-album-item')).map(b => ({
                      id: b.getAttribute('data-pack-id'),
                      kind: b.getAttribute('data-pack-kind'),
                      chars: (b.getAttribute('data-pack-chars') || '').split(',').filter(Boolean),
                    }))
                  }));
                  return groups;
                }"""
            )
            group_keys = [g["key"] for g in album_order_info]
            assert len(group_keys) == len(set(group_keys)), f"Duplicate/fragmented album groups: {group_keys}"
            expected_char_keys = [f"char:{c['id']}" for c in cat_doc["characters"]]
            solo_keys = [k for k in group_keys if k.startswith("char:")]
            assert solo_keys == expected_char_keys, f"Solo character group order mismatch: {solo_keys} != {expected_char_keys}"
            kind_keys = [k for k in group_keys if k.startswith("kind:")]
            assert group_keys == solo_keys + kind_keys, f"Solo groups must precede multi-char kind groups: {group_keys}"
            assert kind_keys == ["kind:duo", "kind:allstar"], f"Expected duo then allstar groups: {kind_keys}"
            total_rendered_packs = sum(len(g["packs"]) for g in album_order_info)
            assert total_rendered_packs == len(cat_doc["packs"]), (
                f"Rendered pack count mismatch: {total_rendered_packs} != {len(cat_doc['packs'])}"
            )

            shot_album = REVIEW_DIR / "v2_desktop_1440_album.png"
            page.screenshot(path=str(shot_album))

            # Test Column Presets (4 / 8) + Slider Drag (5) + localStorage Persistence
            def measure_row1_cols() -> dict:
                return page.evaluate(
                    """() => {
                      const cards = Array.from(document.querySelectorAll('.sticker-card'));
                      const firstTop = cards[0].getBoundingClientRect().top;
                      const row1Count = cards.filter(c => Math.abs(c.getBoundingClientRect().top - firstTop) < 4).length;
                      return {
                        row1Count,
                        badge: document.querySelector('[data-testid="cols-value"]').textContent.trim(),
                        slider: document.querySelector('[data-testid="cols-slider"]').value,
                        cardW: Math.round(cards[0].getBoundingClientRect().width),
                        overflow: document.documentElement.scrollWidth - window.innerWidth,
                      };
                    }"""
                )

            page.locator('[data-cols-preset="4"]').click()
            page.wait_for_timeout(120)
            cols4 = measure_row1_cols()
            assert cols4["row1Count"] == 4 and cols4["badge"] == "4列" and cols4["slider"] == "4" and cols4["overflow"] <= 0, (
                f"4-col preset failed: {cols4}"
            )

            page.locator('[data-cols-preset="8"]').click()
            page.wait_for_timeout(150)
            cols8 = measure_row1_cols()
            assert cols8["row1Count"] == 8 and cols8["badge"] == "8列" and cols8["slider"] == "8" and cols8["overflow"] <= 0, (
                f"8-col preset failed: {cols8}"
            )
            # Verify hover quick action bar fits inside 8-col card without overflow
            page.locator('[data-testid="sticker-grid"] .sticker-card').nth(0).hover()
            page.wait_for_timeout(160)
            quickbar_8col = page.evaluate(
                """() => {
                  const card0 = document.querySelector('.sticker-card');
                  const stage = card0.querySelector('.sticker-stage').getBoundingClientRect();
                  const bar = card0.querySelector('.card-quick-bar').getBoundingClientRect();
                  const btns = Array.from(card0.querySelectorAll('.card-quick-btn')).map(b => b.getBoundingClientRect());
                  return {
                    insideStage: bar.left >= stage.left - 1 && bar.right <= stage.right + 1,
                    noOverlap: btns.every((b, idx) => idx === 0 || b.left >= btns[idx - 1].right - 0.5),
                    btnCount: btns.length
                  };
                }"""
            )
            assert quickbar_8col["insideStage"] and quickbar_8col["noOverlap"] and quickbar_8col["btnCount"] == 4, (
                f"8-col hover quick bar overflow/overlap: {quickbar_8col}"
            )
            shot_8col = REVIEW_DIR / "v2_desktop_1440_8col.png"
            page.screenshot(path=str(shot_8col))

            # Drag/set slider to 5 and assert reload persistence
            page.locator('[data-testid="cols-slider"]').fill("5")
            page.wait_for_timeout(150)
            cols5 = measure_row1_cols()
            assert cols5["row1Count"] == 5 and cols5["badge"] == "5列" and cols5["slider"] == "5", (
                f"Slider 5-col failed: {cols5}"
            )
            page.reload(wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            cols5_reloaded = measure_row1_cols()
            assert cols5_reloaded["row1Count"] == 5 and cols5_reloaded["badge"] == "5列", (
                f"5-col persistence across reload failed: {cols5_reloaded}"
            )
            # Restore default 6 cols
            page.locator('[data-cols-preset="6"]').click()
            page.wait_for_timeout(120)

            # Test Top Multi-Select Character Picker (`claude_girl` + `hajimi_gemini`)
            page.locator('[data-char-id="claude_girl"]').click()
            page.wait_for_timeout(200)
            assert "chars=claude_girl" in page.url, f"Expected chars=claude_girl in URL, got {page.url}"
            assert "pack=CL-V1" in page.url, f"Expected auto-switch to CL-V1, got {page.url}"
            assert page.locator('[data-testid="char-selected-count"]').inner_text() == "已选 1 位"

            page.locator('[data-char-id="hajimi_gemini"]').click()
            page.wait_for_timeout(200)
            assert (
                "chars=claude_girl%2Chajimi_gemini" in page.url
                or "chars=claude_girl,hajimi_gemini" in page.url
            ), f"Expected multi-char URL sync, got {page.url}"
            assert page.locator('[data-testid="char-selected-count"]').inner_text() == "已选 2 位"
            multi_pack_ids = page.evaluate(
                """() => Array.from(document.querySelectorAll('.sb-album-item')).map(b => b.getAttribute('data-pack-id'))"""
            )
            assert "CL-V1" in multi_pack_ids and "HJ-V1" in multi_pack_ids and "FY-V1" not in multi_pack_ids, (
                f"Multi-select pack filter wrong: {multi_pack_ids}"
            )

            # Click "全部匹配表情" to view cross-pack union of selected 2 characters
            page.locator('[data-testid="nav-all"]').click()
            page.wait_for_timeout(220)
            multi_all_check = page.evaluate(
                """() => ({
                  count: document.querySelectorAll('.sticker-card').length,
                  allHeading: document.querySelector('.all-view-copy')?.textContent || '',
                })"""
            )
            assert multi_all_check["count"] >= 48, f"Expected full first batch (48) of multi-char union, got {multi_all_check}"

            # Capture 1440 multi-select + 4-col dark stage screenshot with basket
            page.locator('[data-cols-preset="4"]').click()
            page.get_by_role("button", name="深黑").click()
            page.get_by_role("button", name="多选").click()
            cards = page.locator('[data-testid="sticker-grid"] .sticker-card')
            cards.nth(0).click()
            cards.nth(1).click()
            cards.nth(2).click()
            page.locator(".basket-name-input").fill("双厨精选")
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(300)

            dark_4col_geom = page.evaluate(
                """() => {
                  const card = document.querySelector('.sticker-card').getBoundingClientRect();
                  const img = document.querySelector('.sticker-card .sticker-img').getBoundingClientRect();
                  return {
                    cardW: Math.round(card.width),
                    imgW: Math.round(img.width),
                    bodyBg: getComputedStyle(document.body).backgroundColor,
                    stageBg: getComputedStyle(document.querySelector('.sticker-stage')).backgroundColor
                  };
                }"""
            )
            assert dark_4col_geom["cardW"] >= 245, f"Expected 4-col card >=245px, got {dark_4col_geom}"
            assert dark_4col_geom["bodyBg"] == "rgb(248, 246, 241)", f"Page bg mutated: {dark_4col_geom}"
            assert dark_4col_geom["stageBg"] == "rgb(17, 17, 17)", f"Stage bg not #111111: {dark_4col_geom}"

            shot_multiselect_4col = REVIEW_DIR / "v2_desktop_1440_multiselect_4col.png"
            page.screenshot(path=str(shot_multiselect_4col))

            # Verify real client-zip download with custom name
            with page.expect_download() as dl_info:
                page.get_by_role("button", name="打包下载 ZIP").click()
            download = dl_info.value
            assert "双厨精选" in download.suggested_filename, f"Custom ZIP name missing: {download.suggested_filename}"
            zip_out = tmp_dir / "basket_v2.zip"
            download.save_as(str(zip_out))
            zip_size = zip_out.stat().st_size
            assert zip_size > 0
            with zipfile.ZipFile(zip_out, "r") as zf:
                zip_names = zf.namelist()
            assert len([n for n in zip_names if n.endswith(".gif")]) == 3
            assert "CREDITS.txt" in zip_names

            # Exit multi-select, clear character multi-select, restore 6-col + light stage
            page.get_by_role("button", name="完成选择").click()
            page.locator('[data-testid="char-clear-btn"]').click()
            page.wait_for_timeout(150)
            assert "chars=" not in page.url, f"Expected chars= cleared from URL, got {page.url}"
            assert page.locator(".sb-album-item").count() == len(cat_doc["packs"])
            page.locator('[data-cols-preset="6"]').click()
            page.get_by_role("button", name="浅灰").click()
            page.wait_for_timeout(150)

            # Verify legacy ?char= single-char URL compatibility
            page.goto(f"{base}/?char=gpt_dragon", wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            assert page.locator('[data-char-id="gpt_dragon"]').get_attribute("aria-pressed") == "true"
            assert page.locator('[data-testid="char-selected-count"]').inner_text() == "已选 1 位"

            # Navigate back to root and switch album via left sidebar (click CL-V1)
            page.goto(f"{base}/", wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            page.locator('.sb-album-item[data-pack-id="CL-V1"]').click()
            page.wait_for_timeout(450)
            assert "pack=CL-V1" in page.url, f"Expected pack=CL-V1 in URL, got {page.url}"
            assert "克劳德小姐" in page.locator(".album-hero-title").inner_text()

            # Test Favorites persistence (`我的收藏`)
            page.locator(".sticker-card .card-fav-btn").nth(0).click(force=True)
            page.locator(".sticker-card .card-fav-btn").nth(1).click(force=True)
            page.wait_for_timeout(150)
            assert "2" in page.locator('[data-testid="nav-favorites"]').inner_text()
            page.reload(wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            assert "2" in page.locator('[data-testid="nav-favorites"]').inner_text()
            page.locator('[data-testid="nav-favorites"]').click()
            page.wait_for_timeout(200)
            assert page.locator('[data-testid="sticker-grid"] .sticker-card').count() == 2

            # Test Random 16 (`手气不错 16`)
            page.locator('[data-testid="nav-random"]').click()
            page.wait_for_timeout(250)
            assert page.locator('[data-testid="sticker-grid"] .sticker-card').count() == 16

            # Test `/` search + pinyin `kld`
            page.keyboard.press("/")
            page.keyboard.type("kld")
            page.wait_for_timeout(250)
            kld_count = page.locator('[data-testid="sticker-grid"] .sticker-card').count()
            assert 48 <= kld_count <= 60, f"Expected 48..60 rendered pinyin kld matches, got {kld_count}"
            assert "q=kld" in page.url
            page.locator(".sidebar-search .search-clear-btn").click()
            page.wait_for_timeout(150)

            # Switch to CL-V1, open Lightbox & test hd_gif + GitHub 128px HTML copy + <dialog> toast
            page.locator('.sb-album-item[data-pack-id="CL-V1"]').click()
            page.wait_for_timeout(350)
            page.locator('[data-testid="sticker-grid"] .sticker-card').nth(0).click()
            page.wait_for_selector("dialog.lightbox-dialog[open]")
            page.wait_for_timeout(450)

            lb_hero_src = page.locator(".lightbox-hero-img").get_attribute("src") or ""
            assert "/media/hd/" in lb_hero_src, f"Expected 400px hd_gif in Lightbox hero, got {lb_hero_src}"
            lb_text = page.locator("dialog.lightbox-dialog").inner_text()
            assert "微信 240 GIF" in lb_text and "高清 400 GIF" in lb_text and "TG 512 WebM" in lb_text
            assert "微信浅色 · 112px" in lb_text and "微信深色 · 112px" in lb_text
            assert "复制 GitHub 128px 缩略图" in lb_text

            # Verify GitHub 128px HTML copy writes exact <img ... width="128"> AND renders top-layer toast INSIDE <dialog>
            page.locator('[data-testid="copy-gh-128"]').click()
            page.wait_for_selector('[data-testid="dialog-toast"]')
            page.wait_for_timeout(120)
            copied_gh = page.evaluate("navigator.clipboard.readText()")
            assert '<img src="' in copied_gh and 'width="128">' in copied_gh, f"Unexpected GH snippet: {copied_gh}"

            desktop_toast_check = page.evaluate(
                """() => {
                  const dlg = document.querySelector('dialog.lightbox-dialog[open]');
                  const toast = document.querySelector('[data-testid="dialog-toast"]');
                  const bgToast = document.querySelector('[data-testid="page-toast"]');
                  const r = toast ? toast.getBoundingClientRect() : null;
                  return {
                    inDialog: Boolean(dlg && toast && dlg.contains(toast)),
                    bgToastHidden: !bgToast,
                    text: toast ? toast.textContent : '',
                    box: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
                    inViewport: Boolean(r && r.width > 100 && r.height > 20 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth)
                  };
                }"""
            )
            assert desktop_toast_check["inDialog"], f"Toast not inside open <dialog>: {desktop_toast_check}"
            assert desktop_toast_check["bgToastHidden"], f"Background toast leaked while dialog open: {desktop_toast_check}"
            assert desktop_toast_check["inViewport"], f"Dialog toast clipped outside viewport: {desktop_toast_check}"

            shot_lightbox = REVIEW_DIR / "v2_desktop_1440_lightbox.png"
            page.screenshot(path=str(shot_lightbox))

            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(150)
            assert "2 / 16" in page.locator(".lightbox-counter").inner_text()
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)
            assert page.locator("dialog.lightbox-dialog[open]").count() == 0

            # Test `[` sidebar collapse shortcut
            page.keyboard.press("[")
            page.wait_for_timeout(150)
            collapsed_w = page.evaluate("Math.round(document.querySelector('.app-sidebar').getBoundingClientRect().width)")
            assert collapsed_w == 0, f"Sidebar did not collapse on '[': width={collapsed_w}"
            page.keyboard.press("[")

            # 2. Subpath test `/compute-girls-stickers/` (matches GitHub Pages project subpath)
            page.goto(f"{base}/compute-girls-stickers/", wait_until="networkidle")
            page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            page.wait_for_timeout(350)
            subpath_imgs = assert_images_loaded(page)
            zip_btn = page.locator('[data-testid="pack-zip-download"]')
            assert zip_btn.is_visible(), "pack-zip-download control missing on subpath"
            zip_href = zip_btn.get_attribute("href")
            if zip_href:
                assert "/compute-girls-stickers/media/packs/" in zip_href, (
                    f"Subpath pack ZIP href broke: {zip_href}"
                )
            else:
                with page.expect_download(timeout=20000) as pack_dl_info:
                    zip_btn.click()
                pack_dl = pack_dl_info.value
                pack_zip_path = pack_dl.path()
                assert pack_zip_path and zipfile.is_zipfile(pack_zip_path), "Dynamic pack ZIP failed"
                with zipfile.ZipFile(pack_zip_path) as zf:
                    assert "CREDITS.txt" in zf.namelist(), "Dynamic pack ZIP missing CREDITS.txt"
                zip_href = f"client-zip:{pack_dl.suggested_filename}"

            assert not console_errors, f"Desktop console errors: {console_errors}"
            assert not failed_reqs, f"Desktop failed requests: {failed_reqs}"
            ctx.close()

            # 3. Mobile 390x844 @2x — 2-col Big Cards + Slide-Over Drawer + Lightbox Top-Layer Toast
            m_ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                has_touch=True,
                is_mobile=True,
                permissions=["clipboard-read", "clipboard-write"],
            )
            m_page = m_ctx.new_page()
            m_errors: list[str] = []
            m_failed: list[str] = []
            m_page.on("console", lambda m: m_errors.append(m.text) if m.type == "error" else None)
            m_page.on("pageerror", lambda e: m_errors.append(str(e)))
            m_page.on("response", lambda r: m_failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)

            m_page.goto(f"{base}/", wait_until="networkidle")
            m_page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            m_page.wait_for_timeout(600)
            m_imgs = assert_images_loaded(m_page)
            m_geom = m_page.evaluate(
                """() => {
                  const card = document.querySelector('.sticker-card').getBoundingClientRect();
                  const img = document.querySelector('.sticker-card .sticker-img').getBoundingClientRect();
                  const gifs = Array.from(document.querySelectorAll('.sticker-card .sticker-img')).filter(i => i.src.endsWith('.gif')).length;
                  return {
                    cardW: Math.round(card.width),
                    imgW: Math.round(img.width),
                    activeGifs: gifs,
                    overflow: document.documentElement.scrollWidth - window.innerWidth
                  };
                }"""
            )
            assert m_geom["overflow"] <= 0, f"Mobile horizontal overflow: {m_geom}"
            assert m_geom["imgW"] >= 140, f"Expected mobile big card img >=140px, got {m_geom}"
            assert m_geom["activeGifs"] <= 6, f"Mobile concurrent GIF cap (6) exceeded: {m_geom}"

            shot_mobile_album = REVIEW_DIR / "v2_mobile_390_album.png"
            m_page.screenshot(path=str(shot_mobile_album))

            # Open mobile slide-over drawer first (clean capture before Lightbox copy toast)
            m_page.locator('[data-testid="mobile-drawer-btn"]').click()
            m_page.wait_for_timeout(300)
            drawer_box = m_page.locator(".app-sidebar").bounding_box()
            assert drawer_box and drawer_box["x"] >= -2 and drawer_box["width"] >= 260, (
                f"Mobile drawer failed to open cleanly: {drawer_box}"
            )
            shot_mobile_drawer = REVIEW_DIR / "v2_mobile_390_drawer.png"
            m_page.screenshot(path=str(shot_mobile_drawer))
            m_page.keyboard.press("Escape")
            m_page.wait_for_timeout(200)

            # Open mobile Lightbox and verify top-layer toast inside <dialog> on 390x844
            m_page.locator('[data-testid="sticker-grid"] .sticker-card').first.click()
            m_page.wait_for_selector("dialog.lightbox-dialog[open]")
            m_page.locator('[data-testid="copy-gh-128"]').click()
            m_page.wait_for_selector('[data-testid="dialog-toast"]')
            mobile_toast_check = m_page.evaluate(
                """() => {
                  const dlg = document.querySelector('dialog.lightbox-dialog[open]');
                  const toast = document.querySelector('[data-testid="dialog-toast"]');
                  const r = toast ? toast.getBoundingClientRect() : null;
                  return {
                    inDialog: Boolean(dlg && toast && dlg.contains(toast)),
                    box: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
                    inViewport: Boolean(r && r.width > 80 && r.height > 20 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth)
                  };
                }"""
            )
            assert mobile_toast_check["inDialog"] and mobile_toast_check["inViewport"], (
                f"Mobile Lightbox toast failed: {mobile_toast_check}"
            )
            m_page.keyboard.press("Escape")
            m_page.wait_for_timeout(150)

            assert not m_errors, f"Mobile console errors: {m_errors}"
            assert not m_failed, f"Mobile failed requests: {m_failed}"
            m_ctx.close()

            # 4. R1 F1 Proof — Real server-side 80ms GIF latency + mid-batch scroll/hover must still activate ALL 16/16 cards & coalesce 4-card batches
            f1_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            f1_page = f1_ctx.new_page()
            f1_errors: list[str] = []
            f1_page.on("console", lambda m: f1_errors.append(m.text) if m.type == "error" else None)
            f1_page.on("pageerror", lambda e: f1_errors.append(str(e)))

            MultiMountHandler.slow_in_flight = 0
            MultiMountHandler.slow_max_concurrent = 0
            MultiMountHandler.slow_total = 0

            f1_page.goto(f"{base}/slow-f1/?pack=GD-V1", wait_until="domcontentloaded")
            f1_page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            # Trigger mid-batch scroll + hover/leave while Batch 1-2 are still loading
            f1_page.wait_for_timeout(110)
            f1_page.evaluate("window.scrollTo(0, 320)")
            f1_page.locator('[data-testid="sticker-grid"] .sticker-card').nth(2).hover()
            f1_page.wait_for_timeout(120)
            f1_page.mouse.move(10, 10)
            f1_page.evaluate("window.scrollTo(0, 0)")

            # Wait until all 16 cards reach animating === true (max 6s)
            f1_page.wait_for_function(
                "() => document.querySelectorAll('.sticker-card.is-animating').length === 16",
                timeout=6000,
            )
            f1_final_gifs = f1_page.evaluate(
                "() => Array.from(document.querySelectorAll('.sticker-card .sticker-img')).filter(i => i.src.endsWith('.gif')).length"
            )
            max_concurrent_gifs = MultiMountHandler.slow_max_concurrent
            assert f1_final_gifs == 16, f"F1 stalled cards detected: {f1_final_gifs}/16"
            assert max_concurrent_gifs <= 5, (
                f"Expected 4-card batch coalescing (+<=1 manual hover), got max_concurrent={max_concurrent_gifs}"
            )
            assert not f1_errors, f"F1 console errors: {f1_errors}"
            f1_ctx.close()

            # 5. R1 #3 & #4 Proof — Malformed #bag=%E0%A4%A hash + 1280x720 laptop char-picker visibility & >=200px album scroll
            lap_ctx = browser.new_context(
                viewport={"width": 1280, "height": 720},
                device_scale_factor=2,
            )
            lap_page = lap_ctx.new_page()
            lap_errors: list[str] = []
            lap_page.on("console", lambda m: lap_errors.append(m.text) if m.type == "error" else None)
            lap_page.on("pageerror", lambda e: lap_errors.append(str(e)))

            lap_page.goto(f"{base}/?#bag=%E0%A4%A", wait_until="networkidle")
            lap_page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            lap_page.wait_for_timeout(400)
            assert lap_page.locator('[data-testid="sticker-grid"] .sticker-card').count() == 16

            lap_geom = lap_page.evaluate(
                """() => {
                  const sbTop = document.querySelector('.sidebar-top');
                  const sbTopRect = sbTop.getBoundingClientRect();
                  const charChips = Array.from(document.querySelectorAll('[data-testid="char-selector"] .sb-char-chip'));
                  const allCharsVisible = charChips.length > 0 && charChips.every(el => {
                    const r = el.getBoundingClientRect();
                    return r.width > 30 && r.height > 24 && r.top >= sbTopRect.top - 1 && r.bottom <= sbTopRect.bottom + 1 && r.bottom <= window.innerHeight;
                  });
                  const cards = Array.from(document.querySelectorAll('.sticker-card'));
                  const firstTop = cards[0].getBoundingClientRect().top;
                  const row1Count = cards.filter(c => Math.abs(c.getBoundingClientRect().top - firstTop) < 4).length;
                  return {
                    allCharsVisible,
                    albumScrollCollapsedTagsH: Math.round(document.querySelector('.sb-album-scroll').getBoundingClientRect().height),
                    sbTopScrollOverflow: sbTop.scrollHeight - sbTop.clientHeight,
                    row1Count,
                    overflow: document.documentElement.scrollWidth - window.innerWidth,
                  };
                }"""
            )
            assert lap_geom["allCharsVisible"], f"720p laptop char picker clipped: {lap_geom}"
            assert lap_geom["albumScrollCollapsedTagsH"] >= 200, (
                f"720p album scroll < 200px: {lap_geom}"
            )
            assert lap_geom["row1Count"] == 6, f"Expected 6 cols at 1280px, got {lap_geom}"
            assert lap_geom["overflow"] <= 0, f"720p horizontal overflow: {lap_geom}"

            shot_laptop = REVIEW_DIR / "v2_laptop_1280_720.png"
            lap_page.screenshot(path=str(shot_laptop))

            # Expand 情绪标签 on 1280x720 and assert .sb-album-scroll STILL retains >= 200px visible height
            lap_page.locator(".sb-tags-toggle").click()
            lap_page.wait_for_timeout(150)
            album_scroll_h = lap_page.evaluate(
                "() => Math.round(document.querySelector('.sb-album-scroll').getBoundingClientRect().height)"
            )
            assert album_scroll_h >= 200, (
                f"Short-viewport 1280x720 crushed .sb-album-scroll to {album_scroll_h}px (<200px)"
            )
            assert not lap_errors, f"Malformed hash / 720p errors: {lap_errors}"
            lap_ctx.close()

            # 5b. F1 Regression Proof — Narrow/Tablet viewports (1024px, 768px, 680px) on `?scope=all`
            # Verify topbar zero overflow, zero overlap, full in-viewport bounds, and real elementFromPoint hit-tests
            tablet_checks: dict[str, dict] = {}
            for vw, vh, expect_drawer in [(1024, 768, False), (768, 900, True), (680, 900, True)]:
                t_ctx = browser.new_context(
                    viewport={"width": vw, "height": vh},
                    device_scale_factor=2 if vw == 768 else 1,
                )
                t_page = t_ctx.new_page()
                t_errors: list[str] = []
                t_page.on("console", lambda m: t_errors.append(m.text) if m.type == "error" else None)
                t_page.on("pageerror", lambda e: t_errors.append(str(e)))

                t_page.goto(f"{base}/?scope=all", wait_until="networkidle")
                t_page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
                t_page.wait_for_timeout(200)

                tb_report = t_page.evaluate(
                    """(expectDrawer) => {
                      const bar = document.querySelector('.stage-topbar');
                      const barRect = bar.getBoundingClientRect();
                      const left = bar.querySelector('.topbar-left').getBoundingClientRect();
                      const right = bar.querySelector('.topbar-right').getBoundingClientRect();
                      const rightItems = Array.from(bar.querySelector('.topbar-right').children)
                        .filter(el => getComputedStyle(el).display !== 'none')
                        .map(el => ({
                          cls: el.className,
                          r: el.getBoundingClientRect(),
                        }));

                      const hitTest = (selector) => {
                        const el = document.querySelector(selector);
                        if (!el) return { found: false };
                        const r = el.getBoundingClientRect();
                        const cx = r.left + r.width / 2;
                        const cy = r.top + r.height / 2;
                        const hit = document.elementFromPoint(cx, cy);
                        return {
                          found: true,
                          inViewport: r.width > 16 && r.height > 16 && r.left >= 0 && r.right <= window.innerWidth + 0.5,
                          hitSelf: Boolean(hit && (el === hit || el.contains(hit))),
                          hitTag: hit ? `${hit.tagName}.${hit.className}` : null,
                          box: { x: Math.round(r.left), w: Math.round(r.width), right: Math.round(r.right) },
                        };
                      };

                      const allRightInViewport = rightItems.every(
                        item => item.r.left >= 0 && item.r.right <= window.innerWidth + 0.5
                      );
                      const rightNoOverlap = rightItems.every(
                        (item, idx) => idx === 0 || item.r.left >= rightItems[idx - 1].r.right - 0.5
                      );
                      return {
                        topbarOverflowPx: Math.round(bar.scrollWidth - bar.clientWidth),
                        barFitsViewport: barRect.right <= window.innerWidth + 0.5,
                        leftRightGapPx: Math.round(right.left - left.right),
                        allRightInViewport,
                        rightNoOverlap,
                        drawerHit: expectDrawer ? hitTest('[data-testid="mobile-drawer-btn"]') : null,
                        guideHit: hitTest('.tb-icon-link[aria-label="导入指南与快捷键"]'),
                        multiHit: hitTest('.topbar-right .tb-pill-btn:not([aria-label="自动播放"])'),
                      };
                    }""",
                    expect_drawer,
                )
                assert tb_report["topbarOverflowPx"] <= 1, f"{vw}px topbar overflowed: {tb_report}"
                assert tb_report["barFitsViewport"] and tb_report["allRightInViewport"], (
                    f"{vw}px topbar controls clipped outside viewport: {tb_report}"
                )
                assert tb_report["leftRightGapPx"] >= 0 and tb_report["rightNoOverlap"], (
                    f"{vw}px topbar overlap detected: {tb_report}"
                )
                if expect_drawer:
                    assert tb_report["drawerHit"]["inViewport"] and tb_report["drawerHit"]["hitSelf"], (
                        f"{vw}px drawer button occluded: {tb_report}"
                    )
                assert tb_report["guideHit"]["inViewport"] and tb_report["guideHit"]["hitSelf"], (
                    f"{vw}px guide button occluded/clipped: {tb_report}"
                )
                assert tb_report["multiHit"]["inViewport"] and tb_report["multiHit"]["hitSelf"], (
                    f"{vw}px multi-select button occluded/clipped: {tb_report}"
                )
                if vw == 768:
                    t_page.screenshot(path=str(REVIEW_DIR / "v2_tablet_768_all.png"))
                assert not t_errors, f"{vw}px console errors: {t_errors}"
                tablet_checks[f"{vw}x{vh}"] = tb_report
                t_ctx.close()

            # 6. Zero-Hardcode Swap Test (`/swap-test/` with synthetic 测试猫娘)
            s_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
            s_page = s_ctx.new_page()
            s_errors: list[str] = []
            s_failed: list[str] = []
            s_page.on("console", lambda m: s_errors.append(m.text) if m.type == "error" else None)
            s_page.on("pageerror", lambda e: s_errors.append(str(e)))
            s_page.on("response", lambda r: s_failed.append(f"{r.status} {r.url}") if r.status >= 400 else None)

            s_page.goto(f"{base}/swap-test/", wait_until="networkidle")
            s_page.wait_for_selector('[data-testid="sticker-grid"] .sticker-card')
            s_page.wait_for_timeout(350)

            assert s_page.title() == "猫娘热插拔验证馆", f"Title did not update: {s_page.title()}"
            assert s_page.locator(".sidebar-title").inner_text() == "猫娘热插拔验证馆"
            assert s_page.locator('[data-testid="catalog-stats"]').inner_text() == "1 套 · 3 枚 · 1 位角色"
            assert "猫娘首测辑" in s_page.locator(".album-hero-title").inner_text()
            assert s_page.locator('[data-testid="sticker-grid"] .sticker-card').count() == 3
            assert "合成热插拔测试页脚声明" in s_page.locator(".stage-footer").inner_text()
            s_imgs = assert_images_loaded(s_page)

            s_page.locator('[data-testid="sticker-grid"] .sticker-card').first.click()
            s_page.wait_for_selector("dialog.lightbox-dialog[open]")
            s_dlg = s_page.locator("dialog.lightbox-dialog").inner_text()
            assert "微信 240 GIF" in s_dlg and "高清 400 GIF" in s_dlg
            assert "TG 512 WebM" not in s_dlg, f"Unavailable tg_webm leaked: {s_dlg}"

            assert not s_errors, f"Swap test console errors: {s_errors}"
            assert not s_failed, f"Swap test failed requests: {s_failed}"
            s_ctx.close()
            browser.close()

        receipt = {
            "status": "PASS",
            "version": "v2.2",
            "root_stats": stats_text,
            "landing_pack_cards": landing_cards,
            "desktop_1440_6col_geometry": geom,
            "col_presets_and_slider": {
                "cols_4": cols4,
                "cols_8": cols8,
                "cols_8_quickbar": quickbar_8col,
                "cols_5_slider": cols5,
                "cols_5_reloaded": cols5_reloaded,
            },
            "character_grouping": {
                "group_keys": group_keys,
                "total_packs": total_rendered_packs,
            },
            "desktop_1440_multiselect_4col_dark": dark_4col_geom,
            "visible_images_landing": vis_imgs_landing,
            "pinyin_kld_matches": kld_count,
            "basket_zip_filename": download.suggested_filename,
            "basket_zip_bytes": zip_size,
            "basket_zip_entries": zip_names,
            "github_128_snippet": copied_gh,
            "subpath_visible_images": subpath_imgs,
            "subpath_pack_zip_href": zip_href,
            "mobile_390_geometry": m_geom,
            "mobile_visible_images": m_imgs,
            "laptop_1280_720": {
                **lap_geom,
                "albumScrollExpandedTagsH": album_scroll_h,
            },
            "narrow_topbar_checks": tablet_checks,
            "r1_checks": {
                "f1_slow_midbatch_activated": f1_final_gifs,
                "f1_max_concurrent_gif_requests": max_concurrent_gifs,
                "f2_desktop_dialog_toast": desktop_toast_check,
                "f2_mobile_dialog_toast": mobile_toast_check,
                "malformed_bag_hash_ok": True,
                "laptop_720p_album_scroll_px": album_scroll_h,
            },
            "swap_test": {
                "title": "猫娘热插拔验证馆",
                "stats": "1 套 · 3 枚 · 1 位角色",
                "visible_images": s_imgs,
                "tg_webm_hidden": True,
            },
            "console_errors": 0,
            "failed_requests": 0,
            "screenshots": [
                str(REVIEW_DIR / "v2_desktop_1440_album.png"),
                str(REVIEW_DIR / "v2_desktop_1440_multiselect_4col.png"),
                str(REVIEW_DIR / "v2_desktop_1440_8col.png"),
                str(REVIEW_DIR / "v2_desktop_1440_lightbox.png"),
                str(REVIEW_DIR / "v2_laptop_1280_720.png"),
                str(REVIEW_DIR / "v2_tablet_768_all.png"),
                str(REVIEW_DIR / "v2_mobile_390_album.png"),
                str(REVIEW_DIR / "v2_mobile_390_drawer.png"),
            ],
        }
        (REVIEW_DIR / "v2_dofc_receipt.json").write_text(
            json.dumps(receipt, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(json.dumps(receipt, ensure_ascii=False, indent=2))
        return 0
    finally:
        httpd.shutdown()
        httpd.server_close()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
