import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, TemplateRef } from '@angular/core';

export type KxMessageVariant = 'sent' | 'received';
export type KxMessageStatus = 'sent' | 'delivered' | 'read';
export interface KxMessageStatusLabels { sent: string; delivered: string; read: string; }
const DEFAULT_STATUS_LABELS: KxMessageStatusLabels = { sent: 'Sent', delivered: 'Delivered', read: 'Read' };

/** Supplied message presentation. No transport, delivery inference, grouping inference or live conversation authority. */
@Component({
  selector: 'kx-message-bubble', imports: [NgTemplateOutlet], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'kx-message-bubble', '[attr.data-variant]': 'variant()', '[attr.data-grouped]': 'grouped()' },
  template: `
    @if (avatar() && variant() === 'received') {
      <div class="kx-message-bubble__avatar"><ng-container [ngTemplateOutlet]="avatar()" /></div>
    }
    <div class="kx-message-bubble__column">
      <div class="kx-message-bubble__bubble"><div class="kx-message-bubble__content" dir="auto"><ng-content /></div></div>
      @if (timestamp() !== null || visibleStatus()) {
        <div class="kx-message-bubble__meta">
          @if (timestampTemplate(); as template) { <ng-container [ngTemplateOutlet]="template" /> }
          @else if (timestamp() !== null) { <bdi class="kx-message-bubble__timestamp">{{ timestamp() }}</bdi> }
          @if (visibleStatus(); as state) {
            <span class="kx-message-bubble__status" [attr.data-status]="state">
              <span class="kx-message-bubble__tick" aria-hidden="true">{{ state === 'sent' ? '✓' : '✓✓' }}</span>
              <span class="kx-message-bubble__status-label">{{ statusLabels()[state] }}</span>
            </span>
          }
        </div>
      }
    </div>
  `,
})
export class KxMessageBubble {
  readonly variant = input<KxMessageVariant>('received');
  readonly timestamp = input<string | TemplateRef<unknown> | null>(null);
  readonly status = input<KxMessageStatus | null>(null);
  /** Caller identifies a consecutive run; this reduces one logical outer top corner only. */
  readonly grouped = input(false);
  readonly avatar = input<TemplateRef<unknown> | null>(null);
  readonly statusLabels = input<KxMessageStatusLabels>(DEFAULT_STATUS_LABELS);
  protected readonly visibleStatus = computed(() => this.variant() === 'sent' ? this.status() : null);
  protected readonly timestampTemplate = computed(() => this.timestamp() instanceof TemplateRef ? this.timestamp() as TemplateRef<unknown> : null);
}

/** Existing MessageBubble family helper: a labelled status with three decorative dots. */
@Component({
  selector: 'kx-typing-indicator', changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'kx-typing-indicator', role: 'status', '[attr.aria-label]': 'label()' },
  template: `<span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>`,
})
export class KxTypingIndicator { readonly label = input('Typing'); }
