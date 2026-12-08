#!/usr/bin/env python3
"""
Deterministic, zero-hardcode catalog & media builder for AI-Girl Animated Sticker Gallery.

Reads a pack master spec JSON and compiled sticker dist folders, projects ONLY
whitelisted public metadata for the chosen audience (default: `ai-girls`, excluding
personal OC characters), extracts 240px static first-frame WebP posters, links/copies
multi-format assets, builds per-pack STORE ZIPs with CREDITS.txt, and validates
schema + link integrity via `--check`.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image

try:
    from pypinyin import Style, lazy_pinyin  # type: ignore

    HAS_PYPINYIN = True
except ImportError:
    HAS_PYPINYIN = False

SCHEMA_VERSION = 1

PRIVATE_OC_IDS = frozenset({"yellow_frog", "nia_white", "nia_elf"})

FORBIDDEN_PUBLIC_KEYS = frozenset(
    {
        "prompt",
        "ref_images",
        "anchor_rel",
        "anchor_rels",
        "alt_anchor_rels",
        "char_lock",
        "anti_bleed_guard",
        "dir_rel",
        "sheet_rel",
    }
)

KINDS_META: list[dict[str, str]] = [
    {"id": "solo", "label": "单人"},
    {"id": "duo", "label": "双人"},
    {"id": "allstar", "label": "全明星"},
]

FORMATS_META: list[dict[str, str]] = [
    {
        "id": "wechat_gif",
        "label": "微信 240 GIF",
        "shortLabel": "微信 GIF",
        "ext": "gif",
        "mime": "image/gif",
        "desc": "240px 透明循环动图，适配微信表情直接导入",
    },
    {
        "id": "hd_gif",
        "label": "高清 400 GIF",
        "shortLabel": "高清 GIF",
        "ext": "gif",
        "mime": "image/gif",
        "desc": "400px 社媒高清动图，适合群聊、QQ、小红书与微博",
    },
    {
        "id": "tg_webm",
        "label": "TG 512 WebM",
        "shortLabel": "TG WebM",
        "ext": "webm",
        "mime": "video/webm",
        "desc": "512px VP9 透明视频贴纸，适配 Telegram 动态贴纸包",
    },
]

# Non-restrictive presentation hints for known characters; unknown characters
# added to master spec still work automatically with deterministic defaults.
CHARACTER_HINTS: dict[str, dict[str, Any]] = {
    "feiyuniang": {
        "name": "肥鱼娘",
        "aliases": ["DeepSeek娘", "饭盆鲸鱼", "大肥鱼", "鲸鱼女仆", "算力少女"],
        "accent": "#2855B8",
        "originCredit": "原设署名：上善无形（B站 UID 4456176，溟月）× ZipZipPipe（B站 UID 4168597，饭盆鲸鱼女仆），依 CC BY-NC-SA 4.0 非商业同协议共享",
    },
    "deepseek_maid": {
        "name": "小鲸鱼娘",
        "aliases": ["DeepSeek娘", "鲸鱼正装女仆", "小鲸鱼", "算力少女"],
        "accent": "#1E62C4",
        "originCredit": "原设署名：上善无形（B站 UID 4456176，溟月）× ZipZipPipe（B站 UID 4168597），依 CC BY-NC-SA 4.0 非商业同协议共享",
    },
    "gpt_dragon": {
        "name": "小龙娘",
        "aliases": ["GPT娘", "银白龙娘", "白龙娘", "OpenAI娘", "算力少女"],
        "accent": "#7C6CE0",
        "originCredit": "原设署名：ZipZipPipe（B站 UID 4168597 / Pixiv 18604994），非商业同人二创，保留原画师署名",
    },
    "claude_girl": {
        "name": "克劳德娘",
        "aliases": ["Claude娘", "小克", "暖橙大小姐", "Anthropic娘", "算力少女"],
        "accent": "#D4652F",
        "originCredit": "原设署名：ZipZipPipe（B站 UID 4168597 / Pixiv 18604994），非商业同人二创，保留原画师署名",
    },
    "hajimi_gemini": {
        "name": "哈基米娘",
        "aliases": ["Gemini娘", "异瞳猫娘", "哈基米", "谷歌猫娘", "算力少女"],
        "accent": "#6E56CF",
        "originCredit": "原设署名：ZipZipPipe（B站 UID 4168597 / Pixiv 18604994），非商业同人二创，保留原画师署名",
    },
    "grok_girl": {
        "name": "小恶魔",
        "aliases": ["Grok娘", "金发双马尾", "毒舌小恶魔", "Ani", "算力少女"],
        "accent": "#2563EB",
        "originCredit": "角色原型源自官方商业 IP Ani（xAI / Animation Inc.），本站仅为非官方非商业同人二创整理",
    },
    "doubao_girl": {
        "name": "豆包娘",
        "aliases": ["红围巾豆包", "豆包", "红围巾女孩", "算力少女"],
        "accent": "#D9231E",
        "originCredit": "角色原型源自字节跳动/北京春田知韵官方 IP 豆包，本站仅为非官方非商业同人二创整理",
    },
    "kimi_girl": {
        "name": "小月娘",
        "aliases": ["Kimi娘", "三棱镜女仆", "银紫小月", "算力少女"],
        "accent": "#6366F1",
        "originCredit": "原设署名：ZipZipPipe（B站 UID 4168597 / Pixiv 18604994），非商业同人二创，保留原画师署名",
    },
    "yellow_frog": {
        "name": "蛙蛙",
        "aliases": ["黄青蛙睡衣", "打工人蛙蛙"],
        "accent": "#D99B08",
        "originCredit": "原创个人 OC 角色",
    },
    "nia_white": {
        "name": "妮娅",
        "aliases": ["白毛妮娅", "Nia"],
        "accent": "#C97E18",
        "originCredit": "原创个人 OC 角色",
    },
    "nia_elf": {
        "name": "宅精灵妮娅",
        "aliases": ["金发妮娅", "精灵妮娅"],
        "accent": "#2C9A74",
        "originCredit": "原创个人 OC 角色",
    },
}

FALLBACK_ACCENTS = [
    "#C9522E",
    "#2855B8",
    "#2B7A62",
    "#B45309",
    "#7C3AED",
    "#BE185D",
    "#0F766E",
    "#4338CA",
]

# Compact fallback syllable map used when pypinyin is not installed.
FALLBACK_PINYIN_CHAR: dict[str, str] = {
    "肥": "fei", "鱼": "yu", "娘": "niang", "小": "xiao", "鲸": "jing", "龙": "long",
    "克": "ke", "劳": "lao", "德": "de", "姐": "jie", "妹": "mei", "大": "da",
    "哈": "ha", "基": "ji", "米": "mi", "猫": "mao", "恶": "e", "魔": "mo",
    "豆": "dou", "包": "bao", "月": "yue", "蛙": "wa", "妮": "ni", "娅": "ya",
    "日": "ri", "常": "chang", "开": "kai", "饭": "fan", "撒": "sa", "娇": "jiao",
    "贪": "tan", "财": "cai", "叠": "die", "甲": "jia", "写": "xie", "代": "dai",
    "码": "ma", "口": "kou", "嫌": "xian", "来": "lai", "啦": "la", "破": "po",
    "防": "fang", "整": "zheng", "活": "huo", "发": "fa", "疯": "feng", "收": "shou",
    "到": "dao", "谢": "xie", "你": "ni", "好": "hao", "饿": "e", "呀": "ya",
    "真": "zhen", "香": "xiang", "干": "gan", "吃": "chi", "啥": "sha", "嘴": "zui",
    "馋": "chan", "求": "qiu", "投": "tou", "喂": "wei", "讨": "tao", "红": "hong",
    "快": "kuai", "哄": "hong", "我": "wo", "傲": "ao", "要": "yao", "摸": "mo",
    "稳": "wen", "接": "jie", "住": "zhu", "靠": "kao", "谱": "pu", "身": "shen",
    "上": "shang", "自": "zi", "信": "xin", "脑": "nao", "子": "zi", "空": "kong",
    "了": "le", "呆": "dai", "滞": "zhi", "才": "cai", "没": "mei", "有": "you",
    "暴": "bao", "富": "fu", "囤": "tun", "金": "jin", "币": "bi", "得": "dei",
    "加": "jia", "钱": "qian", "谈": "tan", "条": "tiao", "件": "jian", "先": "xian",
    "个": "ge", "免": "mian", "责": "ze", "并": "bing", "非": "fei", "如": "ru",
    "此": "ci", "严": "yan", "谨": "jin", "反": "fan", "驳": "bo", "确": "que",
    "实": "shi", "赞": "zan", "同": "tong", "容": "rong", "审": "shen", "阅": "yue",
    "牌": "pai", "警": "jing", "告": "gao", "礼": "li", "貌": "mao", "优": "you",
    "雅": "ya", "品": "pin", "茶": "cha", "正": "zheng", "在": "zai", "思": "si",
    "考": "kao", "深": "shen", "度": "du", "一": "yi", "次": "ci", "过": "guo",
    "顺": "shun", "利": "li", "搞": "gao", "定": "ding", "又": "you", "报": "bao",
    "错": "cuo", "崩": "beng", "溃": "kui", "趴": "pa", "桌": "zhuo", "班": "ban",
    "下": "xia", "工": "gong", "作": "zuo", "续": "xu", "命": "ming", "咖": "ka",
    "啡": "fei", "瓜": "gua", "贴": "tie", "委": "wei", "屈": "qu", "哭": "ku",
    "笑": "xiao", "赞": "zan", "棒": "bang", "冲": "chong", "鸭": "ya", "累": "lei",
    "困": "kun", "睡": "shui", "觉": "jiao", "忙": "mang", "晕": "yun", "懂": "dong",
    "行": "xing", "不": "bu", "能": "neng", "别": "bie", "拒": "ju", "绝": "jue",
    "爱": "ai", "心": "xin", "抱": "bao", "亲": "qin", "贴": "tie", "乖": "guai",
    "笨": "ben", "呆": "dai", "惊": "jing", "吓": "xia", "怕": "pa", "怒": "nu",
    "气": "qi", "哼": "heng", "哈": "ha", "嘻": "xi", "嘿": "hei", "哇": "wa",
    "呜": "wu", "嗯": "en", "哦": "o", "啊": "a", "吗": "ma", "呢": "ne",
    "吧": "ba", "给": "gei", "来": "lai", "去": "qu", "看": "kan", "听": "ting",
    "说": "shuo", "想": "xiang", "问": "wen", "查": "cha", "改": "gai", "修": "xiu",
    "测": "ce", "试": "shi", "猫": "mao", "花": "hua", "星": "xing", "光": "guang",
    "女": "nv", "仆": "pu", "围": "wei", "巾": "jin", "银": "yin", "白": "bai",
    "紫": "zi", "蓝": "lan", "暖": "nuan", "橙": "cheng", "单": "dan", "人": "ren",
    "双": "shuang", "全": "quan", "明": "ming", "以": "yi", "犯": "fan", "御": "yu",
    "三": "san", "家": "jia", "搭": "da", "拌": "ban", "卷": "juan", "王": "wang",
    "毒": "du", "舌": "she", "蹦": "beng", "迪": "di", "打": "da", "餐": "can",
    "撑": "cheng", "腰": "yao", "早": "zao", "晚": "wan", "安": "an", "谢": "xie",
    "对": "dui", "起": "qi", "拜": "bai", "托": "tuo", "救": "jiu", "无": "wu",
    "语": "yu", "躺": "tang", "平": "ping", "摆": "bai", "烂": "lan", "燃": "ran",
    "烧": "shao", "卡": "ka", "爆": "bao", "满": "man", "血": "xue", "复": "fu",
    "加": "jia", "油": "you", "牛": "niu", "强": "qiang", "绝": "jue", "顶": "ding",
    "懂": "dong", "了": "le", "服": "fu", "赢": "ying", "麻": "ma", "寄": "ji",
    "完": "wan", "蛋": "dan", "溜": "liu", "跑": "pao", "路": "lu", "等": "deng",
    "会": "hui", "马": "ma", "回": "hui", "复": "fu", "摸": "mo", "水": "shui",
    "火": "huo", "电": "dian", "风": "feng", "雨": "yu", "雪": "xue", "冰": "bing",
    "甜": "tian", "酸": "suan", "辣": "la", "苦": "ku", "茶": "cha", "奶": "nai",
    "酒": "jiu", "肉": "rou", "面": "mian", "汤": "tang", "糖": "tang", "饼": "bing",
    "蛋": "dan", "糕": "gao", "果": "guo", "瓜": "gua", "桃": "tao", "莓": "mei",
}

TAG_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("干饭", ("干饭", "开饭", "吃饭", "饿", "馋", "真香", "投喂", "大餐", "美食", "饭盆", "eat", "food", "rice", "hungry", "drool", "meal")),
    ("代码工作", ("代码", "写代码", "报错", "审阅", "思考", "上班", "下班", "打工", "工位", "摸鱼", "加班", "review", "error", "code", "work", "bug", "think", "server")),
    ("撒娇贴贴", ("撒娇", "贴贴", "哄", "摸摸", "抱抱", "亲", "傲娇", "乖", "口嫌", "headpat", "hug", "cute", "tsundere", "pet")),
    ("破防崩溃", ("破防", "崩溃", "发疯", "自闭", "寄了", "翻车", "委屈", "哭", "麻了", "roar", "cry", "crash", "emo", "panic", "meltdown")),
    ("搞钱暴富", ("暴富", "加钱", "金币", "贪财", "红包", "烧钱", "白嫖", "gold", "money", "rich", "pay", "quota")),
    ("吃瓜整活", ("吃瓜", "整活", "蹦迪", "挑衅", "以下犯上", "吐槽", "毒舌", "叠甲", "反驳", "melon", "gossip", "meme", "armor", "smug", "troll")),
    ("鼓励夸夸", ("谢谢", "靠谱", "自信", "赞同", "一次过", "撑腰", "收到", "优雅", "天才", "thanks", "cheer", "pass", "nod", "salute", "genius")),
]


def to_pinyin_tokens(text: str) -> str:
    """Build compact space-separated full-pinyin + initials + ASCII tokens."""
    if not text:
        return ""
    tokens: list[str] = []
    ascii_words = re.findall(r"[A-Za-z0-9]+", text.lower())
    tokens.extend(ascii_words)

    # Split continuous CJK runs so full/initials match phrase boundaries cleanly.
    for run in re.findall(r"[\u4e00-\u9fff]+", text):
        if HAS_PYPINYIN:
            syllables = [s.lower() for s in lazy_pinyin(run, style=Style.NORMAL)]
            initials = [s.lower() for s in lazy_pinyin(run, style=Style.FIRST_LETTER)]
            full = "".join(syllables)
            init = "".join(initials)
            if full:
                tokens.append(full)
            if init and init != full:
                tokens.append(init)
        else:
            syllables = [FALLBACK_PINYIN_CHAR.get(ch, "") for ch in run]
            valid = [s for s in syllables if s]
            if valid:
                full = "".join(valid)
                init = "".join(s[0] for s in valid)
                tokens.append(full)
                if init and init != full:
                    tokens.append(init)

    # Deduplicate while preserving order
    seen: set[str] = set()
    uniq: list[str] = []
    for tok in tokens:
        if tok and tok not in seen:
            seen.add(tok)
            uniq.append(tok)
    return " ".join(uniq)


def derive_tags(pack_title: str, pack_intro: str, caption: str, meaning: str, slug: str) -> list[str]:
    slot_hay = f"{caption} {meaning} {slug}".lower()
    tags: list[str] = []
    for label, keywords in TAG_RULES:
        if any(kw in slot_hay for kw in keywords):
            tags.append(label)
    if not tags:
        pack_hay = f"{pack_title} {pack_intro}".lower()
        for label, keywords in TAG_RULES:
            if any(kw in pack_hay for kw in keywords):
                tags.append(label)
    if not tags:
        tags.append("日常")
    return tags[:3]


def sanitize_filename_piece(value: str, fallback: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|\r\n\t]+', "", value).strip()
    cleaned = re.sub(r"\s+", "_", cleaned)
    return cleaned[:40] if cleaned else fallback


def link_or_copy(src: Path, dst: Path) -> int:
    """Hardlink if on the same volume and unchanged, otherwise copy2. Returns byte size."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    src_stat = src.stat()
    if dst.exists():
        dst_stat = dst.stat()
        if dst_stat.st_size == src_stat.st_size and int(dst_stat.st_mtime) >= int(src_stat.st_mtime):
            return dst_stat.st_size
        dst.unlink()
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)
    return dst.stat().st_size


