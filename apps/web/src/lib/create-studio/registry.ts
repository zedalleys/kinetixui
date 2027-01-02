import dimensions from "../../../../../tokens/primitives/dimension.json";
import motion from "../../../../../tokens/contracts/motion.json";
import layouts from "../../../../../docs/create/layout-registry.json";
import manifest from "../../../../../components.manifest.json";
export type Prop = string | number | boolean | null | (string | number | boolean)[];
export type Props = Record<string, Prop>;
export type Control = { label: string; type: "text" | "number" | "boolean" | "select"; values?: readonly string[]; min?: number; max?: number };
export type Adapter = { label: string; container: boolean; defaults: Props; controls: Record<string, Control> };
const text = (label: string): Control => ({ label, type: "text" });
const choice = (label: string, values: readonly string[]): Control => ({ label, type: "select", values });
export const SPACING = Object.fromEntries(Object.entries(dimensions.spacing).map(([key, value]) => [`spacing.${key}`, Number(value.$value)]));
const spacing = Object.keys(SPACING);
export const ADAPTERS: Record<string, Adapter> = {
  "component:Button": { label: "Button", container: false, defaults: { text: "Continue", variant: "Primary", size: "md", disabled: false }, controls: { text: text("Text"), variant: choice("Variant", ["Primary", "Secondary", "Outline", "Destructive", "Ghost", "Link"]), size: choice("Size", ["sm", "md", "lg"]), disabled: { label: "Disabled", type: "boolean" } } },
  "component:Input": { label: "Input", container: false, defaults: { label: "Email address", placeholder: "you@example.com", disabled: false }, controls: { label: text("Label"), placeholder: text("Placeholder"), disabled: { label: "Disabled", type: "boolean" } } },
  "component:Card": { label: "Card", container: true, defaults: { title: "Your next idea", description: "Build something that feels like you." }, controls: { title: text("Title"), description: text("Description") } },
  "component:Badge": { label: "Badge", container: false, defaults: { text: "New", variant: "default" }, controls: { text: text("Text"), variant: choice("Variant", ["default", "secondary", "destructive", "outline", "subtle"]) } },
  "component:Tabs": { label: "Tabs", container: false, defaults: { firstLabel: "Overview", secondLabel: "Details", firstContent: "Start with the big picture.", secondContent: "Make room for the details." }, controls: { firstLabel: text("First tab"), secondLabel: text("Second tab"), firstContent: text("First panel"), secondContent: text("Second panel") } },
  /*
   * M5.53 Track B — six further components, each one already in components.manifest.json and
   * already shipped from @kinetixui/ui. Nothing here invents an API: every property maps to a real
   * prop of the real component, every enumerated value is read off that component's own `cva`
   * variants or its TypeScript union, and the shapes follow the Tabs precedent (fixed slots rather
   * than a new array control type) so no control type the editor cannot render is introduced.
   *
   * Chosen for the industries M5.53 names: Alert and Avatar and DescriptionList for healthcare
   * records and agriculture/IoT warnings, Metric and Switch for enterprise administration,
   * DescriptionList and Metric for e-commerce order and revenue views, Progress and Metric for
   * education dashboards.
   */
  "component:Alert": { label: "Alert", container: false, defaults: { title: "Check this", description: "", variant: "default" }, controls: { title: text("Title"), description: text("Description"), variant: choice("Variant", ["default", "destructive", "success", "warning", "info"]) } },
  "component:Metric": { label: "Metric", container: false, defaults: { label: "Revenue", value: "$45,231", trend: "none", change: "" }, controls: { label: text("Label"), value: text("Value"), trend: choice("Trend", ["none", "up", "down", "neutral"]), change: text("Change") } },
  "component:Progress": { label: "Progress", container: false, defaults: { label: "Completion", value: 50, max: 100 }, controls: { label: text("Accessible name"), value: { label: "Value", type: "number", min: 0, max: 1000 }, max: { label: "Maximum", type: "number", min: 1, max: 1000 } } },
  "component:Switch": { label: "Switch", container: false, defaults: { label: "Enabled", checked: false, disabled: false }, controls: { label: text("Accessible name"), checked: { label: "On", type: "boolean" }, disabled: { label: "Disabled", type: "boolean" } } },
  "component:Avatar": { label: "Avatar", container: false, defaults: { fallback: "KX", alt: "", src: "" }, controls: { fallback: text("Fallback initials"), alt: text("Image description"), src: text("Image URL") } },
  "component:DescriptionList": { label: "Description list", container: false, defaults: { firstTerm: "Status", firstDetail: "Active", secondTerm: "Plan", secondDetail: "Pro", layout: "row" }, controls: { firstTerm: text("First term"), firstDetail: text("First detail"), secondTerm: text("Second term"), secondDetail: text("Second detail"), layout: choice("Layout", ["row", "stacked"]) } },
  /*
   * M5.54 A6 — four further components, chosen from EVIDENCE rather than from preference.
   *
   * A5's business-purpose discovery stage ran for all five fixtures and steered none of them,
   * because the overlap between what the discovery workflows CITE and what the exporter can emit was
   * empty: 14 components cited across 4 workflows, 0 exportable (measured in
   * create-export/discovery-overlap.test.ts). These four are all in that cited list, so adding them
   * is what gives discovery its first purchase on generation — which is what A6 means by selecting on
   * business-purpose reuse rather than to reach a number.
   *
   * As before, no API is invented: every property is a real prop and every enumerated value is read
   * off the component's own union. PriceBreakdown uses fixed slots, like Tabs and DescriptionList,
   * rather than an array control type the editor cannot render.
   */
  "component:AmountDisplay": { label: "Amount", container: false, defaults: { value: "1,240.00", currency: "SAR", currencyPosition: "before", sign: "none", tone: "neutral", size: "standard", accessibleLabel: "" }, controls: { value: text("Value"), currency: text("Currency"), currencyPosition: choice("Currency position", ["before", "after"]), sign: choice("Sign", ["none", "positive", "negative"]), tone: choice("Tone", ["neutral", "positive", "negative"]), size: choice("Size", ["compact", "standard"]), accessibleLabel: text("Accessible label") } },
  "component:ResultState": { label: "Result", container: false, defaults: { status: "success", title: "Payment received", description: "", statusLabel: "", align: "center" }, controls: { status: choice("Status", ["success", "error", "warning", "pending", "info", "partial"]), title: text("Title"), description: text("Description"), statusLabel: text("Status label"), align: choice("Alignment", ["center", "start"]) } },
  "component:PriceBreakdown": { label: "Price breakdown", container: false, defaults: { firstLabel: "Subtotal", firstValue: "1,180.00", secondLabel: "Tax", secondValue: "60.00", totalLabel: "Total", totalValue: "1,240.00", secondKind: "default" }, controls: { firstLabel: text("First label"), firstValue: text("First value"), secondLabel: text("Second label"), secondValue: text("Second value"), secondKind: choice("Second line kind", ["default", "deduction"]), totalLabel: text("Total label"), totalValue: text("Total value") } },
  "component:ReferenceCode": { label: "Reference code", container: false, defaults: { label: "Booking reference", value: "KX-4821-ZQ", size: "md", copyable: false }, controls: { label: text("Label"), value: text("Value"), size: choice("Size", ["md", "lg"]), copyable: { label: "Copyable", type: "boolean" } } },
  "layout:stack": { label: "Stack", container: true, defaults: { axis: "column", gap: "spacing.4", padding: "spacing.4", align: "stretch" }, controls: { axis: choice("Direction", ["column", "row"]), gap: choice("Gap", spacing), padding: choice("Padding", spacing), align: choice("Align", ["stretch", "start", "center", "end"]) } },
  "layout:grid": { label: "Grid", container: true, defaults: { columns: 2, gap: "spacing.4", padding: "spacing.4" }, controls: { columns: { label: "Columns", type: "number", min: layouts.layouts["layout:grid"].columns.min, max: layouts.layouts["layout:grid"].columns.max }, gap: choice("Gap", spacing), padding: choice("Padding", spacing) } },
  "layout:section": { label: "Frame", container: true, defaults: { name: "Untitled screen", width: 640, widthMode: "fixed", gap: "spacing.4", padding: "spacing.6" }, controls: { name: text("Frame name"), width: { label: "Width", type: "number", min: layouts.layouts["layout:section"].width.min, max: layouts.layouts["layout:section"].width.max }, widthMode: choice("Width behavior", ["fixed", "fill"]), gap: choice("Gap", spacing), padding: choice("Padding", spacing) } },
};
export const MOTION_REFS = new Set(Object.keys(motion.roles).map(key => `motion:${key}`));
export const LAYOUT_REFS = layouts.layouts;
export function adapterFor(ref: string): Adapter {
  if (!Object.hasOwn(ADAPTERS, ref)) throw new Error(`Unsupported component or layout: ${ref}`);
  return ADAPTERS[ref];
}
export function validateProps(ref: string, props: Props): string[] {
  if (!Object.hasOwn(ADAPTERS, ref)) return [`Unsupported component or layout: ${ref}`];
  const adapter = ADAPTERS[ref];
  const errors: string[] = [];
  for (const [key, value] of Object.entries(props)) {
    if (!Object.hasOwn(adapter.controls, key)) { errors.push(`Unsupported property ${ref}.${key}`); continue; }
    const control = adapter.controls[key];
    if (control.type === "text" && (typeof value !== "string" || value.length > 1000)) errors.push(`Invalid text ${key}`);
    if (control.type === "boolean" && typeof value !== "boolean") errors.push(`Invalid boolean ${key}`);
    if (control.type === "select" && (typeof value !== "string" || !control.values?.includes(value))) errors.push(`Invalid option ${key}`);
    if (control.type === "number" && (typeof value !== "number" || !Number.isInteger(value) || value < control.min! || value > control.max!)) errors.push(`Invalid number ${key}`);
  }
  const effective = { ...adapter.defaults, ...props };
  if (ref === "component:Input" && !String(effective.label).trim()) errors.push("Input requires an accessible label");
  if (ref === "layout:section" && !String(effective.name).trim()) errors.push("Frame requires an accessible name");
  if (ref === "component:Tabs" && (!String(effective.firstLabel).trim() || !String(effective.secondLabel).trim())) errors.push("Tabs require accessible names");
  // The same rule as Input's, for the same reason: these three paint a control or a live region whose
  // only name is this property, so an empty one ships something a screen reader cannot announce.
  if (ref === "component:Alert" && !String(effective.title).trim()) errors.push("Alert requires a title");
  if (ref === "component:Progress" && !String(effective.label).trim()) errors.push("Progress requires an accessible name");
  if (ref === "component:Switch" && !String(effective.label).trim()) errors.push("Switch requires an accessible name");
  if (ref === "component:Avatar" && !String(effective.fallback).trim()) errors.push("Avatar requires fallback initials");
  if (ref === "component:Metric" && (!String(effective.label).trim() || !String(effective.value).trim())) errors.push("Metric requires a label and a value");
  if (ref === "component:DescriptionList" && (!String(effective.firstTerm).trim() || !String(effective.firstDetail).trim())) errors.push("A description list requires at least one term and detail");
  if (ref === "component:AmountDisplay" && !String(effective.value).trim()) errors.push("An amount requires a value");
  if (ref === "component:ResultState" && !String(effective.title).trim()) errors.push("A result requires a title stating the outcome in words");
  if (ref === "component:PriceBreakdown" && (!String(effective.firstLabel).trim() || !String(effective.firstValue).trim() || !String(effective.totalLabel).trim() || !String(effective.totalValue).trim())) errors.push("A price breakdown requires a first line and a total");
  if (ref === "component:ReferenceCode" && (!String(effective.label).trim() || !String(effective.value).trim())) errors.push("A reference code requires a label and a value");
  return errors;
}
export function catalogueContains(ref: string): boolean {
  if (ref.startsWith("layout:")) return Object.hasOwn(LAYOUT_REFS, ref);
  const name = ref.slice("component:".length).replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  return Object.hasOwn(manifest.components, name);
}

