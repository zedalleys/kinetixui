import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Metric } from "./components/metric";

const trend = () => screen.getByText("0.3%");

describe("Metric tone", () => {
  it("colours a drop as good news when lower is better, and keeps the down arrow", () => {
    render(<Metric label="Churn" value="1.2%" trend="down" tone="positive" change="0.3%" />);
    expect(trend()).toHaveClass("text-success");
    expect(trend()).not.toHaveClass("text-destructive");
    expect(trend().querySelector(".lucide-arrow-down")).toBeInTheDocument();
  });

  it.each([
    ["up", "text-success"],
    ["down", "text-destructive"],
    ["neutral", "text-muted-foreground"],
  ] as const)("without a tone, %s keeps the colour it always had", (direction, colour) => {
    render(<Metric label="Sessions" value="31,904" trend={direction} change="0.3%" />);
    expect(trend()).toHaveClass(colour);
  });
});
