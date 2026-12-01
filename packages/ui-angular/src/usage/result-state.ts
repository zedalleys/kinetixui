import {Component} from '@angular/core';
import {KxResultState} from '../lib/result-state';
import {KxButton} from '../lib/button';
// kx-usage:result-state-demo
@Component({selector:'app-result-state-demo',imports:[KxResultState,KxButton],template:`
<ng-template #next><button kxButton type="button">Review request</button></ng-template>
<kx-result-state status="success" title="Request received" description="This is a supplied synthetic outcome." [primaryAction]="next" />
`})
export class ResultStateDemo {}
// kx-usage:end
