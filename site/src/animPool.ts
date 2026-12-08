/**
 * AnimationPool v2 — Unified Active-Animation Pool & Progressive Batch Upgrader.
 *
 * Physical memory & smoothness rules (measured on 240x240 14-frame wechat_gif):
 * - Small views (<= 16 stickers: single album / favorites / random 16 / small search):
 *   - Desktop (>= 1024px): auto-plays all <= 16 stickers progressively in 4-card batches
 *     prioritizing viewport center (~49.22 MiB RGBA buffer — smooth & instant).
 *   - Mobile (< 1024px): caps concurrent animations at 6 visible cards via shared
 *     IntersectionObserver (~18.46 MiB RGBA, visually 100% alive in viewport).
 * - Large views (> 16 stickers, e.g. All 592):
 *   - Static 240px poster_webp by default; 80ms hover/focus preview;
 *   - Optional manual autoplay capped at 8 (desktop) / 4 (mobile).
 * - Separates desiredIds from activatedIds and coalesces register/unregister bursts
 *   via queueMicrotask so mid-batch scrolls/hovers never strand Batch 2-4 cards and
 *   stale listeners from unmounted cards are never invoked.
 */

type Listener = (active: boolean) => void;

export type PoolSizeMode = 'small' | 'large';

interface CardEntry {
  id: string;
  el: HTMLElement;
  gifHref: string;
  listener: Listener;
  visible: boolean;
  ratio: number;
}

const PRELOAD_LRU_LIMIT = 256;
const preloadedUrls = new Set<string>();
const inflightPreloads = new Map<string, Promise<void>>();

function recordPreloaded(href: string): void {
  if (preloadedUrls.has(href)) {
    preloadedUrls.delete(href);
  }
  preloadedUrls.add(href);
  if (preloadedUrls.size > PRELOAD_LRU_LIMIT) {
    const oldest = preloadedUrls.values().next().value;
    if (oldest) preloadedUrls.delete(oldest);
  }
}

export function preloadImage(href: string): Promise<void> {
  if (preloadedUrls.has(href)) return Promise.resolve();
  const existing = inflightPreloads.get(href);
  if (existing) return existing;
  const p = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      recordPreloaded(href);
      inflightPreloads.delete(href);
      resolve();
    };
    img.onerror = () => {
      inflightPreloads.delete(href);
      resolve();
    };
    img.src = href;
  });
  inflightPreloads.set(href, p);
  return p;
}

function isSaveDataEnabled(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData);
}

class AnimationPool {
  private entries = new Map<string, CardEntry>();
  private elToId = new WeakMap<Element, string>();
  private observer: IntersectionObserver | null = null;
  private desiredIds = new Set<string>();
  private desiredOrder: CardEntry[] = [];
  private activatedIds = new Set<string>();
  private manualId: string | null = null;
  private manualTimer: number | null = null;
  private sizeMode: PoolSizeMode = 'small';
  private userAutoPlay = true;
  private pausedByModal = false;
  private reducedMotion = false;
  private batchRunning = false;
  private reconcileQueued = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const rmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = rmQuery.matches;
      rmQuery.addEventListener?.('change', (ev) => {
        this.reducedMotion = ev.matches;
        this.scheduleReconcile();
      });