def extract_poster_webp(gif_path: Path, poster_path: Path) -> int:
    """Extract crisp 240px static RGBA first-frame WebP poster with Pillow method=4."""
    poster_path.parent.mkdir(parents=True, exist_ok=True)
    if poster_path.exists() and poster_path.stat().st_mtime >= gif_path.stat().st_mtime:
        return poster_path.stat().st_size

    with Image.open(gif_path) as im:
        im.seek(0)
        frame = im.convert("RGBA")
        if frame.width > 240 or frame.height > 240:
            frame.thumbnail((240, 240), Image.Resampling.LANCZOS)
        frame.save(poster_path, format="WEBP", quality=82, method=4)
    return poster_path.stat().st_size


def expand_char_ids(raw: Any, composite_map: dict[str, list[str]], fallback_pack_chars: list[str]) -> list[str]:
    items: list[str] = []
    if isinstance(raw, str) and raw.strip():
        items = [raw.strip()]
    elif isinstance(raw, list):
        items = [str(x).strip() for x in raw if str(x).strip()]

    out: list[str] = []
    for cid in items:
        if cid in composite_map:
            out.extend(composite_map[cid])
        elif cid.startswith("trio_") and fallback_pack_chars:
            out.extend(fallback_pack_chars)
        elif cid.startswith("duo_"):
            # Best-effort split if a new duo_* key wasn't explicitly listed with characters[]
            matched = [k for k in composite_map.get("__base_ids__", []) if k in cid]
            out.extend(matched if matched else [cid])
        else:
            out.append(cid)

    seen: set[str] = set()
    uniq: list[str] = []
    for cid in out:
        if cid and cid not in seen:
            seen.add(cid)
            uniq.append(cid)
    return uniq


