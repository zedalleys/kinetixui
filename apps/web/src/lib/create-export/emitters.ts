/**
 * emitters.ts — the six added component emitters, kept OUT of the recovered exporter.
 *
 * `recovered/react-export.ts` is a byte recovery of #575's `export.ts`, and the value of a recovered
 * implementation is that it stays the one that was reviewed. So this milestone's emitters live here
 * and the recovered file gains one import and one `default:` case that consults this table — two
 * line deltas, disclosed in its own header, instead of six new cases written into someone else's
 * reviewed code.
 *
 * Every emitter below renders the REAL component with its REAL props. The checks that keep that
 * honest are in `emitters.test.ts` and in the consumer verification: the generated application is
 * packed, typechecked and built against the published tarballs, so an emitter naming a prop that
 * does not exist fails the build rather than passing a snapshot.
 *
 * What these emitters cannot do, stated rather than implied: the exporter emits literal props and no
 * state, so `Switch` renders in its generated position and does not move, and `Progress` shows its
 * generated value and does not advance. That is a property of the export model, not of the
 * components, and `capability.ts` says so in the text handed to the provider.
 */
import type { Props } from "../create-studio/registry";

export type EmitterContext = {
  /** Defaults merged with the node's own props, exactly as the recovered exporter computes them. */
  props: Props;
  /** The `style={...}` attribute string the recovered exporter already built. */
  style: string;
  /** Rendered children, empty for every non-container. */
  children: string;
  nodeId: string;
  /** JSON-encodes a value the way the recovered exporter does, escaping `<`. */
  expression: (value: unknown) => string;
  /** Records a symbol that must be imported from @kinetixui/ui. */
  requireImports: (...symbols: string[]) => void;
};

export type Emitter = (context: EmitterContext) => string;

export const EMITTERS: Readonly<Record<string, Emitter>> = Object.freeze({
  // Alert's own AlertTitle is deliberately not a heading (see alert.tsx): role="alert" carries the
  // semantics, so the generated markup does not add a level either.
  "component:Alert": ({ props, style, expression, requireImports }) => {
    requireImports("Alert", "AlertTitle");
    const description = String(props.description ?? "").trim();
    if (description) requireImports("AlertDescription");
    return `<Alert variant={${expression(props.variant)}} ${style}><AlertTitle>{${expression(props.title)}}</AlertTitle>${
      description ? `<AlertDescription>{${expression(props.description)}}</AlertDescription>` : ""
    }</Alert>`;
  },

  // `trend: "none"` means no trend indicator at all, so the prop is omitted rather than passed as a
  // string the component's union does not contain.
  "component:Metric": ({ props, style, expression, requireImports }) => {
    requireImports("Metric");
    const trend = String(props.trend ?? "none");
    const parts = [`label={${expression(props.label)}}`, `value={${expression(props.value)}}`];
    if (trend !== "none") {
      parts.push(`trend={${expression(trend)}}`);
      if (String(props.change ?? "").trim()) parts.push(`change={${expression(props.change)}}`);
    }
    return `<Metric ${parts.join(" ")} ${style} />`;
  },

  // Progress is a Radix root with no visible label of its own, so the generated name is an
  // aria-label. `max` is passed verbatim; progress.tsx withholds a non-finite one itself.
  "component:Progress": ({ props, style, expression, requireImports }) => {
    requireImports("Progress");
    return `<Progress aria-label={${expression(props.label)}} value={${expression(Number(props.value))}} max={${expression(Number(props.max))}} ${style} />`;
  },

  // `checked` without `onCheckedChange` is a controlled Radix switch that cannot move. That is the
  // export model's limit, and `defaultChecked` would be worse: it would look interactive and still
  // do nothing on submit. Generated as read-only, and said so.
  "component:Switch": ({ props, style, expression, requireImports }) => {
    requireImports("Switch");
    return `<Switch aria-label={${expression(props.label)}} aria-readonly={true} checked={${expression(Boolean(props.checked))}} disabled={${expression(Boolean(props.disabled))}} ${style} />`;
  },

  // AvatarImage is emitted only with a src, because an image with an empty src is a broken request
  // in every browser. Without one, the fallback is the whole component, which is a valid Avatar.
  "component:Avatar": ({ props, style, expression, requireImports }) => {
    requireImports("Avatar", "AvatarFallback");
    const src = String(props.src ?? "").trim();
    if (src) requireImports("AvatarImage");
    return `<Avatar ${style}>${
      src ? `<AvatarImage src={${expression(src)}} alt={${expression(props.alt)}} />` : ""
    }<AvatarFallback>{${expression(props.fallback)}}</AvatarFallback></Avatar>`;
  },

  // Two fixed rows, following the Tabs precedent. The second row is emitted only when it carries a
  // term, so a one-row list does not ship an empty <dt>/<dd> pair.
  "component:DescriptionList": ({ props, style, expression, requireImports }) => {
    requireImports("DescriptionList", "DescriptionListItem");
    const layout = `layout={${expression(props.layout)}}`;
    const second = String(props.secondTerm ?? "").trim();
    return `<DescriptionList ${style}><DescriptionListItem term={${expression(props.firstTerm)}} ${layout}>{${expression(props.firstDetail)}}</DescriptionListItem>${
      second ? `<DescriptionListItem term={${expression(props.secondTerm)}} ${layout}>{${expression(props.secondDetail)}}</DescriptionListItem>` : ""
    }</DescriptionList>`;
  },
});

export const EMITTED_REFS = Object.freeze(Object.keys(EMITTERS).sort());
