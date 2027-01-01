// The page chart-text-browser.mjs measures. Each scene's id says what is expected of every text in it:
//   d-  text the app did not colour: at least 4.5:1 on what is painted behind it
//   a-  text the app coloured: exactly #7a1fa2
//   s-  text in its series' colour or on top of it, and Recharts' own tooltip, which is white in dark mode too.
//       Too faint for some colours. Known, reported and not fixed
import { createRoot } from "react-dom/client";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@chart";
import {
  Bar, BarChart, Brush, LabelList, Legend, Line, LineChart, Pie, PieChart, PolarAngleAxis, PolarRadiusAxis, Radar,
  RadarChart, RadialBar, RadialBarChart, ReferenceLine, Text, XAxis, YAxis,
} from "recharts";

const APP = "#7a1fa2";
const rows = ["North", "South", "East", "West", "Hub"].map((name, i) => ({ name, a: 9 - i, b: 4 + i, fill: `hsl(var(--chart-${i + 1}))` }));
const plain = rows.map(({ fill, ...row }) => row);
const config = { a: { label: "Visits", color: "hsl(var(--chart-1))" }, b: { label: "Sales", color: "hsl(var(--chart-3))" }, ...Object.fromEntries(rows.map((r) => [r.name, { label: r.name, color: r.fill }])) };
const size = { width: 420, height: 260 };
const still = { isAnimationActive: false };

const Scene = ({ id, children }) => (
  <div id={id} data-scene className="bg-card text-card-foreground" style={size}>
    <ChartContainer config={config} label={id} className="h-full w-full">{children}</ChartContainer>
  </div>
);
const radar = (angle, radius, more) => (
  <RadarChart {...size} data={rows}>{angle}{radius}<Radar name="Visits" dataKey="a" fill="var(--color-a)" fillOpacity={0} stroke="var(--color-a)" {...still} />{more}</RadarChart>
);
const radial = (props, more, angles) => (
  <RadialBarChart {...size} data={rows} innerRadius={30} outerRadius={110} {...angles}>{more}<RadialBar dataKey="a" {...still} {...props} /></RadialBarChart>
);
const bars = (more, props) => (
  <BarChart {...size} data={rows.map(({ fill, ...row }) => row)}>{more}<Bar dataKey="a" name="Visits" fill="var(--color-a)" {...still} {...props} /><Bar dataKey="b" name="Sales" fill="var(--color-b)" {...still} /></BarChart>
);
const pie = (props, data = rows, more) => <PieChart {...size}><Pie data={data} dataKey="a" nameKey="name" outerRadius={70} {...still} {...props} />{more}</PieChart>;
const line = (more) => <LineChart {...size} data={rows}><XAxis dataKey="name" /><Line dataKey="a" stroke="var(--color-a)" {...still} />{more}</LineChart>;

