import {render,screen,fireEvent,waitFor} from '@testing-library/react';import userEvent from '@testing-library/user-event';import {it,expect,vi} from 'vitest';import {TimeSlotPicker} from './components/time-slot-picker';
const slots=[{value:'a',label:'09:00'},{value:'b',label:'10:00',unavailable:true,unavailableReason:'Taken'},{value:'c',label:'11:00',note:'2 left'}];
it('preserves controlled selection, labels, unavailable reason and focus on ordinary data updates',async()=>{
 const onValueChange=vi.fn();const {rerender}=render(<TimeSlotPicker label="Visit" timeZoneLabel="UTC supplied" groups={[{slots}]} value="a" onValueChange={onValueChange}/>);
 const a=screen.getByRole('radio',{name:'09:00'});await userEvent.click(a);expect(a).toHaveAttribute('aria-checked','true');expect(screen.getByRole('radio',{name:/Taken/})).toBeDisabled();
 await userEvent.keyboard('{ArrowRight}');await waitFor(()=>expect(onValueChange).toHaveBeenLastCalledWith('c'));
 rerender(<TimeSlotPicker label="Visit" timeZoneLabel="UTC supplied" groups={[{slots:[...slots]}]} value="a" onValueChange={onValueChange}/>);expect(screen.getByRole('radio',{name:'09:00'})).toHaveAttribute('aria-checked','true');
});
it('loading and error states prevent selection but retain supplied slots',()=>{
 const f=vi.fn();const {rerender}=render(<TimeSlotPicker label="Visit" groups={[{slots}]} loadingMessage="Refreshing" onValueChange={f}/>);expect(screen.getByRole('status')).toHaveTextContent('Refreshing');
 fireEvent.click(screen.getByRole('radio',{name:'09:00'}));expect(f).not.toHaveBeenCalled();
 rerender(<TimeSlotPicker label="Visit" groups={[{slots}]} errorMessage="Refresh failed" onValueChange={f}/>);expect(screen.getByRole('alert')).toHaveTextContent('Refresh failed');expect(screen.getByRole('radio',{name:'09:00'})).toBeDisabled();
});

it('keeps uncontrolled selection working on a short arrow press',async()=>{render(<TimeSlotPicker label="Uncontrolled" groups={[{slots}]} defaultValue="a"/>);await userEvent.click(screen.getByRole('radio',{name:'09:00'}));await userEvent.keyboard('{ArrowRight}');expect(screen.getByRole('radio',{name:/11:00/})).toHaveAttribute('aria-checked','true');});
