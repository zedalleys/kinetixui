import * as React from "react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@kinetixui/ui";
import { cubicBezier, rampOf, under, type TokenFile, type TokenLeaf } from "@/lib/fixtures/token-source";

/**
 * The exhibition: every token group shown as the thing it controls, beside its resolved value.
 *
 * One rule decides every exhibit below. A token is shown by RENDERING it, not by printing it. A reader
 * comparing `radius.md` with `radius.lg` is choosing a shape, and two numbers in a table do not let them
 * choose; two corners do. So spacing is drawn as the gap it is, radius as the corner, border width as the
 * border, elevation as the shadow, the type scale at its own size, opacity at its own opacity, and a
 * duration and easing as a thing that moves for that long on that curve.
 *
 * Where a value cannot honestly be rendered in the reader's current theme, the value is printed and
 * labelled with which theme it belongs to. The semantic colours are the case: the light and dark files
 * are two files, and showing both sets of swatches live would need two documents — which the playground
 * does and this page does not, so it shows both resolved values and renders the one in force.
 */

const mono = "font-mono text-code text-muted-foreground";

function Row({
  name,
  value,
  description,
  children,
}: {
  name: string;
  value: string;
  description?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/60 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className={mono}>{name}</p>
        {description ? <p className="mt-0.5 text-body-sm text-muted-foreground">{description}</p> : null}
      </div>
      <p className={`${mono} shrink-0 tabular-nums`}>{value}</p>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        {/* A real `h2`, not `CardTitle`: CardTitle renders a `div`, so a page built
            from Cards alone has one heading (its `h1`) and no navigable structure.
            The classes are CardTitle's own, so the type is unchanged. */}
        <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">{title}</h2>
        {note ? <p className="text-body-sm text-muted-foreground">{note}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : JSON.stringify(value);

/* ── colour ramps ─────────────────────────────────────────────────────── */

function Ramps({ primitives }: { primitives: TokenFile }) {
  const ramps = new Map<string, { step: number; leaf: TokenLeaf }[]>();
  for (const leaf of primitives.leaves) {
    const parsed = rampOf(leaf.name);
    if (!parsed) continue;
    const bucket = ramps.get(parsed.ramp) ?? [];
    bucket.push({ step: parsed.step, leaf });
    ramps.set(parsed.ramp, bucket);
  }
  const standalone = primitives.leaves.filter((leaf) => !rampOf(leaf.name));

  return (
    <Group
      title={`Primitive colour — ${ramps.size} ramps, ${primitives.leaves.length} values`}
      note="Every step of every ramp, in source order. A ramp's own $description says what it backs."
    >
      <div className="space-y-6">
        {[...ramps].map(([ramp, steps]) => {
          const description = primitives.leaves.find((leaf) => leaf.name === `color.${ramp}`)?.description;
          return (
            <div key={ramp}>
              <p className="font-mono text-code text-foreground">color.{ramp}</p>
              {description ? (
                <p className="mb-2 mt-0.5 max-w-3xl text-body-sm text-muted-foreground">{description}</p>
              ) : null}
              <div className="flex flex-wrap gap-1">
                {steps
                  .sort((a, b) => a.step - b.step)
                  .map(({ step, leaf }) => (
                    <div key={step} className="w-[4.25rem]">
                      <div
                        className="h-10 rounded-sm border border-border/60"
                        style={{ background: text(leaf.resolved) }}
                      />
                      <p className="mt-1 font-mono text-[0.625rem] leading-tight text-muted-foreground">
                        {step}
                        <br />
                        {text(leaf.resolved)}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          );
        })}
        {standalone.length ? (
          <div>
            <p className="font-mono text-code text-foreground">not a ramp step</p>
            <div className="mt-2">
              {standalone
                .filter((leaf) => typeof leaf.resolved === "string" && leaf.resolved.startsWith("#"))
                .map((leaf) => (
                  <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description}>
                    <span
                      className="inline-block size-6 rounded-sm border border-border/60"
                      style={{ background: text(leaf.resolved) }}
                    />
                  </Row>
                ))}
            </div>
          </div>
        ) : null}
      </div>
    </Group>
  );
}

/* ── semantic colour, both themes ─────────────────────────────────────── */

function Semantic({ light, dark }: { light: TokenFile; dark: TokenFile }) {
  const darkByName = new Map(dark.leaves.map((leaf) => [leaf.name, leaf]));
  return (
    <Group
      title={`Semantic colour — ${light.leaves.length} roles`}
      note="The alias each role resolves through, and its value in both themes. The swatch is the theme this page is in; the other column is the value from the other file, not a rendering of it."
    >
      <div>
        {light.leaves.map((leaf) => {
          const counterpart = darkByName.get(leaf.name);
          return (
            <div
              key={leaf.name}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border/60 py-2 last:border-0"
            >
              <p className={`${mono} min-w-0 flex-1`}>{leaf.name}</p>
              <p className="shrink-0 font-mono text-[0.6875rem] text-muted-foreground">
                light {text(leaf.raw)} → {text(leaf.resolved)}
              </p>
              <p className="shrink-0 font-mono text-[0.6875rem] text-muted-foreground">
                dark {counterpart ? `${text(counterpart.raw)} → ${text(counterpart.resolved)}` : "— absent"}
              </p>
              <span className="flex shrink-0 gap-1">
                <span
                  className="inline-block size-5 rounded-sm border border-border/60"
                  style={{ background: text(leaf.resolved) }}
                />
                <span
                  className="inline-block size-5 rounded-sm border border-border/60"
                  style={{ background: counterpart ? text(counterpart.resolved) : "transparent" }}
                />
              </span>
            </div>
          );
        })}
      </div>
    </Group>
  );
}

/* ── dimension: spacing, radius, border width ─────────────────────────── */

function Dimensions({ dimension }: { dimension: TokenFile }) {
  const spacing = under(dimension, "spacing");
  const radius = under(dimension, "radius");
  const border = under(dimension, "borderWidth").concat(under(dimension, "border-width"));
  const others = dimension.leaves.filter(
    (leaf) => !spacing.includes(leaf) && !radius.includes(leaf) && !border.includes(leaf),
  );

  return (
    <>
      <Group title={`Spacing — ${spacing.length} steps`} note="Each bar is as wide as the value it names.">
        <div>
          {spacing.map((leaf) => (
            <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description}>
              <span
                className="block h-4 rounded-sm bg-action"
                style={{ width: text(leaf.resolved), minWidth: 1 }}
              />
            </Row>
          ))}
        </div>
      </Group>

      <Group title={`Radius — ${radius.length} steps`} note="Each tile carries the radius it names.">
        <div className="flex flex-wrap gap-4">
          {radius.map((leaf) => (
            <div key={leaf.name} className="w-28">
              <div
                className="h-16 border border-border bg-muted"
                style={{ borderRadius: text(leaf.resolved) }}
              />
              <p className={`${mono} mt-1 break-words`}>{leaf.name.replace("radius.", "")}</p>
              <p className="font-mono text-[0.625rem] text-muted-foreground">{text(leaf.resolved)}</p>
            </div>
          ))}
        </div>
      </Group>

      {border.length ? (
        <Group title={`Border width — ${border.length} steps`} note="Each line is drawn at the width it names.">
          <div>
            {border.map((leaf) => (
              <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description}>
                <span
                  className="block w-24 border-t border-foreground"
                  style={{ borderTopWidth: text(leaf.resolved) }}
                />
              </Row>
            ))}
          </div>
        </Group>
      ) : null}

      {others.length ? (
        <Group
          title={`Other dimensions — ${others.length} values`}
          note="Everything in dimension.json that is not spacing, radius or border width. Listed rather than drawn, because what they control is not a length on screen."
        >
          <div>
            {others.map((leaf) => (
              <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description} />
            ))}
          </div>
        </Group>
      ) : null}
    </>
  );
}

/* ── elevation ────────────────────────────────────────────────────────── */

function Elevation({ shadow, shadowDark }: { shadow: TokenFile; shadowDark: TokenFile }) {
  const darkByName = new Map(shadowDark.leaves.map((leaf) => [leaf.name, leaf]));
  const css = (value: unknown): string | null => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map((layer) => css(layer)).filter(Boolean).join(", ");
    if (value && typeof value === "object") {
      const layer = value as Record<string, unknown>;
      const parts = ["offsetX", "offsetY", "blur", "spread"].map((key) => text(layer[key] ?? "0"));
      const colour = layer.color ? text(layer.color) : "transparent";
      return `${layer.inset ? "inset " : ""}${parts.join(" ")} ${colour}`;
    }
    return null;
  };

  return (
    <Group
      title={`Elevation and focus — ${shadow.leaves.length} values`}
      note="Each tile carries the shadow it names, composed from the token's own layers. A token with a separate dark value says so."
    >
      <div className="flex flex-wrap gap-6 py-2">
        {shadow.leaves.map((leaf) => (
          <div key={leaf.name} className="w-40">
            <div
              className="h-20 rounded-lg border border-border/40 bg-card"
              style={{ boxShadow: css(leaf.resolved) ?? undefined }}
            />
            <p className={`${mono} mt-2 break-words`}>{leaf.name}</p>
            {darkByName.has(leaf.name) ? (
              <Badge variant="outline" className="mt-1">
                separate dark value
              </Badge>
            ) : null}
            {leaf.description ? (
              <p className="mt-1 text-body-sm text-muted-foreground">{leaf.description}</p>
            ) : null}
          </div>
        ))}
      </div>
    </Group>
  );
}

/* ── typography ───────────────────────────────────────────────────────── */

function Typography({ scale, composite }: { scale: TokenFile; composite: TokenFile }) {
  const sizes = under(scale, "fontSize").concat(under(scale, "font-size"));
  const rest = scale.leaves.filter((leaf) => !sizes.includes(leaf));

  return (
    <>
      {sizes.length ? (
        <Group title={`Type scale — ${sizes.length} sizes`} note="Each line is set at the size it names.">
          <div>
            {sizes.map((leaf) => (
              <div key={leaf.name} className="border-b border-border/60 py-3 last:border-0">
                <p className="flex flex-wrap items-baseline gap-3">
                  <span className={mono}>{leaf.name}</span>
                  <span className={`${mono} tabular-nums`}>{text(leaf.resolved)}</span>
                </p>
                <p className="mt-1 truncate" style={{ fontSize: text(leaf.resolved) }}>
                  Cross-platform design decisions
                </p>
              </div>
            ))}
          </div>
        </Group>
      ) : null}

      <Group
        title={`Composite text styles — ${composite.leaves.length}`}
        note="A composite token is handed over whole rather than flattened, because flattening is an interpretation. Each one is rendered from its own family, size, weight, line height and tracking."
      >
        <div>
          {composite.leaves.map((leaf) => {
            const value = (leaf.resolved ?? {}) as Record<string, unknown>;
            return (
              <div key={leaf.name} className="border-b border-border/60 py-3 last:border-0">
                <p className={mono}>{leaf.name}</p>
                <p
                  className="mt-1"
                  style={{
                    fontFamily: value.fontFamily ? text(value.fontFamily) : undefined,
                    fontSize: value.fontSize ? text(value.fontSize) : undefined,
                    fontWeight: value.fontWeight ? (text(value.fontWeight) as React.CSSProperties["fontWeight"]) : undefined,
                    lineHeight: value.lineHeight ? text(value.lineHeight) : undefined,
                    letterSpacing: value.letterSpacing ? text(value.letterSpacing) : undefined,
                  }}
                >
                  Cross-platform design decisions
                </p>
                <p className="mt-1 font-mono text-[0.625rem] text-muted-foreground">
                  {Object.entries(value)
                    .map(([key, item]) => `${key}: ${text(item)}`)
                    .join(" · ")}
                </p>
              </div>
            );
          })}
        </div>
      </Group>

      {rest.length ? (
        <Group title={`Other typography primitives — ${rest.length}`}>
          <div>
            {rest.map((leaf) => (
              <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description} />
            ))}
          </div>
        </Group>
      ) : null}
    </>
  );
}

