import {render,screen} from '@testing-library/react';
import {describe,it,expect} from 'vitest';
import {Timeline} from './components/timeline';
describe('shared Timeline status semantics',()=>{
 it('names states and preserves ordered current-step semantics under rapid updates',()=>{
 const {rerender}=render(<Timeline dir="rtl" items={[{id:'a',title:'Submitted',status:'complete'},{id:'b',title:'Decision',status:'current'},{id:'c',title:'Interview',status:'skipped'}]}/>);
 expect(screen.getByText('Completed,')).toBeInTheDocument();expect(screen.getByText('Skipped,')).toBeInTheDocument();expect(screen.getAllByRole('listitem')[1]).toHaveAttribute('aria-current','step');
 rerender(<Timeline dir="rtl" items={[{id:'a',title:'Submitted',status:'complete'},{id:'b',title:'Decision',status:'error'}]}/>);
 expect(screen.getByText('Failed,')).toBeInTheDocument();expect(document.querySelector('[aria-current]')).toBeNull();expect(screen.getByRole('list')).toHaveAttribute('dir','rtl');
 });
 it('retains action focus for stable event identities on reorder',()=>{
 const a={id:'a',title:'A',action:<button>Explain</button>};const b={id:'b',title:'B'};
 const {rerender}=render(<Timeline items={[a,b]}/>);screen.getByRole('button').focus();rerender(<Timeline items={[b,a]}/>);expect(screen.getByRole('button')).toHaveFocus();
 });
});

it('legacy, empty, single and supplied localized status remain distinct across transitions',()=>{
 const {container,rerender}=render(<Timeline items={[]}/>);expect(container.querySelectorAll('li')).toHaveLength(0);
 rerender(<Timeline items={[{title:'Legacy plain item'}]}/>);expect(screen.getByText('Legacy plain item')).toBeInTheDocument();expect(container.querySelector('[aria-current]')).toBeNull();
 for(const status of ['pending','current','complete','error','current','skipped'] as const){rerender(<Timeline dir="rtl" items={[{id:'a',title:'Long supplied label '.repeat(10),status}]} statusLabels={{current:'الحالي'}}/>);expect(container.querySelectorAll('li')).toHaveLength(1);expect(container.querySelectorAll('[aria-current=step]')).toHaveLength(status==='current'?1:0);if(status==='current')expect(screen.getByText('الحالي,')).toBeInTheDocument();expect(container.querySelector('[aria-hidden]')).toBeTruthy();}
});
