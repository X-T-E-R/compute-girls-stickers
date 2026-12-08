export interface AssetRef {
  path: string;
  bytes: number;
}

export interface SiteLicense {
  code: string;
  art: string;
  artUrl: string;
}

export interface SiteMeta {
  name: string;
  subtitle: string;
  repoUrl: string;
  accent: string;
  notice: string;
  license: SiteLicense;
  credits: string;
}

export interface KindMeta {
  id: string;
  label: string;
}

export interface FormatMeta {
  id: string;
  label: string;
  shortLabel: string;
  ext: string;
  mime: string;
  desc: string;
}

export interface CharacterMeta {
  id: string;
  name: string;
  aliases: string[];
  py: string;
  accent: string;
  avatar: string;
  originCredit: string;
}

export interface PackMeta {
  id: string;
  title: string;
  intro: string;
  kind: string;
  characters: string[];
  cover: string;
  py: string;
  pack_zip: Record<string, AssetRef>;
  credit: string;
}

export interface StickerItem {
  id: string;
  packId: string;
  characters: string[];
  caption: string;
  meaning: string;
  hasText: boolean;
  tags: string[];
  py: string;
  poster_webp: AssetRef;
  wechat_gif: AssetRef;
  hd_gif?: AssetRef;
  tg_webm?: AssetRef;
  credit?: string;
}

export interface CatalogData {
  schemaVersion: number;
  generatedAt?: string;
  mediaBaseUrl: string;
  site: SiteMeta;
  kinds: KindMeta[];
  formats: FormatMeta[];
  characters: CharacterMeta[];
  packs: PackMeta[];
  stickers: StickerItem[];
}

export type StageBg = 'light' | 'dark' | 'checker';
export type TextFilter = 'all' | 'text' | 'notext';
export type NavScope = 'pack' | 'all' | 'fav' | 'random';

export interface FilterState {
  scope: NavScope;
  pack: string;
  q: string;
  chars: string[];
  kind: string;
  text: TextFilter;
  tag: string;
  bg: StageBg;
  fmt: string;
}

export interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'warn';
}
