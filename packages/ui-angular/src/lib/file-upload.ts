import { afterEveryRender, afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { KxButton } from './button';
import { disclosureId } from './disclosure';
/** Caller-owned accepted record, never derived from filename or FileList position. */
export interface KxUploadFile {
  id: string; name: string; size?: number | null;
  status?: 'loading' | 'uploaded' | 'error'; progress?: number; error?: string;
  /** Optional accessible disambiguation; absent context falls back to the stable ID. */
  context?: string;
}
export interface KxFileUploadLabels {
  remove: string; retry: string; unknownSize: string; invalidSize: string;
  pending: string; uploaded: string; failed: string; files: string;
}
const LABELS: KxFileUploadLabels = { remove: 'Remove', retry: 'Retry', unknownSize: 'Size unknown', invalidSize: 'Invalid size', pending: 'Pending', uploaded: 'Uploaded', failed: 'Failed', files: 'Selected files' };
/** Existing binary-unit convention, with explicit zero/unknown/invalid distinctions. */
export function formatFileSize(bytes: number | null | undefined, labels: Pick<KxFileUploadLabels, 'unknownSize' | 'invalidSize'> = LABELS): string {
  if (bytes === undefined || bytes === null) return labels.unknownSize;
  if (!Number.isSafeInteger(bytes) || bytes < 0) return labels.invalidSize;
  const units = ['B', 'KB', 'MB', 'GB']; let value = bytes; let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(value < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}
/** Native file selection and controlled presentation. No networking, validation authority or storage. */
@Component({
  selector: 'kx-file-upload', imports: [KxButton], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'kx-file-upload', '(focusin)': 'rememberFocus($event)' },
  template: `
    <label class="kx-file-upload__label" [id]="labelId" [for]="inputId">{{ label() }}</label>
    <div #selector class="kx-file-upload__selector" [attr.role]="selectorScrollable() ? 'region' : null" [attr.aria-labelledby]="selectorScrollable() ? labelId : null" [attr.tabindex]="selectorScrollable() ? 0 : null">
    <input #picker class="kx-file-upload__input" [id]="inputId" type="file" [multiple]="multiple()" [accept]="accept()" [disabled]="disabled()" [attr.aria-describedby]="helperText() || error() ? helpId : null" [attr.aria-invalid]="error() ? 'true' : null" (change)="pick($event)" />
    </div>
    @if (helperText() || error()) {
      <div [id]="helpId">@if (helperText()) { <p class="kx-file-upload__help">{{ helperText() }}</p> } @if (error()) { <p class="kx-file-upload__error" role="alert">{{ error() }}</p> }</div>
    }
    @if (records().length) {
      <ul class="kx-file-upload__list" [attr.aria-label]="labels().files">
        @for (file of records(); track file.id) {
          <li class="kx-file-upload__item" [attr.data-file-id]="file.id">
            <div class="kx-file-upload__metadata">
              <bdi class="kx-file-upload__name" dir="auto">{{ file.name }}</bdi>
              @if (file.context) { <p class="kx-file-upload__help">{{ file.context }}</p> }
              <p class="kx-file-upload__size"><bdi>{{ size(file.size) }}</bdi></p>
              @if (file.status) { <p class="kx-file-upload__status">{{ status(file.status) }}</p> }
              @if (file.status === 'loading') { <progress [attr.value]="progress(file.progress)" max="100" [attr.aria-label]="labels().pending + ' ' + actionContext(file)"></progress> }
              @if (file.error) { <p class="kx-file-upload__error" role="alert">{{ file.error }}</p> }
            </div>
            <div class="kx-file-upload__actions">
              @if (retryable() && file.status === 'error') { <button kxButton variant="Outline" size="sm" type="button" data-file-action="retry" [disabled]="disabled()" [attr.aria-label]="labels().retry + ' ' + actionContext(file)" (click)="request('retry', file.id)">{{ labels().retry }}</button> }
              @if (removable()) { <button kxButton variant="Outline" size="sm" type="button" data-file-action="remove" [disabled]="disabled()" [attr.aria-label]="labels().remove + ' ' + actionContext(file)" (click)="request('remove', file.id)">{{ labels().remove }}</button> }
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class KxFileUpload {
  readonly files = input<readonly KxUploadFile[]>([]);
  readonly multiple = input(false); readonly accept = input(''); readonly disabled = input(false);
  readonly label = input('Browse files'); readonly helperText = input(''); readonly error = input('');
  readonly removable = input(true); readonly retryable = input(false);
  readonly labels = input<KxFileUploadLabels>(LABELS);
  readonly filesSelected = output<File[]>(); readonly remove = output<string>(); readonly retry = output<string>();
  readonly inputId = disclosureId('file-upload'); readonly helpId = `${this.inputId}-help`;
  protected readonly labelId = `${this.inputId}-label`;
  protected readonly selectorScrollable = signal(false);
  private readonly root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef); private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');
  private readonly selector = viewChild.required<ElementRef<HTMLElement>>('selector');
  private focused: { id: string; action: string; index: number } | null = null;
  private ownsFocus = false;
  protected readonly records = computed(() => {
    const records = this.files(); const ids = new Set<string>();
    for (const file of records) {
      if (typeof file.id !== 'string' || !file.id.length || ids.has(file.id)) throw new Error('FileUpload requires unique nonempty product file IDs');
      if (typeof file.name !== 'string') throw new Error('FileUpload requires supplied filename text');
      ids.add(file.id);
    }
    return records;
  });
  constructor() {
    const relinquish = (event: Event) => { if (!this.root.contains(event.target as Node)) { this.ownsFocus = false; this.focused = null; } };
    const blur = () => { this.ownsFocus = false; this.focused = null; };
    const doc = this.root.ownerDocument;
    doc.addEventListener('focusin', relinquish); doc.addEventListener('pointerdown', relinquish, true); doc.defaultView?.addEventListener('blur', blur);
    this.destroyRef.onDestroy(() => { doc.removeEventListener('focusin', relinquish); doc.removeEventListener('pointerdown', relinquish, true); doc.defaultView?.removeEventListener('blur', blur); });
    afterNextRender(() => {
      this.measureSelector();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.measureSelector());
        observer.observe(this.selector().nativeElement);
        observer.observe(this.picker().nativeElement);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
    });
    afterEveryRender(() => {
      if (!this.ownsFocus || !this.focused) return;
      const active = doc.activeElement;
      if (active && active !== doc.body && !this.root.contains(active)) return;
      const { id, action, index } = this.focused;
      const rows = Array.from(this.root.querySelectorAll<HTMLElement>('[data-file-id]'));
      const row = rows.find(r => r.getAttribute('data-file-id') === id);
      const same = row?.querySelector<HTMLButtonElement>(`[data-file-action="${action}"]`);
      if (same && !same.disabled) { if (active !== same) same.focus(); return; }
      const next = rows[Math.min(index, rows.length - 1)]?.querySelector<HTMLButtonElement>('[data-file-action="remove"]');
      const target = next && !next.disabled ? next : this.picker().nativeElement;
      this.focused = null; if (!target.disabled) target.focus();
    });
  }
  private measureSelector(): void {
    if (this.destroyRef.destroyed) return;
    const viewport = this.selector().nativeElement;
    this.selectorScrollable.set(viewport.scrollWidth > viewport.clientWidth + 1);
  }
  protected rememberFocus(event: FocusEvent): void {
    this.ownsFocus = true; const el = event.target as HTMLElement; const row = el.closest<HTMLElement>('[data-file-id]');
    if (!row || !el.hasAttribute('data-file-action')) { this.focused = null; return; }
    const id = row.getAttribute('data-file-id')!;
    this.focused = { id, action: el.getAttribute('data-file-action')!, index: this.files().findIndex(f => f.id === id) };
  }
  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    try { if (!this.disabled() && input.files?.length) this.filesSelected.emit(Array.from(input.files)); }
    finally { input.value = ''; }
  }
  protected request(action: 'remove' | 'retry', id: string): void {
    if (this.disabled() || !this.files().some(f => f.id === id)) return;
    if (action === 'remove' && this.removable()) this.remove.emit(id);
    if (action === 'retry' && this.retryable() && this.files().find(f => f.id === id)?.status === 'error') this.retry.emit(id);
  }
  protected size(value: number | null | undefined): string { return formatFileSize(value, this.labels()); }
  protected actionContext(file: KxUploadFile): string { return `${file.name} (${file.context || file.id})`; }
  protected status(state: NonNullable<KxUploadFile['status']>): string { return state === 'loading' ? this.labels().pending : state === 'uploaded' ? this.labels().uploaded : this.labels().failed; }
  protected progress(value: number | undefined): number | null { return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null; }
}