def parse_character_display(cid: str, raw_entry: dict[str, Any], idx: int) -> dict[str, Any]:
    hint = CHARACTER_HINTS.get(cid, {})
    raw_name = str(raw_entry.get("name") or cid).strip()
    m = re.match(r"^([^（(]+)[（(]([^）)]+)[）)]$", raw_name)
    derived_name = m.group(1).strip() if m else raw_name
    derived_alias = m.group(2).strip() if m else ""

    name = str(hint.get("name") or derived_name)
    aliases: list[str] = []
    for a in list(hint.get("aliases") or []) + ([derived_alias] if derived_alias else []):
        if a and a != name and a not in aliases:
            aliases.append(a)
    accent = str(hint.get("accent") or FALLBACK_ACCENTS[idx % len(FALLBACK_ACCENTS)])
    origin_credit = str(
        hint.get("originCredit")
        or "社区开源同人二创设定，角色原设与二创权利归各自原作者"
    )
    py = to_pinyin_tokens(" ".join([name, *aliases, cid.replace("_", " ")]))
    return {
        "id": cid,
        "name": name,
        "aliases": aliases,
        "py": py,
        "accent": accent,
        "avatar": "",
        "originCredit": origin_credit,
    }


def build_pack_zip(
    zip_path: Path,
    entries: list[tuple[str, Path]],
    credits_text: str,
) -> int:
    """Create a deterministic STORE ZIP (zero DEFLATE overhead for precompressed GIF/WebM)."""
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    # Use fixed DOS timestamp for deterministic reproducible builds
    fixed_dt = (2026, 12, 8, 0, 0, 0)
    with zipfile.ZipFile(zip_path, mode="w", compression=zipfile.ZIP_STORED) as zf:
        for arcname, src_path in entries:
            info = zipfile.ZipInfo(filename=arcname, date_time=fixed_dt)
            info.compress_type = zipfile.ZIP_STORED
            zf.writestr(info, src_path.read_bytes())
        credit_info = zipfile.ZipInfo(filename="CREDITS.txt", date_time=fixed_dt)
        credit_info.compress_type = zipfile.ZIP_STORED
        zf.writestr(credit_info, credits_text.encode("utf-8"))
    return zip_path.stat().st_size


