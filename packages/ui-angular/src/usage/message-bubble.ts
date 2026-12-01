import { Component } from '@angular/core';
import { KxMessageBubble, KxTypingIndicator } from '../lib/message-bubble';
// kx-usage:message-bubble-demo
@Component({selector:'app-message-bubble-demo',imports:[KxMessageBubble,KxTypingIndicator],template:`
<kx-message-bubble timestamp="12:00">How can we help with your synthetic request?</kx-message-bubble>
<kx-message-bubble variant="sent" status="delivered" timestamp="12:01" [grouped]="true">Supplied message text.</kx-message-bubble>
<kx-typing-indicator label="Support agent is typing" />`})
export class MessageBubbleDemo {}
// kx-usage:end