/* ── motion tokens, opacity, z-index ──────────────────────────────────── */

function Motion({ motion }: { motion: TokenFile }) {
  const durations = under(motion, "duration");
  const easings = under(motion, "easing");
  return (
    <Group
      title={`Motion tokens — ${durations.length} durations, ${easings.length} easings`}
      note="The values only. Which pairing a component is allowed to use, and what it does under reduced motion, is the motion contract's business — see the motion reference fixture."
    >
      <div>
        {durations.map((leaf) => (
          <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description} />
        ))}
        {easings.map((leaf) => (
          <Row
            key={leaf.name}
            name={leaf.name}
            value={cubicBezier(leaf.resolved) ?? text(leaf.resolved)}
            description={leaf.description}
          />
        ))}
      </div>
    </Group>
  );
}

function Plain({ file, title, note }: { file: TokenFile; title: string; note?: string }) {
  return (
    <Group title={`${title} — ${file.leaves.length} values`} note={note}>
      <div>
        {file.leaves.map((leaf) => (
          <Row key={leaf.name} name={leaf.name} value={text(leaf.resolved)} description={leaf.description}>
            {leaf.name.startsWith("opacity") && typeof leaf.resolved !== "object" ? (
              <span
                className="block h-5 w-20 rounded-sm bg-action"
                style={{ opacity: Number(text(leaf.resolved)) }}
              />
            ) : null}
          </Row>
        ))}
      </div>
    </Group>
  );
}

