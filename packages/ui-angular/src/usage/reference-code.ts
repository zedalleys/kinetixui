import {Component} from '@angular/core';
import {KxReferenceCode} from '../lib/reference-code';

// kx-usage:reference-code-demo
@Component({selector:'kx-reference-code-demo',imports:[KxReferenceCode],template:`
<kx-reference-code label="Application reference" value="APP-SYNTH-2026-0042" />
`})
export class ReferenceCodeDemo {}
// kx-usage:end
