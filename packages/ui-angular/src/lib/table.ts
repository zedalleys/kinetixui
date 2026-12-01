import { ChangeDetectionStrategy, Component, DestroyRef, Directive, ElementRef, afterNextRender, inject, input, signal } from '@angular/core';

/** Semantic Table family. These directives keep real HTML elements and native attributes intact.
 * Rows/columns belong to the caller: use @for (...; track row.id) and stable column IDs.
 * No data copy, grid role, sorting, selection model, roving focus or data service is introduced.
 */
@Directive({ selector: 'table[kxTable]', host: { class: 'kx-table' } })
export class KxTable {}
@Directive({ selector: 'caption[kxTableCaption]', host: { class: 'kx-table-caption' } })
export class KxTableCaption {}
@Directive({ selector: 'thead[kxTableHeader]', host: { class: 'kx-table-header' } })
export class KxTableHeader {}
@Directive({ selector: 'tbody[kxTableBody]', host: { class: 'kx-table-body' } })
export class KxTableBody {}
@Directive({ selector: 'tfoot[kxTableFooter]', host: { class: 'kx-table-footer' } })
export class KxTableFooter {}
@Directive({ selector: 'tr[kxTableRow]', host: { class: 'kx-table-row' } })
export class KxTableRow {}
@Directive({ selector: 'th[kxTableHead]', host: { class: 'kx-table-head', '[attr.scope]': 'scope()' } })
export class KxTableHead {
  /** Column by default; row headers must explicitly supply scope="row". Complex headers use native id/headers. */
  readonly scope = input<'col' | 'row' | 'colgroup' | 'rowgroup' | null>('col');
}
@Directive({ selector: 'td[kxTableCell]', host: { class: 'kx-table-cell' } })
export class KxTableCell {}

/** Optional responsive container: one projected native table. Supply a meaningful name, usually the caption.
 * Only overflowing containers enter Tab order. Native scrolling, direction and focus are preserved.
 * Caption remains the native table name; label names the separate scroll group without generated/dangling IDs.
 * Surviving controls retain focus through tracked DOM moves. Disappearing controls require product-owned recovery.
 */
@Component({
  selector: 'kx-table-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    class: 'kx-table-container',
    '[attr.tabindex]': 'overflowing() ? 0 : null',
    '[attr.role]': 'overflowing() ? "group" : null',
    '[attr.aria-label]': 'overflowing() ? label() : null',
    '[attr.data-overflow-x]': 'overflowing() ? "" : null',
    '(focusin)': 'rememberFocus($event)',
    '(focusout)': 'leaveFocus($event)',
  },
})
export class KxTableContainer {
  readonly label = input.required<string>();
  protected readonly overflowing = signal(false);
  private focused: HTMLElement | null = null;
  protected rememberFocus(event: FocusEvent): void { this.focused = event.target instanceof HTMLElement ? event.target : null; }
  protected leaveFocus(event: FocusEvent): void {
    const host = this.element.nativeElement;
    if (event.relatedTarget instanceof Node && event.relatedTarget !== host.ownerDocument.body && !host.contains(event.relatedTarget)) this.focused = null;
    else if (event.relatedTarget == null || event.relatedTarget === host.ownerDocument.body) {
      const previous = this.focused;
      setTimeout(() => { if (this.focused === previous && host.ownerDocument.activeElement === host.ownerDocument.body) this.focused = null; });
    }
  }
  private readonly element = inject(ElementRef<HTMLElement>);
  constructor() {
    const host = this.element.nativeElement;
    const clear = () => { this.focused = null; };
    const outsidePointer = (event: Event) => { if (event.target instanceof Node && !host.contains(event.target)) clear(); };
    let resize: ResizeObserver | undefined;
    let mutation: MutationObserver | undefined;
    let table: HTMLTableElement | null = null;
    const measure = () => {
      const next = host.querySelector('table');
      if (next !== table) {
        if (table) resize?.unobserve(table);
        table = next;
        if (table) resize?.observe(table);
      }
      this.overflowing.set(host.scrollWidth > host.clientWidth + 1);
    };
    afterNextRender(() => {
      const view = host.ownerDocument.defaultView;
      if (view?.ResizeObserver) resize = new view.ResizeObserver(measure);
      resize?.observe(host);
      measure();
      host.ownerDocument.addEventListener('pointerdown', outsidePointer, true);
      view?.addEventListener('blur', clear);
      if (view?.MutationObserver) {
        mutation = new view.MutationObserver((records: MutationRecord[]) => {
          measure();
          const focused = this.focused;
          // Angular moves tracked DOM nodes with remove/insert, which can blur a surviving control.
          // Restore only that exact moved element, never a removed record or a deliberate new focus target.
          const moved = focused && records.some(record => Array.from(record.removedNodes).some(node => node.contains(focused)));
          if (focused && moved && focused.isConnected && host.contains(focused) && host.ownerDocument.activeElement === host.ownerDocument.body) focused.focus({ preventScroll: true });
        });
        mutation?.observe(host, { childList: true, characterData: true, subtree: true });
      }
    });
    inject(DestroyRef).onDestroy(() => { resize?.disconnect(); mutation?.disconnect(); host.ownerDocument.removeEventListener('pointerdown', outsidePointer, true); host.ownerDocument.defaultView?.removeEventListener('blur', clear); });
  }
}