createRoot(document.getElementById("root")).render(
  <>
    <Scene id="d-axis">{bars([<XAxis key="x" dataKey="name" />, <YAxis key="y" />])}</Scene>
    <Scene id="d-axis-title">{bars([<XAxis key="x" dataKey="name" height={50} label={{ value: "Region", position: "insideBottom" }} />, <YAxis key="y" label="Visits" />])}</Scene>
    <Scene id="d-radar-axes">{radar(<PolarAngleAxis dataKey="name" />, <PolarRadiusAxis />)}</Scene>
    <Scene id="d-radial-axes">{radial({}, [<PolarAngleAxis key="a" type="number" />, <PolarRadiusAxis key="r" type="category" dataKey="name" angle={270} />], { startAngle: 180, endAngle: 0 })}</Scene>
    <Scene id="s-radial-axis-on-bars">{radial({}, <PolarRadiusAxis type="category" dataKey="name" angle={90} />)}</Scene>
    <Scene id="s-radial-label">{radial({ label: true })}</Scene>
    <Scene id="s-radial-label-start">{radial({ label: { position: "insideStart" } })}</Scene>
    <Scene id="s-legend-recharts">{bars(<ChartLegend />)}</Scene>
    <Scene id="s-legend-radial">{radial({}, <Legend />)}</Scene>
    <Scene id="s-legend-pie">{pie({}, rows, <Legend />)}</Scene>
    <Scene id="d-legend-kinetix">{bars(<ChartLegend content={<ChartLegendContent />} />)}</Scene>
    <Scene id="s-pie-label">{pie({ label: true })}</Scene>
    <Scene id="d-pie-label-nofill">{pie({ label: true }, plain)}</Scene>
    <Scene id="s-pie-labellist">{pie({ children: <LabelList dataKey="name" position="outside" /> })}</Scene>
    <Scene id="d-bar-label">{bars(null, { label: { position: "top" } })}</Scene>
    <Scene id="d-reference-label">{line(<ReferenceLine y={7} label={{ value: "Target", position: "insideTopLeft" }} />)}</Scene>
    <Scene id="d-brush-text">{line(<Brush dataKey="name" height={24} alwaysShowText startIndex={1} endIndex={3} />)}</Scene>
    <Scene id="d-tooltip-kinetix">{line(<ChartTooltip defaultIndex={2} {...still} content={<ChartTooltipContent />} />)}</Scene>
    <Scene id="s-tooltip-recharts">{bars(<ChartTooltip defaultIndex={2} {...still} />)}</Scene>
    <Scene id="s-bar-label-inside">{bars(null, { label: true })}</Scene>
    <Scene id="d-pie-label-ink">{pie({ label: { fill: "hsl(var(--foreground))" } })}</Scene>
    <Scene id="d-legend-ink">{bars(<ChartLegend labelStyle={{ color: "hsl(var(--foreground))" }} />)}</Scene>

    <Scene id="a-polar-tick">{radar(<PolarAngleAxis dataKey="name" tick={{ fill: APP }} />, <PolarRadiusAxis tick={{ fill: APP }} />)}</Scene>
    <Scene id="a-polar-stroke">{radar(<PolarAngleAxis dataKey="name" stroke={APP} />, <PolarRadiusAxis stroke={APP} />)}</Scene>
    <Scene id="a-polar-style">{radar(<PolarAngleAxis dataKey="name" tick={{ style: { fill: APP } }} />, <PolarRadiusAxis tick={{ style: { fill: APP } }} />)}</Scene>
    <Scene id="a-polar-custom">{radar(<PolarAngleAxis dataKey="name" tick={({ x, y, payload }) => <text x={x} y={y} fill={APP}>{payload.value}</text>} />, null)}</Scene>
    <Scene id="a-radial-label">{radial({ label: { fill: APP } })}</Scene>
    <Scene id="a-pie-label">{pie({ label: { fill: APP } })}</Scene>
    <Scene id="a-pie-custom">{pie({ label: ({ x, y, name }) => <text x={x} y={y} fill={APP}>{name}</text> })}</Scene>
    <Scene id="a-bar-label">{bars(null, { label: { position: "top", fill: APP } })}</Scene>
    <Scene id="a-bar-label-custom">{bars(null, { label: ({ x, y, value }) => <Text x={x} y={y} fill={APP}>{value}</Text> })}</Scene>
    <Scene id="a-legend-formatter">{bars(<ChartLegend formatter={(value) => <span style={{ color: APP }}>{value}</span>} />)}</Scene>
    <Scene id="a-legend-label-style">{bars(<ChartLegend labelStyle={{ color: APP }} />)}</Scene>
    <Scene id="a-tooltip">{bars(<ChartTooltip defaultIndex={2} {...still} contentStyle={{ color: APP }} itemStyle={{ color: APP }} />)}</Scene>
    <Scene id="a-tooltip-inherit"><div style={{ color: APP }}>{bars(<ChartTooltip defaultIndex={2} {...still} contentStyle={{ backgroundColor: "rgb(240, 240, 240)" }} itemStyle={{ color: "inherit" }} />)}</div></Scene>
    <Scene id="a-brush-stroke"><LineChart {...size} data={rows}><Line dataKey="a" {...still} /><Brush dataKey="name" height={24} alwaysShowText stroke={APP} startIndex={1} endIndex={3} /></LineChart></Scene>
  </>,
);
