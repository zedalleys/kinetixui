import {ChangeDetectionStrategy,Component} from '@angular/core';
import {KxTable,KxTableCaption,KxTableHeader,KxTableBody,KxTableRow,KxTableHead,KxTableCell} from '../lib/table';
// kx-usage:table-demo
@Component({selector:'app-table-demo',imports:[KxTable,KxTableCaption,KxTableHeader,KxTableBody,KxTableRow,KxTableHead,KxTableCell],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<table kxTable><caption kxTableCaption>Supplied application records</caption><thead kxTableHeader><tr kxTableRow><th kxTableHead>Reference</th><th kxTableHead>Status</th></tr></thead><tbody kxTableBody>
@for(record of records;track record.id){<tr kxTableRow><th kxTableHead scope="row"><bdi>{{record.reference}}</bdi></th><td kxTableCell>{{record.status}}</td></tr>}
</tbody></table>
`})
export class TableDemo {readonly records=[{id:'synthetic-record-0',reference:'SYN-000',status:'Supplied pending'}];}
// kx-usage:end
