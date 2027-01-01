import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Bar, BarChart } from "recharts";
import { ChartContainer } from "./components/chart";

/**
 * Which text ChartContainer recolours: only the fixed defaults Recharts writes, as an attribute (3.10) or inline
 * (3.11). What that looks like is measured in a browser, on both versions, by scripts/chart-text-browser.mjs.
 */
function inkSelectors() {
  render(
    <ChartContainer config={{ v: { label: "V" } }} label="Values">
      <BarChart data={[{ v: 1 }]}>
        <Bar dataKey="v" />
      </BarChart>
    </ChartContainer>,
  );
  const classes = document.querySelector("[data-chart]")?.className ?? "";
  return classes
    .split(/\s+/)
    .filter((c) => c.endsWith("fill-muted-foreground"))
    .map((c) => c.slice("[&_".length, c.lastIndexOf("]:")).replaceAll("_", " "));
}
function element(className: string, { fill, style }: { fill?: string; style?: string } = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "text");
  el.setAttribute("class", className);
  if (fill) el.setAttribute("fill", fill);
  if (style) el.setAttribute("style", style);
  return el;
}

describe("ChartContainer · Recharts' own text colours", () => {
  it("replaces the label and polar axis defaults of both Recharts versions, and nothing an app chose", () => {
    const ink = inkSelectors();
    const themed = (el: Element) => ink.some((s) => el.matches(s));
    const label = "recharts-text recharts-label";
    const radius = "recharts-text recharts-polar-radius-axis-tick-value";
    expect(themed(element(label, { fill: "#808080" }))).toBe(true);
    expect(themed(element(label, { style: "fill: rgb(128, 128, 128);" }))).toBe(true);
    expect(themed(element(radius, { fill: "#ccc" }))).toBe(true);
    expect(themed(element(radius, { fill: "#ccc", style: "fill: rgb(204, 204, 204);" }))).toBe(true);

    expect(themed(element(label, { fill: "#7a1fa2" }))).toBe(false);
    expect(themed(element(label, { style: "fill: hsl(var(--chart-1));" }))).toBe(false);
    expect(themed(element(label, { fill: "#ccc" }))).toBe(false);
    expect(themed(element(radius, { fill: "#7a1fa2" }))).toBe(false);
  });
});
