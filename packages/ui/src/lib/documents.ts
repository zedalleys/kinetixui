/** Product-supplied document facts. No storage, requests, authorization engine or clock. */
export type DocumentPermission = "allowed" | "denied" | "unknown" | "pending";
export type DocumentAction = "viewMetadata" | "preview" | "download" | "upload" | "replace" | "remove" | "retry" | "cancel" | "review" | "approve" | "reject";
export type DocumentUploadState = "not-started" | "queued" | "uploading" | "uploaded" | "failed" | "cancellation-requested" | "cancelled" | "unknown";
export type DocumentReviewState = "not-submitted" | "pending-review" | "under-review" | "approved" | "rejected" | "changes-requested" | "unknown";
export type DocumentAvailability = "available" | "unavailable" | "restricted" | "missing" | "unknown";
export type DocumentPreview = "available" | "unavailable" | "unsupported" | "loading" | "failed" | "unknown";
export type DocumentOperationKind = "upload" | "retry" | "remove" | "replace" | "review";
export interface DocumentProgress {
    transferredBytes: number;
    totalBytes?: number;
}
export interface DocumentOperation {
    id: string;
    kind: DocumentOperationKind;
    phase: "pending" | "cancellation-requested";
}
export interface DocumentRecord {
    documentId: string;
    versionId: string;
    parentVersionId?: string;
    fileName: string;
    title?: string;
    description?: string;
    versionAt?: string;
    /** Optional product snapshot revision; opaque, never numerically ordered. */
    stateRevision?: string;
    mimeType?: string;
    sizeBytes?: number;
    createdAt?: string;
    modifiedAt?: string;
    uploadedAt?: string;
    reviewedAt?: string;
    source?: string;
    versionLabel?: string;
    metadata?: Record<string, string>;
    upload: DocumentUploadState;
    review: DocumentReviewState;
    availability: DocumentAvailability;
    preview: DocumentPreview;
    permissions: Partial<Record<DocumentAction, DocumentPermission>>;
    operation?: DocumentOperation;
    progress?: DocumentProgress;
    error?: string;
    /** Product-retained operation identities prevent reuse/replay. Bound 1,000; never silently truncate. */
    operationIds?: string[];
}
const UPLOAD = ["not-started", "queued", "uploading", "uploaded", "failed", "cancellation-requested", "cancelled", "unknown"];
const REVIEW = ["not-submitted", "pending-review", "under-review", "approved", "rejected", "changes-requested", "unknown"];
const AVAILABILITY = ["available", "unavailable", "restricted", "missing", "unknown"];
const PREVIEW = ["available", "unavailable", "unsupported", "loading", "failed", "unknown"];
const ACTIONS: DocumentAction[] = ["viewMetadata", "preview", "download", "upload", "replace", "remove", "retry", "cancel", "review", "approve", "reject"];
const KINDS = ["upload", "retry", "remove", "replace", "review"];
function nonblank(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function bytes(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }
/** Explicit timezone ISO string, actual calendar/time, millisecond precision at most. Preserve supplied text. */
function timestamp(value: unknown): boolean {
    if (typeof value !== "string")
        return false;
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
    if (!m)
        return false;
    const y = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const zone = m[7]!;
    return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]! && Number(m[4]) <= 23 && Number(m[5]) <= 59 && Number(m[6]) <= 59 && (zone === "Z" || (Number(zone.slice(1, 3)) <= 14 && Number(zone.slice(4)) <= 59 && (Number(zone.slice(1, 3)) < 14 || Number(zone.slice(4)) === 0))) && Number.isFinite(Date.parse(value));
}
export function documentKey(document: Pick<DocumentRecord, "documentId" | "versionId">): string { return JSON.stringify([document.documentId, document.versionId]); }
export function documentProgress(progress?: DocumentProgress): {
    state: "unknown" | "zero-total" | "determinate";
    percent: number | null;
} {
    if (progress === undefined)
        return { state: "unknown", percent: null };
    if (!bytes(progress.transferredBytes) || (progress.totalBytes !== undefined && (!bytes(progress.totalBytes) || progress.transferredBytes > progress.totalBytes)))
        throw new TypeError("Invalid document progress");
    if (progress.totalBytes === undefined)
        return { state: "unknown", percent: null };
    if (progress.totalBytes === 0)
        return { state: "zero-total", percent: null };
    return { state: "determinate", percent: progress.transferredBytes / progress.totalBytes * 100 };
}
export function normalizeDocument(input: DocumentRecord): DocumentRecord {
    if (!input || !nonblank(input.documentId) || !nonblank(input.versionId) || !nonblank(input.fileName))
        throw new TypeError("Document, version and filename required");
    if (input.parentVersionId !== undefined && (!nonblank(input.parentVersionId) || input.parentVersionId === input.versionId))
        throw new TypeError("Invalid parent version");
    if (input.sizeBytes !== undefined && !bytes(input.sizeBytes))
        throw new TypeError("Invalid file size");
    for (const field of ["title", "description", "mimeType", "source", "versionLabel", "error", "stateRevision"] as const)
        if (input[field] !== undefined && !nonblank(input[field]))
            throw new TypeError("Invalid supplied metadata: " + field);
    for (const field of ["createdAt", "modifiedAt", "uploadedAt", "reviewedAt", "versionAt"] as const)
        if (input[field] !== undefined && !timestamp(input[field]))
            throw new TypeError("Invalid explicit timestamp: " + field);
    if (!UPLOAD.includes(input.upload) || !REVIEW.includes(input.review) || !AVAILABILITY.includes(input.availability) || !PREVIEW.includes(input.preview))
        throw new TypeError("Invalid lifecycle state");
    if (!input.permissions || typeof input.permissions !== "object" || Array.isArray(input.permissions) || Object.entries(input.permissions).some(([key, value]) => !ACTIONS.includes(key as DocumentAction) || (value !== undefined && !["allowed", "denied", "unknown", "pending"].includes(value))))
        throw new TypeError("Invalid supplied permissions");
    if (input.metadata !== undefined && (!input.metadata || typeof input.metadata !== "object" || Array.isArray(input.metadata) || Object.entries(input.metadata).some(([key, value]) => !nonblank(key) || typeof value !== "string")))
        throw new TypeError("Invalid metadata map");
    const ids = input.operationIds ?? [];
    if (!Array.isArray(ids) || ids.length > 1000 || ids.some(id => !nonblank(id)) || new Set(ids).size !== ids.length)
        throw new TypeError("Invalid operation identity history");
    if (input.operation && (!nonblank(input.operation.id) || input.operation.id === input.documentId || input.operation.id === input.versionId || !KINDS.includes(input.operation.kind) || !["pending", "cancellation-requested"].includes(input.operation.phase) || !ids.includes(input.operation.id)))
        throw new TypeError("Invalid active operation");
    documentProgress(input.progress);
    // Known fields only; no filename-derived MIME, source, version or timestamps.
    return { documentId: input.documentId, versionId: input.versionId, parentVersionId: input.parentVersionId, fileName: input.fileName, title: input.title, description: input.description, versionAt: input.versionAt, stateRevision: input.stateRevision, mimeType: input.mimeType, sizeBytes: input.sizeBytes, createdAt: input.createdAt, modifiedAt: input.modifiedAt, uploadedAt: input.uploadedAt, reviewedAt: input.reviewedAt, source: input.source, versionLabel: input.versionLabel, metadata: input.metadata ? { ...input.metadata } : undefined, upload: input.upload, review: input.review, availability: input.availability, preview: input.preview, permissions: Object.fromEntries(Object.entries(input.permissions).filter(([, value]) => value !== undefined)), operation: input.operation ? { ...input.operation } : undefined, operationIds: [...ids], progress: input.progress ? { ...input.progress } : undefined, error: input.error };
}
/** One current version per document; duplicate filenames across distinct IDs are legitimate. */
export function normalizeDocuments(input: DocumentRecord[]): DocumentRecord[] {
    const documents = input.map(normalizeDocument);
    if (new Set(documents.map(document => document.documentId)).size !== documents.length)
        throw new TypeError("Duplicate current document identity");
    return documents;
}
export function canPresentDocumentAction(document: DocumentRecord, action: DocumentAction): boolean {
    if (document.permissions.viewMetadata !== "allowed" || document.permissions[action] !== "allowed")
        return false;
    if (action === "preview")
        return document.preview === "available" && document.availability === "available";
    if (action === "download")
        return document.availability === "available";
    if (action === "cancel")
        return !!document.operation && document.operation.phase === "pending" && ["upload", "retry", "replace"].includes(document.operation.kind);
    if (["upload", "replace", "remove", "retry", "review", "approve", "reject"].includes(action) && document.operation)
        return false;
    if (action === "retry")
        return document.upload === "failed" || document.upload === "cancelled";
    return true;
}
export interface DocumentIntent {
    documentId: string;
    versionId: string;
    action: DocumentAction;
    stateRevision?: string;
    requestId?: string;
    operationId?: string;
}
export function documentIntent(document: DocumentRecord, action: DocumentAction, requestId?: string): DocumentIntent | null {
    if (requestId !== undefined && (!nonblank(requestId) || requestId === document.documentId || requestId === document.versionId))
        throw new TypeError("Invalid supplied request identity");
    return canPresentDocumentAction(document, action) ? { documentId: document.documentId, versionId: document.versionId, action, ...(document.stateRevision === undefined ? {} : { stateRevision: document.stateRevision }), ...(requestId === undefined ? {} : { requestId }), ...(document.operation === undefined ? {} : { operationId: document.operation.id }) } : null;
}
export interface DocumentTransition {
    accepted: boolean;
    document: DocumentRecord;
    reason?: string;
}
function refused(document: DocumentRecord, reason: string): DocumentTransition { return { accepted: false, document, reason }; }
/** Pure proposed update. Product must explicitly accept it and retain identity history. */
export function beginDocumentOperation(input: DocumentRecord, kind: DocumentOperationKind, id: string): DocumentTransition {
    const document = normalizeDocument(input);
    if (!KINDS.includes(kind) || !nonblank(id) || id === document.documentId || id === document.versionId)
        throw new TypeError("Operation identity/kind required");
    if (document.operation)
        return refused(document, "operation-active");
    if (!canPresentDocumentAction(document, kind))
        return refused(document, "action-not-allowed");
    if (document.operationIds!.includes(id) || document.operationIds!.length >= 1000)
        return refused(document, "operation-id-reused-or-capacity");
    return { accepted: true, document: { ...document, operation: { id, kind, phase: "pending" }, operationIds: [...document.operationIds!, id], progress: undefined, error: ["upload", "retry", "replace"].includes(kind) ? undefined : document.error, upload: ["upload", "retry", "replace"].includes(kind) ? "uploading" : document.upload } };
}
export function requestDocumentCancellation(input: DocumentRecord): DocumentTransition {
    const document = normalizeDocument(input);
    if (!canPresentDocumentAction(document, "cancel"))
        return refused(document, "cancel-not-allowed");
    return { accepted: true, document: { ...document, upload: "cancellation-requested", operation: { ...document.operation!, phase: "cancellation-requested" } } };
}
export interface DocumentResponse {
    documentId: string;
    versionId: string;
    operationId: string;
    type: "progress" | "succeeded" | "failed" | "cancelled" | "cancel-rejected" | "cancel-failed";
    stateRevision?: string;
    progress?: DocumentProgress;
    error?: string;
    review?: DocumentReviewState;
}
/** Product-selected authoritative response. Guards identity, not network arrival chronology. */
export function applyDocumentResponse(input: DocumentRecord, response: DocumentResponse): DocumentTransition {
    const document = normalizeDocument(input), op = document.operation;
    if (response.error !== undefined && !nonblank(response.error))
        throw new TypeError("Invalid supplied operation error");
    if (!op || response.documentId !== document.documentId || response.versionId !== document.versionId || response.operationId !== op.id || (document.stateRevision !== undefined && response.stateRevision !== document.stateRevision))
        return refused(document, "stale-identity");
    const upload = ["upload", "retry", "replace"].includes(op.kind);
    if (response.type === "progress") {
        if (!upload || op.phase !== "pending" || !response.progress)
            return refused(document, "progress-not-applicable");
        documentProgress(response.progress);
        return { accepted: true, document: { ...document, progress: { ...response.progress } } };
    }
    if (response.type === "cancelled") {
        if (!upload || op.phase !== "cancellation-requested")
            return refused(document, "cancellation-not-requested");
        return { accepted: true, document: { ...document, upload: "cancelled", operation: undefined, progress: undefined } };
    }
    if (response.type === "cancel-rejected" || response.type === "cancel-failed") {
        if (response.type === "cancel-failed" && !nonblank(response.error))
            throw new TypeError("Cancellation failure reason required");
        if (!upload || op.phase !== "cancellation-requested")
            return refused(document, "cancellation-not-requested");
        return { accepted: true, document: { ...document, upload: "uploading", operation: { ...op, phase: "pending" }, error: response.error } };
    }
    if (response.type === "failed") {
        if (!nonblank(response.error))
            throw new TypeError("Failure reason required");
        return { accepted: true, document: { ...document, upload: upload ? "failed" : document.upload, operation: undefined, error: response.error } };
    }
    if (response.type !== "succeeded")
        throw new TypeError("Invalid response type");
    // Completion racing a requested cancel is an explicit product-selected receipt, not fabricated cancellation.
    if (op.kind === "review") {
        if (!response.review || !REVIEW.includes(response.review))
            throw new TypeError("Explicit review result required");
        return { accepted: true, document: { ...document, review: response.review, operation: undefined, error: document.upload === "failed" ? document.error : undefined } };
    }
    return { accepted: true, document: { ...document, upload: upload ? "uploaded" : document.upload, availability: op.kind === "remove" ? "missing" : document.availability, operation: undefined, error: undefined } };
}
/** Validate supplied bounded version relationships, without choosing current version or fetching parents. */
export function validateDocumentVersions(input: DocumentRecord[]): {
    versions: DocumentRecord[];
    complete: boolean;
    missingParents: {
        documentId: string;
        versionId: string;
        parentVersionId: string;
    }[];
} {
    if (!Array.isArray(input) || input.length > 1000)
        throw new TypeError("At most 1000 supplied versions supported");
    const versions = input.map(normalizeDocument), byKey = new Map<string, DocumentRecord>();
    for (const version of versions) {
        const key = documentKey(version);
        if (byKey.has(key))
            throw new TypeError("Duplicate document/version identity");
        byKey.set(key, version);
    }
    const missingParents: {
        documentId: string;
        versionId: string;
        parentVersionId: string;
    }[] = [], done = new Set<string>();
    for (const version of versions) {
        if (version.parentVersionId && !byKey.has(documentKey({ documentId: version.documentId, versionId: version.parentVersionId })))
            missingParents.push({ documentId: version.documentId, versionId: version.versionId, parentVersionId: version.parentVersionId });
        let current: DocumentRecord | undefined = version;
        const path = new Set<string>();
        while (current) {
            const key = documentKey(current);
            if (done.has(key))
                break;
            if (path.has(key))
                throw new TypeError("Cyclic version relationship");
            path.add(key);
            current = current.parentVersionId ? byKey.get(documentKey({ documentId: current.documentId, versionId: current.parentVersionId })) : undefined;
        }
        for (const key of path)
            done.add(key);
    }
    return { versions, complete: missingParents.length === 0, missingParents };
}