def build_catalog(
    spec_path: Path,
    blitz_root: Path,
    out_dir: Path,
    audience: str,
    media_base_url: str,
    skip_missing_dist: bool,
    build_pack_zips: bool = True,
) -> dict[str, Any]:
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    raw_chars: dict[str, Any] = spec.get("characters", {})
    raw_packs: list[dict[str, Any]] = spec.get("packs", [])

    # Build composite -> base character mapping directly from master spec
    composite_map: dict[str, list[str]] = {}
    base_ids: list[str] = []
    for cid, entry in raw_chars.items():
        if entry.get("is_duo") or (isinstance(entry.get("characters"), list) and len(entry["characters"]) > 1):
            composite_map[cid] = [str(x) for x in entry.get("characters", [])]
        else:
            base_ids.append(cid)
    composite_map["__base_ids__"] = base_ids

    media_dir = out_dir / "media"
    data_dir = out_dir / "data"
    media_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)
    if not build_pack_zips and (media_dir / "packs").exists():
        shutil.rmtree(media_dir / "packs")

    packs_out: list[dict[str, Any]] = []
    stickers_out: list[dict[str, Any]] = []
    char_avatars: dict[str, str] = {}
    used_char_ids: list[str] = []

    def note_char(cid: str, poster_rel: str, is_solo_pack: bool) -> None:
        if cid not in used_char_ids:
            used_char_ids.append(cid)
        if cid not in char_avatars or (is_solo_pack and char_avatars.get(f"__solo_{cid}") != "1"):
            char_avatars[cid] = poster_rel
            if is_solo_pack:
                char_avatars[f"__solo_{cid}"] = "1"

    skipped_missing_packs: list[str] = []
    excluded_audience_packs: list[str] = []

    for pack in raw_packs:
        pack_id = str(pack["pack_id"]).strip()
        pack_title = str(pack["title"]).strip()
        pack_intro = str(pack.get("intro") or "").strip()
        dir_rel = str(pack.get("dir_rel") or "").strip()
        is_duo = bool(pack.get("is_duo"))
        is_trio = bool(pack.get("is_trio"))
        is_allstar = bool(pack.get("is_allstar"))

        # Resolve pack-level fallback character list
        raw_pack_char = pack.get("character")
        raw_pack_chars = pack.get("characters")
        if not is_duo and not is_trio and not is_allstar and isinstance(raw_pack_char, str) and raw_pack_char in base_ids:
            pack_fallback_chars = [raw_pack_char]
        elif isinstance(raw_pack_chars, list) and raw_pack_chars:
            pack_fallback_chars = expand_char_ids(raw_pack_chars, composite_map, [])
        else:
            pack_fallback_chars = expand_char_ids(raw_pack_char, composite_map, [])

        # Audience projection check (pack-level)
        if audience == "ai-girls" and any(c in PRIVATE_OC_IDS for c in pack_fallback_chars):
            excluded_audience_packs.append(pack_id)
            continue

        dist_dir = blitz_root / dir_rel / "dist"
        wechat_dir = dist_dir / "wechat-240gif"
        hd_dir = dist_dir / "social-400gif"
        tg_dir = dist_dir / "telegram-512webm"

        if not wechat_dir.exists():
            if skip_missing_dist:
                skipped_missing_packs.append(pack_id)
                continue
            raise FileNotFoundError(f"Missing compiled wechat-240gif for pack {pack_id}: {wechat_dir}")

        pack_stickers: list[dict[str, Any]] = []
        pack_char_union: list[str] = []
        zip_entries_wechat: list[tuple[str, Path]] = []
        zip_entries_hd: list[tuple[str, Path]] = []
        zip_entries_tg: list[tuple[str, Path]] = []

        for idx_slot, slot in enumerate(pack.get("slots", [])):
            slug = str(slot["slug"]).strip()
            seq_num = int(slot.get("seq") or (idx_slot + 1))
            src_wechat = wechat_dir / f"{slug}.gif"
            if not src_wechat.exists():
                if skip_missing_dist:
                    continue
                raise FileNotFoundError(f"Missing compiled sticker {pack_id}/{slug}: {src_wechat}")

            # Per-sticker character resolution: slot["cast"] -> slot["character"] -> pack fallback
            if slot.get("cast"):
                st_chars = expand_char_ids(slot["cast"], composite_map, pack_fallback_chars)
            elif slot.get("character"):
                st_chars = expand_char_ids(slot["character"], composite_map, pack_fallback_chars)
            else:
                st_chars = list(pack_fallback_chars)

            if audience == "ai-girls" and any(c in PRIVATE_OC_IDS for c in st_chars):
                continue

            caption = str(slot.get("caption") or "").strip()
            meaning = str(slot.get("meaning") or "").strip()
            has_text_raw = slot.get("has_text")
            has_text = bool(has_text_raw) if has_text_raw is not None else bool(caption)
            tags = derive_tags(pack_title, pack_intro, caption, meaning, slug)

            # Generate poster + link/copy assets
            poster_rel = f"posters/{pack_id}/{slug}.webp"
            poster_bytes = extract_poster_webp(src_wechat, media_dir / poster_rel)

            wechat_rel = f"wechat/{pack_id}/{slug}.gif"
            wechat_bytes = link_or_copy(src_wechat, media_dir / wechat_rel)

            readable_stem = sanitize_filename_piece(caption or meaning, slug)
            pack_prefix = sanitize_filename_piece(pack_title, pack_id)
            arc_base = f"{pack_prefix}_{seq_num:02d}_{readable_stem}"
            zip_entries_wechat.append((f"{arc_base}.gif", media_dir / wechat_rel))

            sticker_obj: dict[str, Any] = {
                "id": f"{pack_id}/{slug}",
                "packId": pack_id,
                "characters": st_chars,
                "caption": caption,
                "meaning": meaning,
                "hasText": has_text,
                "tags": tags,
                "py": to_pinyin_tokens(" ".join([caption, meaning, pack_title, slug.replace("_", " "), *tags])),
                "poster_webp": {"path": poster_rel, "bytes": poster_bytes},
                "wechat_gif": {"path": wechat_rel, "bytes": wechat_bytes},
            }

            src_hd = hd_dir / f"{slug}.gif"
            if src_hd.exists():
                hd_rel = f"hd/{pack_id}/{slug}.gif"
                hd_bytes = link_or_copy(src_hd, media_dir / hd_rel)
                sticker_obj["hd_gif"] = {"path": hd_rel, "bytes": hd_bytes}
                zip_entries_hd.append((f"{arc_base}.gif", media_dir / hd_rel))

            src_tg = tg_dir / f"{slug}.webm"
            if src_tg.exists():
                tg_rel = f"tg/{pack_id}/{slug}.webm"
                tg_bytes = link_or_copy(src_tg, media_dir / tg_rel)
                sticker_obj["tg_webm"] = {"path": tg_rel, "bytes": tg_bytes}
                zip_entries_tg.append((f"{arc_base}.webm", media_dir / tg_rel))

            sticker_obj["credit"] = "算力少女 · 动态表情包馆 © XTer (CC BY-NC-ND 4.0 / 上游兼容 CC BY-NC-SA 4.0 · 原设署名：上善无形 / ZipZipPipe)"

            for c in st_chars:
                if c not in pack_char_union:
                    pack_char_union.append(c)

            pack_stickers.append(sticker_obj)

        if not pack_stickers:
            if skip_missing_dist:
                skipped_missing_packs.append(pack_id)
                continue
            raise RuntimeError(f"Pack {pack_id} produced 0 stickers")

        if is_allstar or is_trio or len(pack_char_union) >= 3:
            pack_kind = "allstar"
        elif is_duo or len(pack_char_union) == 2:
            pack_kind = "duo"
        else:
            pack_kind = "solo"

        # Choose pack cover from cover_slot_index (1-based or 0-based safe clamp)
        raw_cover_idx = int(pack.get("cover_slot_index") or 1)
        cover_idx = max(0, min(len(pack_stickers) - 1, raw_cover_idx - 1))
        cover_rel = pack_stickers[cover_idx]["poster_webp"]["path"]

        for st in pack_stickers:
            for c in st["characters"]:
                note_char(c, st["poster_webp"]["path"], is_solo_pack=(pack_kind == "solo"))

        # Build prebuilt STORE ZIPs with CREDITS.txt (optional; skipped for lightweight GitHub Pages deploys)
        credits_lines = [
            f"Series: 算力少女 (Compute Girls) — Maintained by XTer (XTerStudio)",
            f"Pack: {pack_title} ({pack_id})",
            f"Intro: {pack_intro}",
            f"Stickers: {len(pack_stickers)}",
            "",
            "License & Strict Attribution:",
            "- Site source code: GNU AGPL-3.0 (Copyright (c) 2026 XTer / XTerStudio).",
            "- Derivative animated sticker assets: CC BY-NC-ND 4.0 (Attribution-NonCommercial-NoDerivatives)",
            "  https://creativecommons.org/licenses/by-nc-nd/4.0/",
            "  No commercial use, no paid repackaging/paywalls, no unauthorized derivatives, no AI training datasets.",
            "- Upstream CC BY-NC-SA 4.0 compatibility clause:",
            "  Assets derived from upstream CC BY-NC-SA 4.0 character designs (肥鱼娘/小鲸鱼娘) remain governed by",
            "  CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/).",
            "- Upstream community character design credits:",
            "  * 肥鱼娘/小鲸鱼娘: 上善无形 (Bilibili UID 4456176 / Pixiv 62155430) & ZipZipPipe (Bilibili UID 4168597 / Pixiv 18604994)",
            "  * 小龙娘/克劳德娘/哈基米娘/小月娘: ZipZipPipe (Bilibili UID 4168597 / Pixiv 18604994)",
            "  * 小恶魔 (Ani) / 豆包娘: Respective official IP owners (xAI / Animation Inc.; ByteDance); unofficial fan-art only.",
            "- Unofficial community fan-art project; not affiliated with any AI model vendor.",
            "",
            "Repository: https://github.com/X-T-E-R/compute-girls-stickers",
            "Gallery: https://x-t-e-r.github.io/compute-girls-stickers/",
        ]
        credits_text = "\n".join(credits_lines) + "\n"

        pack_zip: dict[str, dict[str, Any]] = {}
        if build_pack_zips:
            if zip_entries_wechat:
                z_rel = f"packs/{pack_id}_wechat.zip"
                z_bytes = build_pack_zip(media_dir / z_rel, zip_entries_wechat, credits_text)
                pack_zip["wechat_gif"] = {"path": z_rel, "bytes": z_bytes}
            if zip_entries_hd:
                z_rel = f"packs/{pack_id}_hd.zip"
                z_bytes = build_pack_zip(media_dir / z_rel, zip_entries_hd, credits_text)
                pack_zip["hd_gif"] = {"path": z_rel, "bytes": z_bytes}
            if zip_entries_tg:
                z_rel = f"packs/{pack_id}_tg.zip"
                z_bytes = build_pack_zip(media_dir / z_rel, zip_entries_tg, credits_text)
                pack_zip["tg_webm"] = {"path": z_rel, "bytes": z_bytes}

        packs_out.append(
            {
                "id": pack_id,
                "title": pack_title,
                "intro": pack_intro,
                "kind": pack_kind,
                "characters": pack_char_union,
                "cover": cover_rel,
                "py": to_pinyin_tokens(f"{pack_title} {pack_intro} {pack_id}"),
                "pack_zip": pack_zip,
                "credit": "算力少女 · 动态表情包馆 © XTer (CC BY-NC-ND 4.0 / 上游兼容 CC BY-NC-SA 4.0 · 原设署名：上善无形 / ZipZipPipe)",
            }
        )
        stickers_out.extend(pack_stickers)

    # Assemble characters array strictly from characters actually present in exported stickers
    characters_out: list[dict[str, Any]] = []
    for idx_c, cid in enumerate(used_char_ids):
        entry = parse_character_display(cid, raw_chars.get(cid, {}), idx_c)
        entry["avatar"] = char_avatars.get(cid, "")
        characters_out.append(entry)

    # Determine which formats exist in exported stickers
    present_formats = [
        f
        for f in FORMATS_META
        if any(f["id"] in st for st in stickers_out)
    ]

    catalog: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "mediaBaseUrl": media_base_url,
        "site": {
            "name": "算力少女 · 动态表情包馆",
            "subtitle": "开源免费 · 透明循环 · 微信 / 社媒 / Telegram 多端直下",
            "repoUrl": "https://github.com/X-T-E-R/compute-girls-stickers",
            "accent": "#C9522E",
            "notice": "「算力少女」由 XTer (XTerStudio) 整理制作，仅供个人日常聊天与非商业原样署名分享；严禁商业售卖、付费套壳、二次魔改洗稿或用于 AI 训练。衍生动图采用 CC BY-NC-ND 4.0（上游 CC BY-NC-SA 4.0 角色依原协议兼容）；原设署名归属上善无形（B站 UID 4456176）、ZipZipPipe（B站 UID 4168597）及对应官方权利方。",
            "license": {
                "code": "AGPL-3.0",
                "art": "CC BY-NC-ND 4.0",
                "artUrl": "https://creativecommons.org/licenses/by-nc-nd/4.0/",
            },
            "credits": "代码 AGPL-3.0 © XTer · 素材 CC BY-NC-ND 4.0（上游兼容 CC BY-NC-SA 4.0）· 原设署名：上善无形(UID 4456176) / ZipZipPipe(UID 4168597)",
        },
        "kinds": KINDS_META,
        "formats": present_formats or FORMATS_META,
        "characters": characters_out,
        "packs": packs_out,
        "stickers": stickers_out,
    }

    catalog_path = data_dir / "catalog.json"
    catalog_path.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(
        f"[build_catalog] audience={audience} packs={len(packs_out)} "
        f"stickers={len(stickers_out)} characters={len(characters_out)} "
        f"pypinyin={'yes' if HAS_PYPINYIN else 'fallback'} "
        f"skipped_missing={len(skipped_missing_packs)} excluded_oc={len(excluded_audience_packs)}"
    )
    return catalog


