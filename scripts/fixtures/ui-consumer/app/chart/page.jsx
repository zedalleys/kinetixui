"use client";

import { ChartContainer } from "@kinetixui/ui";
import { Bar, BarChart, XAxis } from "recharts";

const data = [
  { month: "Jan", visits: 186 },
  { month: "Feb", visits: 305 },
  { month: "Mar", visits: 237 },
];

export default function Page() {
  return (
    <ChartContainer config={{ visits: { label: "Visits", color: "hsl(var(--chart-1))" } }} className="h-64 w-full">
      <BarChart data={data} accessibilityLayer>
        <XAxis dataKey="month" />
        <Bar dataKey="visits" fill="var(--color-visits)" isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
  );
}
