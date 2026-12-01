import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, booleanAttribute, computed, input } from '@angular/core';
import { disclosureId } from './disclosure';
import { KxSpinner } from './display';

export type KxResultStateStatus = 'success' | 'error' | 'warning' | 'pending' | 'info' | 'partial';
export type KxResultStateHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type KxResultStateContent = string | TemplateRef<unknown>;

const LABELS: Record<KxResultStateStatus, string> = {
  success: 'Success', error: 'Error', warning: 'Warning', pending: 'In progress',
  info: 'Information', partial: 'Partially complete',
};
const GLYPHS: Record<Exclude<KxResultStateStatus, 'pending'>, string> = {
  success: '✓', error: '✕', warning: '⚠', info: 'ℹ', partial: '☷',
};

/**
 * A supplied outcome, not a workflow or confirmation authority. Templates preserve rich content and
 * native action controls without inventing an Angular business-state engine. Announcements are opt-in;
 * routers and products own navigation/focus. Status never automatically disables a supplied action.
 */
@Component({
  selector: 'kx-result-state', imports: [NgTemplateOutlet, KxSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'kx-result-state' },
  template: `
    <section class="kx-result-state__section" [attr.data-status]="status()" [attr.data-align]="align()"
      [attr.aria-labelledby]="titleId" [attr.aria-describedby]="hasDescription() ? descriptionId : null"
      [attr.aria-busy]="status() === 'pending' ? 'true' : null">
      <div role="img" [attr.aria-label]="markLabel()" [class]="markClass()" data-slot="result-state-mark">
        @if (media()) { <span aria-hidden="true"><ng-container [ngTemplateOutlet]="media() ?? null" /></span> }
        @else if (icon()) { <span aria-hidden="true"><ng-container [ngTemplateOutlet]="icon() ?? null" /></span> }
        @else if (status() === 'pending') { <kx-spinner aria-hidden="true" size="md" variant="muted" /> }
        @else { <span aria-hidden="true" class="kx-result-state__glyph">{{ glyph() }}</span> }
      </div>
      <div class="kx-result-state__heading" [attr.role]="announce() ? 'status' : null"
        [attr.aria-live]="announce() ? 'polite' : null">
        @switch (headingLevel()) {
          @case (1) { <h1 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h1> }
          @case (2) { <h2 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h2> }
          @case (3) { <h3 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h3> }
          @case (4) { <h4 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h4> }
          @case (5) { <h5 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h5> }
          @case (6) { <h6 [id]="titleId">{{ text(title()) }}<ng-container [ngTemplateOutlet]="template(title())" /></h6> }
        }
        @if (hasDescription()) {
          <p [id]="descriptionId">{{ text(description()) }}<ng-container [ngTemplateOutlet]="template(description())" /></p>
        }
      </div>
      @if (reference()) { <div class="kx-result-state__reference"><ng-container [ngTemplateOutlet]="reference() ?? null" /></div> }
      <div data-slot="result-state-details" class="kx-result-state__details">
        @if (details()) { <ng-container [ngTemplateOutlet]="details() ?? null" /> }
        @else { <ng-content /> }
      </div>
      @if (primaryAction() || secondaryAction()) {
        <div data-slot="result-state-actions" class="kx-result-state__actions">
          <ng-container [ngTemplateOutlet]="primaryAction() ?? null" />
          <ng-container [ngTemplateOutlet]="secondaryAction() ?? null" />
        </div>
      }
    </section>
  `,
})
export class KxResultState {
  readonly status = input.required<KxResultStateStatus>();
  readonly title = input.required<KxResultStateContent>();
  readonly description = input<KxResultStateContent | null>();
  readonly statusLabel = input<string>();
  readonly icon = input<TemplateRef<unknown>>();
  readonly media = input<TemplateRef<unknown>>();
  readonly reference = input<TemplateRef<unknown>>();
  readonly details = input<TemplateRef<unknown>>();
  readonly primaryAction = input<TemplateRef<unknown>>();
  readonly secondaryAction = input<TemplateRef<unknown>>();
  readonly align = input<'center' | 'start'>('center');
  readonly headingLevel = input<KxResultStateHeadingLevel>(2);
  readonly announce = input(false, { transform: booleanAttribute });
  protected readonly titleId = disclosureId('result-title');
  protected readonly descriptionId = disclosureId('result-description');
  protected readonly markLabel = computed(() => this.statusLabel() ?? LABELS[this.status()]);
  protected readonly markClass = computed(() => 'kx-result-state__mark kx-result-state__mark--' + (this.media() ? 'media' : this.status()));
  protected readonly glyph = computed(() => this.status() === 'pending' ? '' : GLYPHS[this.status() as Exclude<KxResultStateStatus, 'pending'>]);
  protected readonly hasDescription = computed(() => this.description() != null && this.description() !== '');
  protected text(value: KxResultStateContent | null | undefined): string { return typeof value === 'string' ? value : ''; }
  protected template(value: KxResultStateContent | null | undefined): TemplateRef<unknown> | null { return value instanceof TemplateRef ? value : null; }
}