      document.addEventListener('visibilitychange', () => {
        this.scheduleReconcile();
      });
    }
  }

  private scheduleReconcile(): void {
    if (this.reconcileQueued) return;
    this.reconcileQueued = true;
    queueMicrotask(() => {
      this.reconcileQueued = false;
      this.reconcile();
    });
  }

  private ensureObserver(): IntersectionObserver | null {
    if (this.observer || typeof IntersectionObserver === 'undefined') {
      return this.observer;
    }
    this.observer = new IntersectionObserver(
      (records) => {
        for (const rec of records) {
          const id = this.elToId.get(rec.target);
          if (!id) continue;
          const entry = this.entries.get(id);
          if (!entry || entry.el !== rec.target) continue;
          entry.visible = rec.isIntersecting;
          entry.ratio = rec.intersectionRatio;
        }
        this.scheduleReconcile();
      },
      {
        rootMargin: '40px 0px 40px 0px',
        threshold: [0, 0.2, 0.5],
      },
    );
    return this.observer;
  }

  private isDesktop(): boolean {
    return typeof window !== 'undefined' && window.innerWidth >= 1024;
  }

  private getAutoCap(): number {
    if (this.sizeMode === 'small') {
      return this.isDesktop() ? 16 : 6;
    }
    return this.isDesktop() ? 8 : 4;
  }

  private rankCandidates(limit: number, includeOffscreenForSmallDesktop: boolean): CardEntry[] {
    const vpCenter = window.innerHeight * 0.45;
    const ranked: Array<{ entry: CardEntry; priority: number; dist: number }> = [];

    for (const entry of this.entries.values()) {
      const rect = entry.el.getBoundingClientRect();
      const inVp = entry.visible || (rect.bottom > -40 && rect.top < window.innerHeight + 40);
      if (!inVp && !includeOffscreenForSmallDesktop) continue;
      const mid = rect.top + rect.height / 2;
      ranked.push({
        entry,
        priority: inVp ? 0 : 1,
        dist: Math.abs(mid - vpCenter),
      });
    }

    ranked.sort((a, b) => a.priority - b.priority || a.dist - b.dist);
    return ranked.slice(0, limit).map((r) => r.entry);
  }

  register(id: string, el: HTMLElement, gifHref: string, listener: Listener): () => void {
    const entry: CardEntry = {
      id,
      el,
      gifHref,
      listener,
      visible: false,
      ratio: 0,
    };
    this.entries.set(id, entry);
    this.activatedIds.delete(id);
    this.elToId.set(el, id);
    this.ensureObserver()?.observe(el);
    this.scheduleReconcile();

    return () => {
      this.observer?.unobserve(el);
      if (this.entries.get(id) === entry) {
        this.entries.delete(id);
        this.activatedIds.delete(id);
        this.desiredIds.delete(id);
        if (this.manualId === id) {
          this.clearManual(id);
        }
        this.scheduleReconcile();
      }
    };
  }

  configure(mode: PoolSizeMode, autoPlayEnabled: boolean): void {
    this.sizeMode = mode;
    this.userAutoPlay = autoPlayEnabled;
    this.scheduleReconcile();
  }

  setModalPaused(paused: boolean): void {
    this.pausedByModal = paused;
    this.scheduleReconcile();
  }

  requestManual(id: string): void {
    if (this.manualTimer !== null) {
      window.clearTimeout(this.manualTimer);
      this.manualTimer = null;
    }
    this.manualTimer = window.setTimeout(() => {
      this.manualTimer = null;
      const entry = this.entries.get(id);
      if (!entry) return;
      this.manualId = id;
      void preloadImage(entry.gifHref).then(() => {
        if (this.manualId === id && this.entries.get(id) === entry) {
          this.scheduleReconcile();
        }
      });
    }, 80);
  }

  clearManual(id: string): void {
    if (this.manualTimer !== null) {
      window.clearTimeout(this.manualTimer);
      this.manualTimer = null;
    }
    if (this.manualId === id) {
      this.manualId = null;
      this.scheduleReconcile();
    }
  }

  private reconcile(): void {
    const nextOrder: CardEntry[] = [];
    const nextIds = new Set<string>();
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const allowAuto = this.userAutoPlay && !this.reducedMotion && !isSaveDataEnabled();

    if (!hidden && !this.pausedByModal) {
      const cap = this.getAutoCap();

      // Priority 1: Explicit hover/focus
      if (this.manualId) {
        const manualEntry = this.entries.get(this.manualId);
        if (manualEntry) {
          nextIds.add(manualEntry.id);
          nextOrder.push(manualEntry);
        }
      }

      // Priority 2: Automatic pool (small view = all <=16 desktop / 6 mobile; large view = 8 desktop / 4 mobile when toggled)
      if (allowAuto) {
        const includeAllSmall = this.sizeMode === 'small' && this.isDesktop();
        const picked = this.rankCandidates(cap, includeAllSmall);
        for (const entry of picked) {
          if (nextIds.size >= cap) break;
          if (!nextIds.has(entry.id)) {
            nextIds.add(entry.id);
            nextOrder.push(entry);
          }
        }
      }
    }

    // Deactivate any currently activated card no longer in nextIds
    for (const id of Array.from(this.activatedIds)) {
      if (!nextIds.has(id)) {
        this.activatedIds.delete(id);
        this.entries.get(id)?.listener(false);
      }
    }

    this.desiredIds = nextIds;
    this.desiredOrder = nextOrder;

    // Single serialized 4-card batch drainer guarantees strict <= 4 pool concurrency
    // even under mid-batch scrolls/hovers without ever stranding pending cards.
    if (!this.batchRunning) {
      void this.drainBatches();
    }
  }

  private async drainBatches(): Promise<void> {
    if (this.batchRunning) return;
    this.batchRunning = true;
    const BATCH_SIZE = 4;

    try {
      while (true) {
        const batch: CardEntry[] = [];
        for (const entry of this.desiredOrder) {
          if (
            this.entries.get(entry.id) === entry &&
            this.desiredIds.has(entry.id) &&
            !this.activatedIds.has(entry.id)
          ) {
            batch.push(entry);
            if (batch.length >= BATCH_SIZE) break;
          }
        }
        if (batch.length === 0) break;

        await Promise.all(
          batch.map(async (entry) => {
            await preloadImage(entry.gifHref);
            if (
              this.entries.get(entry.id) === entry &&
              this.desiredIds.has(entry.id) &&
              !this.activatedIds.has(entry.id)
            ) {
              this.activatedIds.add(entry.id);
              entry.listener(true);
            }
          }),
        );
      }
    } finally {
      this.batchRunning = false;
    }
  }
}

export const animPool = new AnimationPool();
