/**
 * figma-compiler.d.mts — the types of figma-compiler.mjs.
 *
 * `compile`'s JSDoc says `@returns {{ ops: object[], pages: object[], adapter: object }}`, which is
 * why `result.count` was a type error although the function does return it: the value is
 * `{ ...adapter.finish(), pages, adapter }` and `finish()` returns `{ ops, count }`
 * (figma-compiler.mjs:52). The declaration follows the code, not the JSDoc.
 */
import type { Registries } from "./contracts.d.mts";

export type FigmaHandle = { id: string; kind: string };
/** One entry of the operation log. `op` is the call; the rest is that call's spec. */
export type FigmaOp = { op: string; handle?: string; parent?: string; child?: string } & Record<string, unknown>;
export type CompiledPage = { pageId: string; handle: string };

export type FigmaAdapter = {
  local: boolean;
  createFrame(spec: Record<string, unknown>): FigmaHandle;
  createText(spec: Record<string, unknown>): FigmaHandle;
  appendChild(parent: FigmaHandle, child: FigmaHandle): void;
  finish(): { ops: FigmaOp[]; count: number };
};

export type Compilation = { ops: FigmaOp[]; count: number; pages: CompiledPage[]; adapter: FigmaAdapter };

export declare const ADAPTER_CONTRACT: Record<string, string>;
export declare function loadSpacing(file?: string): Record<string, number>;
export declare function inMemoryAdapter(): FigmaAdapter;
/** Throws if any operation names a URL or a file key, so "nothing left this process" is a record. */
export declare function assertLocalOnly(run: { ops: FigmaOp[] }): void;
export declare function compile(
  doc: unknown,
  options?: { adapter?: FigmaAdapter; spacing?: unknown; registries?: Registries; validate?: boolean },
): Compilation;
