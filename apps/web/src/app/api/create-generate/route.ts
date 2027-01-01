import { NextRequest, NextResponse } from "next/server";
import { runGeneration } from "@/lib/create-export/run";
import { DOMAINS, ROWS, ships, workflowParts, WORKFLOWS } from "@/lib/business-discovery";
import { refOfSlug, exportCapability, describeCapability } from "@/lib/create-export/capability";

/**
 * /api/create-generate — one generation run, on an explicitly enabled local development server.
 *
 * The three engines are Node ESM modules, so the run happens here rather than in the browser. The
 * gate is the SAME pair `api/create-studio/route.ts` already requires — development build, the
 * `KINETIX_CREATE_DEV` flag, and a loopback host — because a second gate is a second thing to get
 * right, and this endpoint runs more of the pipeline than that one does.
 *
 * Nothing here reaches a network: the provider is a seeded local function, the Figma compiler is
 * given an in-memory adapter, and `lifecycle.test.ts` asserts that no module in the export path
 * contains a fetch, an http client, `eval`, `Function`, a child process or `vm`.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function developmentAllowed(request: NextRequest) {
  try {
    const host = new URL("http://" + request.headers.get("host"));
    return process.env.NODE_ENV === "development" && process.env.KINETIX_CREATE_DEV === "1" && ["localhost", "127.0.0.1", "[::1]"].includes(host.hostname);
  } catch { return false; }
}

function response(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

/**
 * Which parts of the contract the brief's domain cites, through the slug/ref bridge. A domain with
 * no workflow, or one citing nothing exportable, returns an empty list — which the provider treats
 * as "use the whole contract", never as "plan nothing".
 */
function preferredFor(domainId: string | undefined) {
  const domain = DOMAINS.find((d) => d.id === String(domainId ?? "").replace(/^domain:/, ""));
  if (!domain) return { domain: null as string | null, workflows: [] as string[], cited: [] as string[], preferred: [] as string[] };
  const workflows = WORKFLOWS.filter((w) => w.domain === domain.id);
  const parts = workflows.map(workflowParts);
  const cited = [...new Set(parts.flatMap((p) => p.components))].sort();
  const blocks = [...new Set(parts.flatMap((p) => p.blocks))].sort();
  const preferred = [...cited.map(refOfSlug).filter((r): r is string => r !== undefined), ...blocks];
  return { domain: domain.id, workflows: workflows.map((w) => w.id), cited, preferred };
}

/** The capability a reader can discover before running anything. */
export async function GET(request: NextRequest) {
  if (!developmentAllowed(request)) {
    return response({ code: "NOT_CONFIGURED", message: "Create Studio's local generation preview is available only on an explicitly enabled local development server." }, 404);
  }
  const capability = exportCapability();
  return response({
    summary: describeCapability(capability),
    source: capability.source,
    components: capability.components.map((c) => ({ ref: c.ref, label: c.label })),
    layouts: capability.layouts.map((l) => ({ ref: l.ref, label: l.label })),
    blocks: capability.blocks,
    interactions: capability.interactions,
    platforms: capability.platforms,
    unsupported: capability.unsupported,
    domains: DOMAINS.map((d) => ({ id: d.id, title: d.title, workflows: d.workflows.length, ships: d.counts.existing + d.counts.partial > 0 })),
    shippingRows: Object.values(ROWS).filter(ships).length,
  });
}

export async function POST(request: NextRequest) {
  if (!developmentAllowed(request)) {
    return response({ code: "NOT_CONFIGURED", message: "Local generation preview is not configured." }, 404);
  }
  if (request.headers.get("origin") !== `${request.nextUrl.protocol}//${request.headers.get("host")}`) {
    return response({ code: "ORIGIN_REJECTED", message: "Open the generation preview on this local server before running it." }, 403);
  }
  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 32_000) return response({ code: "REQUEST_TOO_LARGE", message: "This description is too long." }, 413);
    body = JSON.parse(text);
  } catch {
    return response({ code: "INVALID_REQUEST", message: "The request could not be read." }, 400);
  }
  if (!body || typeof body !== "object" || !("brief" in body) || typeof body.brief !== "string" || body.brief.trim().length < 8) {
    return response({ code: "INVALID_REQUEST", message: "Describe the application in at least a few words." }, 400);
  }
  const requirements = "requirements" in body && Array.isArray(body.requirements)
    ? body.requirements.filter((r): r is string => typeof r === "string").slice(0, 24)
    : [];
  const requestId = "requestId" in body && typeof body.requestId === "string" && /^req_[A-Za-z0-9_-]{4,48}$/.test(body.requestId)
    ? body.requestId
    : `req_local${Date.now().toString(36)}`;
  // The generation mode the workspace submitted. It used to be discarded and `"partial"` passed in
  // its place, so turning off "Keep what can be built (partial mode)" did nothing and the strict
  // refusal path could not be reached from the preview at all. Codex finding 4905631940.
  //
  // Absent is the existing default and stays that way: `runGeneration` applies `?? "partial"`, the
  // preview's documented behaviour. A value that is present but is not one of the two modes is
  // REFUSED rather than quietly read as partial — silently downgrading an explicit choice is the
  // defect this corrects, and a request naming a mode this server does not have is not a request it
  // can honour.
  let mode: "strict" | "partial" | undefined;
  if ("mode" in body && body.mode !== undefined) {
    if (body.mode !== "strict" && body.mode !== "partial") {
      return response({ code: "INVALID_REQUEST", message: "Generation mode must be \"strict\" or \"partial\"." }, 400);
    }
    mode = body.mode;
  }

  try {
    // Imported here rather than at module scope: these are the Node engines, and a route that is
    // 404 in production should not pull them into the build graph of every request.
    const [{ buildBlueprint }, { check, loadRegistries }, { inspect }, { classifyRequirements }, figmaCompiler, { validateProps }] = await Promise.all([
      import("../../../../../../scripts/create-engines/blueprint.mjs"),
      import("../../../../../../scripts/create-engines/contracts.mjs"),
      import("../../../../../../scripts/create-engines/quality.mjs"),
      import("../../../../../../scripts/create-engines/pipeline.mjs"),
      import("../../../../../../scripts/create-engines/figma-compiler.mjs"),
      import("@/lib/create-studio/registry"),
    ]);

    const discovery = preferredFor("domain" in body && typeof body.domain === "string" ? body.domain : undefined);
    const outcome = runGeneration(
      { brief: body.brief.trim(), requirements, requestId, ...(mode === undefined ? {} : { mode }) },
      {
        // The three engines are untyped Node ESM modules; every caller in the repository crosses
        // that boundary the same way, and `run.ts` states the shape it needs.
        buildBlueprint: buildBlueprint as never,
        check: check as never,
        inspect: inspect as never,
        validateProps: validateProps as never,
        registries: loadRegistries(),
        classifyRequirements,
        preferred: discovery.preferred,
        figma: {
          compile: figmaCompiler.compile as never,
          adapter: figmaCompiler.inMemoryAdapter,
          spacing: figmaCompiler.loadSpacing,
        },
      },
    );
    return response({ ...outcome, discovery });
  } catch (error) {
    // A broken run is reported as a failure and never as a refusal: the two mean different things,
    // and `session.ts` keeps them apart on the client for the same reason.
    return response({ code: "RUN_FAILED", message: `The run could not be completed: ${String((error as Error).message).slice(0, 300)}` }, 500);
  }
}