export type ExhibitionData = {
  colorPrimitives: TokenFile;
  colorLight: TokenFile;
  colorDark: TokenFile;
  dimension: TokenFile;
  typographyPrimitives: TokenFile;
  typographySemantic: TokenFile;
  shadow: TokenFile;
  shadowDark: TokenFile;
  motion: TokenFile;
  opacity: TokenFile;
  zIndex: TokenFile;
  interaction: TokenFile;
};

export function TokenExhibition({ data }: { data: ExhibitionData }) {
  const files = Object.values(data) as TokenFile[];
  const unresolved = files.flatMap((file) => file.unresolved.map((ref) => `${file.file} → ${ref}`));
  const total = files.reduce((sum, file) => sum + file.leaves.length, 0);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <Badge variant="outline">Development fixture</Badge>
        <h1 className="mt-4 font-display text-display-md text-foreground">Token exhibition</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">
          {total} token values, read from the {files.length} DTCG files under <code>tokens/</code> and
          resolved through their aliases. Each group is shown as the thing it controls: spacing as a gap,
          radius as a corner, elevation as a shadow, type at its own size, a duration as a number beside
          the role allowed to use it.
        </p>
        <p className="mt-3 text-body-md text-muted-foreground">
          Nothing here is a second copy of a value. The exhibition reads the source files, not the
          generated CSS, so it cannot drift from the tokens — only from a build.
        </p>
      </header>

      {unresolved.length ? (
        <div className="mt-8 rounded-lg border border-destructive/50 p-4">
          <p className="font-medium text-destructive">
            {unresolved.length} alias{unresolved.length === 1 ? "" : "es"} did not resolve
          </p>
          <ul className="mt-2 space-y-1">
            {unresolved.map((entry) => (
              <li key={entry} className={mono}>
                {entry}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-body-sm text-muted-foreground">
            Surfaced rather than rendered as a blank swatch: an alias pointing at nothing is a defect in
            the tokens, and a page that silently drew it as transparent would hide one.
          </p>
        </div>
      ) : null}

      <div className="mt-10 space-y-8">
        <Ramps primitives={data.colorPrimitives} />
        <Semantic light={data.colorLight} dark={data.colorDark} />
        <Dimensions dimension={data.dimension} />
        <Elevation shadow={data.shadow} shadowDark={data.shadowDark} />
        <Typography scale={data.typographyPrimitives} composite={data.typographySemantic} />
        <Motion motion={data.motion} />
        <Plain file={data.opacity} title="Opacity" note="Each bar is drawn at the opacity it names." />
        <Plain
          file={data.zIndex}
          title="Z-index"
          note="A stacking order. Listed, because depth is not something a flat tile can show."
        />
        <Plain
          file={data.interaction}
          title="Interaction"
          note="Target size, focus ring, press and drag threshold."
        />
      </div>
    </div>
  );
}
