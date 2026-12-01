import { NgTemplateOutlet } from '@angular/common';
import { afterEveryRender, afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal, TemplateRef } from '@angular/core';

export interface KxVirtualItemContext<T> { $implicit: T; index: number; }
export type KxVirtualItemKey = string | number;

/** Fixed-height supplied-item windowing, not a data grid or a variable-height layout engine. */
@Component({
  selector: 'kx-virtual-list', imports: [NgTemplateOutlet], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'kx-virtual-list', role: 'list', tabindex: '0', '[style.height]': 'cssHeight()', '[attr.aria-label]': 'label()', '(scroll)': 'measure()', '(focusin)': 'focused($event)', '(focusout)': 'departed($event)' },
  template: `
    <div class="kx-virtual-list__space" role="presentation" [style.height.px]="totalHeight()">
      @for (entry of rendered(); track entry.key) {
        <div class="kx-virtual-list__item" role="listitem" [attr.data-virtual-index]="entry.index" [attr.aria-posinset]="entry.index + 1" [attr.aria-setsize]="items().length" [style.top.px]="entry.index * rowHeight()" [style.height.px]="rowHeight()">
          <ng-container [ngTemplateOutlet]="itemTemplate()" [ngTemplateOutletContext]="entry.context" />
        </div>
      }
    </div>
  `,
})
export class KxVirtualList<T = unknown> {
  readonly items = input.required<readonly T[]>();
  readonly itemHeight = input.required<number>();
  readonly height = input.required<number | string>();
  readonly itemTemplate = input.required<TemplateRef<KxVirtualItemContext<T>>>();
  readonly overscan = input(4);
  /** Supply stable business identity when rows can reorder. Omitted keys retain React's index-key default. */
  readonly getItemKey = input<((item: T, index: number) => KxVirtualItemKey) | undefined>();
  readonly label = input<string | null>(null);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  private readonly scrollTop = signal(0);
  private readonly measuredHeight = signal<number | null>(null);
  private readonly focusedKey = signal<KxVirtualItemKey | null>(null);
  private ownsFocus = false;
  private focusedElement: HTMLElement | null = null;

  protected readonly rowHeight = computed(() => { const n = this.itemHeight(); if (!Number.isFinite(n) || n <= 0) throw new RangeError('VirtualList itemHeight must be finite and positive'); return n; });
  protected readonly cssHeight = computed(() => { const h = this.height(); if (typeof h === 'number') { if (!Number.isFinite(h) || h < 0) throw new RangeError('VirtualList height must be finite and nonnegative'); return h + 'px'; } if (!h.trim()) throw new RangeError('VirtualList CSS height must be supplied'); return h; });
  private readonly viewportHeight = computed(() => this.measuredHeight() ?? (typeof this.height() === 'number' ? this.height() as number : 0));
  protected readonly totalHeight = computed(() => { const n = this.items().length * this.rowHeight(); if (!Number.isFinite(n)) throw new RangeError('VirtualList total height exceeds supported geometry'); return n; });
  private readonly entries = computed(() => { const key = this.getItemKey(); const seen = new Set<KxVirtualItemKey>(); return this.items().map((item, index) => { const id = key ? key(item, index) : index; if ((typeof id !== 'string' && typeof id !== 'number') || (typeof id === 'number' && !Number.isFinite(id)) || seen.has(id)) throw new Error('VirtualList keys must be unique finite numbers or strings'); seen.add(id); return { key: id, index, context: { $implicit: item, index } }; }); });
  protected readonly rendered = computed(() => {
    const extra = this.overscan(); if (!Number.isInteger(extra) || extra < 0) throw new RangeError('VirtualList overscan must be a nonnegative integer');
    const all = this.entries(); const top = Math.min(Math.max(0, this.scrollTop()), Math.max(0, this.totalHeight() - this.viewportHeight()));
    const start = Math.max(0, Math.floor(top / this.rowHeight()) - extra);
    const end = Math.min(all.length, start + Math.ceil(this.viewportHeight() / this.rowHeight()) + extra * 2);
    const window = all.slice(start, end);
    // Keep a focused surviving row mounted while scrolling/reordering; at most one extra row.
    const focused = all.find(entry => entry.key === this.focusedKey());
    if (focused && !window.some(entry => entry.key === focused.key)) window.push(focused);
    return window.sort((a, b) => a.index - b.index);
  });
  constructor() {
    const doc = this.element.ownerDocument;
    const relinquish = (event: Event) => { if (event.target instanceof Node && !this.element.contains(event.target)) { this.ownsFocus = false; this.focusedKey.set(null); } };
    const blur = () => { this.ownsFocus = false; this.focusedKey.set(null); };
    doc.addEventListener('focusin', relinquish); doc.addEventListener('pointerdown', relinquish, true); doc.defaultView?.addEventListener('blur', blur);
    let observer: ResizeObserver | undefined;
    afterNextRender(() => { this.measure(); const Observer = doc.defaultView?.ResizeObserver; if (Observer) { observer = new Observer(() => this.measure()); observer.observe(this.element); } });
    afterEveryRender(() => {
      const key = this.focusedKey();
      if (this.ownsFocus && this.focusedElement?.isConnected && (doc.activeElement === doc.body || doc.activeElement === doc.documentElement)) this.focusedElement.focus({ preventScroll: true });
      if (key !== null && this.ownsFocus && !this.entries().some(entry => entry.key === key)) {
        this.focusedKey.set(null);
        // Only recover a removed row's focus when the user has not deliberately focused elsewhere.
        if (!doc.activeElement || doc.activeElement === doc.body || doc.activeElement === doc.documentElement) this.element.focus({ preventScroll: true });
      }
    });
    this.destroyRef.onDestroy(() => { observer?.disconnect(); doc.removeEventListener('focusin', relinquish); doc.removeEventListener('pointerdown', relinquish, true); doc.defaultView?.removeEventListener('blur', blur); });
  }
  protected measure(): void { if (this.destroyRef.destroyed) return; this.measuredHeight.set(this.element.clientHeight); this.scrollTop.set(this.element.scrollTop); }
  protected departed(event: FocusEvent): void {
    const target = event.target as HTMLElement;
    const related = event.relatedTarget as Node | null;
    const row = target.closest<HTMLElement>('[data-virtual-index]');
    const key = this.focusedKey();
    const current = this.entries().find(entry => entry.key === key);
    // Chromium emits focusout during a keyed DOM move, before the node disconnects.
    const structuralChange = key !== null && row && (!current || current.index !== Number(row.dataset['virtualIndex']));
    if ((related && !this.element.contains(related)) || (!related && target.isConnected && !structuralChange)) { this.ownsFocus = false; this.focusedKey.set(null); }
  }
  protected focused(event: FocusEvent): void {
    this.ownsFocus = true; const node = event.target as HTMLElement; this.focusedElement = node; const row = node.closest<HTMLElement>('[data-virtual-index]');
    this.focusedKey.set(row && this.element.contains(row) ? this.entries()[Number(row.dataset['virtualIndex'])]?.key ?? null : null);
  }
}
