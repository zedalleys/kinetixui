import { it, expect } from 'vitest';
import { beginDocumentOperation, applyDocumentResponse, type DocumentRecord } from './documents';
it('starting review cannot erase an unrelated upload error', () => {
    const document: DocumentRecord = { documentId: 'doc', versionId: 'version', fileName: 'synthetic.pdf', upload: 'failed', review: 'not-submitted', availability: 'available', preview: 'unsupported', error: 'Choose the retained file and retry upload', permissions: { viewMetadata: 'allowed', review: 'allowed' } };
    const result = beginDocumentOperation(document, 'review', 'review-operation');
    expect(result.accepted).toBe(true);
    expect(result.document.upload).toBe('failed');
    expect(result.document.error).toBe(document.error);
});
it('successful review cannot clear an unrecovered upload error',()=>{
 const document:DocumentRecord={documentId:'doc',versionId:'version',fileName:'synthetic.pdf',upload:'failed',review:'not-submitted',availability:'available',preview:'unsupported',error:'Retain file and retry the failed upload',permissions:{viewMetadata:'allowed',review:'allowed'}};
 const pending=beginDocumentOperation(document,'review','review-operation').document;
 const completed=applyDocumentResponse(pending,{documentId:'doc',versionId:'version',operationId:'review-operation',type:'succeeded',review:'approved'}).document;
 expect(completed.review).toBe('approved');expect(completed.upload).toBe('failed');expect(completed.error).toBe(document.error);
});