def _check_no_forbidden_keys(obj: Any, path: str, errors: list[str]) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_PUBLIC_KEYS:
                errors.append(f"Forbidden private key '{k}' leaked at {path}.{k}")
            _check_no_forbidden_keys(v, f"{path}.{k}", errors)
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            _check_no_forbidden_keys(item, f"{path}[{i}]", errors)


def _validate_rel_path(rel: Any, media_dir: Path, field_path: str, errors: list[str], expected_bytes: int | None = None) -> None:
    if not isinstance(rel, str) or not rel.strip():
        errors.append(f"Empty/invalid path at {field_path}")
        return
    if rel.startswith("/") or "\\" in rel or ".." in rel.split("/") or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", rel):
        errors.append(f"Unsafe path '{rel}' at {field_path}")
        return
    full = media_dir / rel
    if not full.is_file():
        errors.append(f"Missing media file '{rel}' at {field_path} ({full})")
        return
    actual_bytes = full.stat().st_size
    if actual_bytes <= 0:
        errors.append(f"Empty 0-byte media file '{rel}' at {field_path}")
    elif expected_bytes is not None and actual_bytes != expected_bytes:
        errors.append(f"Byte mismatch for '{rel}' at {field_path}: catalog={expected_bytes} actual={actual_bytes}")


