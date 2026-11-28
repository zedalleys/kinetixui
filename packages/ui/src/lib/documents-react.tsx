"use client";
import * as React from "react";
import { FileUpload, FileUploadItem, type UploadFile } from "../components/file-upload";
import { Button } from "../components/button";
import { Progress } from "../components/progress";
import { normalizeDocuments, canPresentDocumentAction, documentIntent, documentKey, documentProgress, type DocumentAction, type DocumentRecord, type DocumentIntent, type DocumentPermission } from "./documents";
export interface DocumentViewLabels {
    empty?: string;
    browse?: string;
    unknown?: string;
    bytes?: string;
    version?: string;
    source?: string;
    upload?: string;
    review?: string;
    availability?: string;
    preview?: string;
    progress?: string;
    description?: string;
    /** Localized non-progress state-change announcement. */
    announceChange?: (document: DocumentRecord) => string;
    zeroTotal?: string;
    unknownTotal?: string;
    states?: Partial<Record<string, string>>;
    actions?: Partial<Record<DocumentAction, string>>;
}
export interface DocumentFilesOptions {
    records: DocumentRecord[];
    onIntent?: (intent: DocumentIntent) => void;
    /** Caller supplies stable request IDs when asynchronous preview/download tracking is needed. */
    createIntentId?: (document: DocumentRecord, action: DocumentAction) => string;
    /** Selection is an intent only; supplied collection permissions do not authorize services. */
    selectionPermission: DocumentPermission;
    onFilesSelected?: (files: File[]) => void;
    multiple?: boolean;
    accept?: string;
    disabled?: boolean;
    labels?: DocumentViewLabels;
}
export function documentUploadFile(document: DocumentRecord): UploadFile {
    return { id: documentKey(document), name: document.fileName + " — " + (document.versionLabel ?? document.versionId) + " (" + document.documentId + ")", size: document.sizeBytes, status: document.upload === "failed" ? "error" : document.upload === "uploading" || document.upload === "cancellation-requested" ? "loading" : document.upload === "uploaded" ? "uploaded" : undefined };
}
function DocumentFilesView(options: DocumentFilesOptions) {
    const { onIntent, disabled, labels = {} } = options;
    const records = normalizeDocuments(options.records).filter(document => canPresentDocumentAction(document, "viewMetadata"));
    const latest = React.useRef({ options, records });
    React.useLayoutEffect(() => { latest.current = { options, records }; });
    const [announcement, setAnnouncement] = React.useState("");
    const announcedKeys = React.useRef<string[]>([]);
    const previousStates = React.useRef<Map<string, string> | null>(null);
    React.useEffect(() => {
        const signatures = new Map(records.map(document => [documentKey(document), JSON.stringify([document.fileName, document.upload, document.review, document.availability, document.preview, document.permissions, document.operation?.phase])]));
        const previous = previousStates.current;
        previousStates.current = signatures;
        if (!previous)
            return;
        const changed = records.filter(document => previous.get(documentKey(document)) !== signatures.get(documentKey(document)));
        if (changed.length) {
            announcedKeys.current = changed.map(documentKey);
            setAnnouncement(changed.map(document => labels.announceChange?.(document) ?? `${document.fileName}: ${document.upload}, ${document.review}, ${document.availability}; actions ${Object.entries(document.permissions).map(([name, decision]) => name + ": " + decision).join(", ")}`).join(". "));
        }
        else if ([...previous.keys()].some(key => !signatures.has(key))) {
            announcedKeys.current = [];
            setAnnouncement("");
        }
    });
    const root = React.useRef<HTMLDivElement>(null);
    const focus = React.useRef<{
        node: HTMLElement;
        key: string;
        order: string[];
    } | null>(null);
    React.useLayoutEffect(() => {
        const previous = focus.current, element = root.current;
        if (!previous || !element || previous.node.isConnected)
            return;
        const active = element.ownerDocument.activeElement;
        if (active && active !== element.ownerDocument.body && active !== element.ownerDocument.documentElement && active.isConnected)
            return;
        const oldIndex = previous.order.indexOf(previous.key);
        const keys = [...previous.order.slice(oldIndex + 1), ...previous.order.slice(0, oldIndex).reverse(), ...records.map(documentKey)];
        const peers = Array.from(element.querySelectorAll<HTMLElement>("[data-document-key]"));
        let target: HTMLElement | undefined;
        for (const key of keys) {
            const row = peers.find(peer => peer.dataset.documentKey === key);
            target = row?.querySelector<HTMLElement>("button:not(:disabled)") ?? undefined;
            if (target)
                break;
        }
        (target ?? element.querySelector<HTMLElement>("[data-slot=button]:not(:disabled)") ?? element).focus();
        focus.current = null;
    });
    const emit = (document: DocumentRecord, action: DocumentAction) => {
        const current = latest.current;
        if (current.options.disabled)
            return;
        const selected = current.records.find(value => documentKey(value) === documentKey(document) && value.stateRevision === document.stateRevision);
        if (!selected || !canPresentDocumentAction(selected, action))
            return;
        const intent = documentIntent(selected, action, current.options.createIntentId?.(selected, action));
        if (intent)
            current.options.onIntent?.(intent);
    };
    const state = (value: string) => labels.states?.[value] ?? value.replaceAll("-", " ");
    const unknown = labels.unknown ?? "Unknown";
    return <div ref={root} tabIndex={-1} className="flex min-w-0 flex-col gap-4" data-document-files="" onFocusCapture={event => {
            const node = event.target as HTMLElement, key = node.closest<HTMLElement>("[data-document-key]")?.dataset.documentKey;
            if (key)
                focus.current = { node, key, order: records.map(documentKey) };
        }}>
 <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announcedKeys.current.every(key => records.some(document => documentKey(document) === key)) ? announcement : ""}</p>
 <FileUpload files={[]} multiple={options.multiple} accept={options.accept} disabled={disabled || options.selectionPermission !== "allowed"} buttonLabel={labels.browse ?? "Browse files"} onFilesSelected={files => {
            if (!disabled && options.selectionPermission === "allowed")
                options.onFilesSelected?.(files);
        }}/>
 {records.length === 0 && <p>{labels.empty ?? "No available document metadata"}</p>}
 <ul className="flex min-w-0 flex-col gap-4">{records.map(document => {
            const key = documentKey(document), file = documentUploadFile(document), progress = documentProgress(document.progress);
            const action = (name: DocumentAction) => !disabled && !!onIntent && canPresentDocumentAction(document, name);
            const failure = document.error ?? (document.upload === "failed" ? state("failed") : undefined);
            return <li key={key} data-document-key={key} className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
   <ul className="[&>li>div>p:first-child]:whitespace-normal [&>li>div>p:first-child]:break-all"><FileUploadItem file={file} onRemove={action("remove") && !labels.actions?.remove ? () => emit(document, "remove") : undefined}/></ul>
   <dl className="flex min-w-0 flex-col gap-1 text-body-sm [overflow-wrap:anywhere]">
    <div><dt className="inline font-semibold">{labels.version ?? "Version"}: </dt><dd className="inline">{document.versionLabel ?? document.versionId}</dd></div>
    <div><dt className="inline font-semibold">{labels.bytes ?? "Size bytes"}: </dt><dd className="inline">{document.sizeBytes === undefined ? unknown : document.sizeBytes}</dd></div>
    <div><dt className="inline font-semibold">{labels.source ?? "Source"}: </dt><dd className="inline">{document.source ?? unknown}</dd></div>
    {document.description && <div><dt className="inline font-semibold">{labels.description ?? "Description"}: </dt><dd className="inline">{document.description}</dd></div>}
    {(["createdAt", "modifiedAt", "uploadedAt", "reviewedAt", "versionAt"] as const).map(field => document[field] !== undefined ? <div key={field}><dt className="inline font-semibold">{field}: </dt><dd className="inline">{document[field]}</dd></div> : null)}
    {(["upload", "review", "availability", "preview"] as const).map(field => <div key={field} data-document-state={field}><dt className="inline font-semibold">{labels[field] ?? field}: </dt><dd className="inline">{state(document[field])}</dd></div>)}
   </dl>
   {failure && <p role="alert" className="text-body-sm text-destructive">{failure}</p>}
   {(document.upload === "uploading" || document.upload === "cancellation-requested") && <div className="min-w-0">
    <Progress value={progress.percent} aria-label={(labels.progress ?? "Transfer progress") + " " + file.name} aria-valuetext={progress.state === "determinate" ? Math.round(progress.percent!) + "% bytes transferred; " + state(document.upload) : progress.state === "zero-total" ? (labels.zeroTotal ?? "Zero byte total; awaiting acknowledgement") : (labels.unknownTotal ?? "Unknown total")}/>
    <p className="text-body-sm">{progress.state === "determinate" ? Math.round(progress.percent!) + "%" : progress.state === "zero-total" ? (labels.zeroTotal ?? "Zero byte total; awaiting acknowledgement") : (labels.unknownTotal ?? "Unknown total")}</p>
   </div>}
   <div className="flex min-w-0 flex-wrap gap-2">{(["remove", "cancel", "retry", "preview", "download", "replace", "review", "approve", "reject"] as const).filter(name => name !== "remove" || !!labels.actions?.remove).map(name => action(name) ? <Button key={name} size="sm" variant="Outline" type="button" aria-label={(labels.actions?.[name] ?? name) + " " + file.name} onClick={() => emit(document, name)}>{labels.actions?.[name] ?? name}</Button> : null)}</div>
  </li>;
        })}</ul>
 </div>;
}
/** Existing component composition helper; no new public catalogue identity. */
export function renderDocumentFiles(options: DocumentFilesOptions): React.ReactElement { return <DocumentFilesView {...options}/>; }
