import { describe, it, expect } from 'vitest';
import { normalizeDocument, validateDocumentVersions, beginDocumentOperation, applyDocumentResponse, requestDocumentCancellation, documentProgress, documentIntent, type DocumentRecord } from './documents';
const base = (extra: Partial<DocumentRecord> = {}): DocumentRecord => ({ documentId: 'doc', versionId: 'v1', fileName: 'synthetic.pdf', upload: 'not-started', review: 'not-submitted', availability: 'available', preview: 'unsupported', permissions: { viewMetadata: 'allowed', upload: 'allowed', cancel: 'allowed', download: 'allowed' }, ...extra });
const active = () => beginDocumentOperation(base({ stateRevision: 'snapshot-a' }), 'upload', 'operation').document;
describe('bounded supplied version graph', () => {
    it('validates reordered opaque versions without choosing chronology', () => { const a = base(), b = base({ versionId: 'A', parentVersionId: 'v1' }); const result = validateDocumentVersions([b, a]); expect(result.complete).toBe(true); expect(result.versions.map(v => v.versionId)).toEqual(['A', 'v1']); });
    it('reports missing parent without fetching or fabricating it', () => { const result = validateDocumentVersions([base({ parentVersionId: 'missing' })]); expect(result.complete).toBe(false); expect(result.missingParents).toEqual([{ documentId: 'doc', versionId: 'v1', parentVersionId: 'missing' }]); expect(result.versions).toHaveLength(1); });
    it('rejects duplicate document version identity', () => expect(() => validateDocumentVersions([base(), base()])).toThrow('Duplicate'));
    it('rejects supplied cyclic parent relationships', () => expect(() => validateDocumentVersions([base({ parentVersionId: 'v2' }), base({ versionId: 'v2', parentVersionId: 'v1' })])).toThrow('Cyclic'));
    it('does not combine different document histories by equal version labels', () => expect(validateDocumentVersions([base(), base({ documentId: 'other' })]).versions).toHaveLength(2));
    it('preserves supplied restricted previous-version facts', () => { const result = validateDocumentVersions([base({ versionId: 'previous', availability: 'restricted', permissions: { viewMetadata: 'denied' } }), base({ parentVersionId: 'previous' })]); expect(result.versions[0]?.availability).toBe('restricted'); expect(result.versions[0]?.permissions.viewMetadata).toBe('denied'); });
    it('bounds supplied history without silently truncating it', () => expect(() => validateDocumentVersions(Array.from({ length: 1001 }, (_, n) => base({ versionId: String(n) })))).toThrow('1000'));
});
describe('expanded supplied metadata and revisions', () => {
    it('keeps description and version time as supplied', () => { const input = base({ description: 'Synthetic imported record', versionAt: '2026-11-28T09:00:00+03:00' }); const value = normalizeDocument(input); expect(value.description).toBe(input.description); expect(value.versionAt).toBe(input.versionAt); expect(value.uploadedAt).toBeUndefined(); });
    it('rejects invalid optional description/version timestamp', () => { expect(() => normalizeDocument(base({ description: ' ' }))).toThrow(); expect(() => normalizeDocument(base({ versionAt: '2026-11-28' }))).toThrow(); });
    it.each([null, false, 0])('rejects invalid progress representation %s', value => expect(() => documentProgress(value as never)).toThrow());
    it('rejects stale or missing opted-in response revisions', () => { for (const stateRevision of [undefined, 'older']) {
        const result = applyDocumentResponse(active(), { documentId: 'doc', versionId: 'v1', operationId: 'operation', type: 'succeeded', stateRevision });
        expect(result.accepted).toBe(false);
        expect(result.document.upload).toBe('uploading');
    } });
    it('accepts an exactly matching caller-selected snapshot revision', () => expect(applyDocumentResponse(active(), { documentId: 'doc', versionId: 'v1', operationId: 'operation', type: 'succeeded', stateRevision: 'snapshot-a' }).document.upload).toBe('uploaded'));
    it('preview/download request identities are supplied and contextual', () => { expect(documentIntent(base({ stateRevision: 'a' }), 'download', 'request-1')).toEqual({ documentId: 'doc', versionId: 'v1', action: 'download', stateRevision: 'a', requestId: 'request-1' }); expect(() => documentIntent(base(), 'download', 'doc')).toThrow(); });
    it('legacy intents do not invent request or snapshot identity', () => expect(documentIntent(base(), 'download')).toEqual({ documentId: 'doc', versionId: 'v1', action: 'download' }));
    it('cancellation failure is not upload failure or cancelled', () => { const pending = requestDocumentCancellation(active()).document; const value = applyDocumentResponse(pending, { documentId: 'doc', versionId: 'v1', operationId: 'operation', stateRevision: 'snapshot-a', type: 'cancel-failed', error: 'Cancellation unavailable; upload remains active' }).document; expect(value.upload).toBe('uploading'); expect(value.operation?.id).toBe('operation'); expect(value.error).toContain('upload remains active'); });
    it('completion needs no prior progress and later progress is ignored', () => { const done = applyDocumentResponse(active(), { documentId: 'doc', versionId: 'v1', operationId: 'operation', stateRevision: 'snapshot-a', type: 'succeeded' }).document; expect(done.upload).toBe('uploaded'); expect(applyDocumentResponse(done, { documentId: 'doc', versionId: 'v1', operationId: 'operation', stateRevision: 'snapshot-a', type: 'progress', progress: { transferredBytes: 1 } }).accepted).toBe(false); });
});