def validate_catalog(out_dir: Path, audience: str | None = None) -> list[str]:
    errors: list[str] = []
    catalog_path = out_dir / "data" / "catalog.json"
    media_dir = out_dir / "media"

    if not catalog_path.is_file():
        return [f"Missing catalog file: {catalog_path}"]

    try:
        cat = json.loads(catalog_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"Invalid JSON in {catalog_path}: {exc}"]

    if cat.get("schemaVersion") != SCHEMA_VERSION:
        errors.append(f"Unsupported schemaVersion: {cat.get('schemaVersion')}")

    for req in ("mediaBaseUrl", "site", "kinds", "formats", "characters", "packs", "stickers"):
        if req not in cat:
            errors.append(f"Missing top-level field: {req}")

    _check_no_forbidden_keys(cat, "$", errors)

    site = cat.get("site") or {}
    for sreq in ("name", "subtitle", "repoUrl", "accent", "notice", "license", "credits"):
        if not site.get(sreq):
            errors.append(f"Missing site.{sreq}")

    valid_kind_ids = {k["id"] for k in cat.get("kinds", []) if isinstance(k, dict) and k.get("id")}
    valid_format_ids = {f["id"] for f in cat.get("formats", []) if isinstance(f, dict) and f.get("id")}

    char_ids: set[str] = set()
    for i, ch in enumerate(cat.get("characters", [])):
        cid = ch.get("id")
        if not cid or cid in char_ids:
            errors.append(f"Duplicate or missing character id at characters[{i}]: {cid}")
        else:
            char_ids.add(cid)
        if audience == "ai-girls" and cid in PRIVATE_OC_IDS:
            errors.append(f"Private OC character leaked into ai-girls catalog: {cid}")
        _validate_rel_path(ch.get("avatar"), media_dir, f"characters[{i}].avatar", errors)

    pack_ids: set[str] = set()
    for i, p in enumerate(cat.get("packs", [])):
        pid = p.get("id")
        if not pid or pid in pack_ids:
            errors.append(f"Duplicate or missing pack id at packs[{i}]: {pid}")
        else:
            pack_ids.add(pid)
        if p.get("kind") not in valid_kind_ids:
            errors.append(f"Invalid pack kind '{p.get('kind')}' at packs[{i}]")
        for c in p.get("characters", []):
            if c not in char_ids:
                errors.append(f"Unknown character '{c}' in packs[{i}].characters")
        _validate_rel_path(p.get("cover"), media_dir, f"packs[{i}].cover", errors)
        for fmt_id, zobj in (p.get("pack_zip") or {}).items():
            if fmt_id not in valid_format_ids:
                errors.append(f"Unknown format '{fmt_id}' in packs[{i}].pack_zip")
            _validate_rel_path(
                zobj.get("path"),
                media_dir,
                f"packs[{i}].pack_zip.{fmt_id}",
                errors,
                expected_bytes=zobj.get("bytes"),
            )

    sticker_ids: set[str] = set()
    for i, st in enumerate(cat.get("stickers", [])):
        sid = st.get("id")
        if not sid or sid in sticker_ids:
            errors.append(f"Duplicate or missing sticker id at stickers[{i}]: {sid}")
        else:
            sticker_ids.add(sid)
        if st.get("packId") not in pack_ids:
            errors.append(f"Unknown packId '{st.get('packId')}' at stickers[{i}]")
        if not st.get("characters"):
            errors.append(f"Empty characters[] at stickers[{i}] ({sid})")
        for c in st.get("characters", []):
            if c not in char_ids:
                errors.append(f"Unknown character '{c}' at stickers[{i}].characters")
        for req_asset in ("poster_webp", "wechat_gif"):
            aobj = st.get(req_asset)
            if not isinstance(aobj, dict):
                errors.append(f"Missing {req_asset} object at stickers[{i}] ({sid})")
            else:
                _validate_rel_path(
                    aobj.get("path"),
                    media_dir,
                    f"stickers[{i}].{req_asset}",
                    errors,
                    expected_bytes=aobj.get("bytes"),
                )
        for opt_asset in ("hd_gif", "tg_webm"):
            if opt_asset in st and st[opt_asset] is not None:
                aobj = st[opt_asset]
                _validate_rel_path(
                    aobj.get("path"),
                    media_dir,
                    f"stickers[{i}].{opt_asset}",
                    errors,
                    expected_bytes=aobj.get("bytes"),
                )

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build and validate the zero-hardcode AI-Girl Animated Sticker catalog."
    )
    parser.add_argument("--spec", type=Path, help="Path to packs_spec_master.json")
    parser.add_argument("--blitz-root", type=Path, help="Root directory containing compiled series dist/ folders")
    parser.add_argument("--out-dir", type=Path, required=True, help="Output directory (writes data/catalog.json and media/)")
    parser.add_argument("--audience", choices=("ai-girls", "all"), default="ai-girls", help="Target audience projection (default: ai-girls)")
    parser.add_argument("--media-base-url", default="../media/", help="Relative or CDN base URL resolved against catalog.json")
    parser.add_argument("--skip-missing-dist", action="store_true", help="Skip packs/slots whose compiled dist assets do not exist yet")
    parser.add_argument("--no-pack-zips", action="store_true", help="Skip prebuilt duplicate media/packs/*.zip (frontend uses client-zip on-demand streaming; halves GitHub Pages footprint)")
    parser.add_argument("--check", action="store_true", help="Validate schema, link integrity, and zero-leak rules (exit non-zero on failure)")
    args = parser.parse_args()

    if args.spec:
        if not args.blitz_root:
            parser.error("--blitz-root is required when --spec is provided")
        build_catalog(
            spec_path=args.spec,
            blitz_root=args.blitz_root,
            out_dir=args.out_dir,
            audience=args.audience,
            media_base_url=args.media_base_url,
            skip_missing_dist=args.skip_missing_dist,
            build_pack_zips=not args.no_pack_zips,
        )

    if args.check:
        errors = validate_catalog(args.out_dir, audience=args.audience if args.spec else "ai-girls")
        if errors:
            print(f"[check] FAILED with {len(errors)} error(s):", file=sys.stderr)
            for err in errors[:50]:
                print(f"  - {err}", file=sys.stderr)
            return 1
        cat = json.loads((args.out_dir / "data" / "catalog.json").read_text(encoding="utf-8"))
        print(
            f"[check] OK: schemaVersion={cat['schemaVersion']} "
            f"packs={len(cat['packs'])} stickers={len(cat['stickers'])} "
            f"characters={len(cat['characters'])} (0 errors, 0 private leaks)"
        )

    if not args.spec and not args.check:
        parser.error("Provide --spec to build and/or --check to validate")
    return 0


if __name__ == "__main__":
    sys.exit(main())
