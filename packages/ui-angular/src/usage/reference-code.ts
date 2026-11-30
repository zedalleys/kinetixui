import {Component} from '@angular/core';
import {KxReferenceCode} from '../public-api';
@Component({selector:'kx-reference-code-demo',imports:[KxReferenceCode],template:`
<!-- kx-usage:reference-code-demo -->
<kx-reference-code label="Application reference" value="APP-SYNTH-2026-0042" />
<!-- /kx-usage:reference-code-demo -->
`})
export class ReferenceCodeDemo {}
