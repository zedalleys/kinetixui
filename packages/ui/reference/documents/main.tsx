import * as React from "react";
import { createRoot } from "react-dom/client";
import { renderDocumentFiles } from "../../src/lib/documents-react";
import { beginDocumentOperation, requestDocumentCancellation, applyDocumentResponse, type DocumentRecord, type DocumentResponse, type DocumentIntent } from "../../src/lib/documents";
import { industryDocuments, syntheticDocument } from "./fixtures";
import "./.generated.css";
interface Driver {
    mode: (mode: "accept" | "reject" | "delay") => void;
    release: () => void;
    patch: (patch: Partial<DocumentRecord>) => void;
    reset: () => void;
    reorder: () => void;
    response: (response: DocumentResponse) => void;
    version: (versionId: string) => void;
    records: () => DocumentRecord[];
}
declare global {
    interface Window {
        kxDocuments: Driver;
    }
}
function Fixture() {
    const [records, setRecords] = React.useState<DocumentRecord[]>([syntheticDocument(), syntheticDocument({ documentId: "live-2", fileName: "next-document.txt", sizeBytes: 1024, upload: "failed", error: "Synthetic upload failure" })]);
    const latest = React.useRef(records);
    latest.current = records;
    const [intents, setIntents] = React.useState<DocumentIntent[]>([]);
    const mode = React.useRef<"accept" | "reject" | "delay">("accept"), delayed = React.useRef<(() => void) | null>(null), serial = React.useRef(0);
    const apply = (update: () => void) => {
        if (mode.current === "accept")
            update();
        else if (mode.current === "delay")
            delayed.current = update;
    };
    const intent = (value: DocumentIntent) => {
        setIntents(old => [...old, value]);
        const current = latest.current.find(d => d.documentId === value.documentId && d.versionId === value.versionId);
        if (!current)
            return;
        const next = value.action === "cancel" ? requestDocumentCancellation(current) : ["remove", "retry", "replace"].includes(value.action) ? beginDocumentOperation(current, value.action as "remove" | "retry" | "replace", "synthetic-operation-" + (++serial.current)) : null;
        if (next?.accepted)
            apply(() => setRecords(old => old.map(d => d === current ? next.document : d)));
    };
    React.useEffect(() => {
        window.kxDocuments = { mode: value => { mode.current = value; }, release: () => { delayed.current?.(); delayed.current = null; }, reorder: () => setRecords(old => [...old].reverse()), patch: patch => setRecords(old => old.map((d, i) => i ? d : { ...d, ...patch })), reset: () => { setRecords([syntheticDocument(), syntheticDocument({ documentId: "live-2", fileName: "next-document.txt", sizeBytes: 1024, upload: "failed", error: "Synthetic upload failure" })]); setIntents([]); mode.current = "accept"; delayed.current = null; }, response: response => setRecords(old => old.flatMap(d => {
                if (d.documentId !== response.documentId)
                    return [d];
                const result = applyDocumentResponse(d, response);
                if (!result.accepted)
                    return [d];
                return result.document.availability === "missing" ? [] : [result.document];
            })), version: versionId => setRecords(old => old.map((d, i) => i ? d : { ...d, parentVersionId: d.versionId, versionId, upload: "not-started", review: "not-submitted", operation: undefined, progress: undefined, error: undefined })), records: () => latest.current };
    }, []);
    return <main className="mx-auto flex max-w-5xl min-w-0 flex-col gap-6 bg-background p-4 text-foreground">
 <h1>Shared documents — synthetic metadata and intents</h1>
 <section aria-label="Live documents">{renderDocumentFiles({ records, onIntent: intent, createIntentId: () => "synthetic-intent-" + (++serial.current), labels: { browse: "Select synthetic files" }, selectionPermission: "allowed", multiple: true, onFilesSelected: files => apply(() => setRecords(old => [...old, ...files.map(file => syntheticDocument({ documentId: "selected-" + (++serial.current), versionId: "new-revision", fileName: file.name, sizeBytes: file.size, mimeType: file.type || undefined, upload: "not-started", review: "not-submitted" }))])) })}</section>
 <output data-testid="intents" className="min-w-0 break-all">{JSON.stringify(intents)}</output>
 <section aria-label="Industry examples" className="grid min-w-0 gap-4 md:grid-cols-2">{industryDocuments.map(({ industry, document }) => <article key={document.documentId} data-industry={industry} className="min-w-0"><h2>{document.title}</h2>{renderDocumentFiles({ records: [document], selectionPermission: "denied" })}</article>)}</section>
 </main>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
