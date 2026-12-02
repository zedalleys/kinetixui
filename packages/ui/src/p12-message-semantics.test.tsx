import * as React from 'react';import{describe,it,expect}from'vitest';import{render,screen,cleanup}from'@testing-library/react';import{MessageBubble}from'./components/message-bubble';
describe('P12 MessageBubble delivery facts',()=>{
 for(const [status,label]of[['sent','Sent'],['delivered','Delivered'],['read','Read']]as const)it('P12-message-status-'+status,()=>{render(<MessageBubble variant="sent" status={status}>Supplied message</MessageBubble>);expect(screen.getByText(label)).toBeVisible();cleanup()});
});
