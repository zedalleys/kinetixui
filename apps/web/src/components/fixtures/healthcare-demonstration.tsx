"use client";

import * as React from "react";
import { Line, LineChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ChartContainer,
  type ChartConfig,
  DescriptionList,
  DescriptionListItem,
  Metric,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Timeline,
  TimeSlotPicker,
} from "@kinetixui/ui";
import {
  CLINIC,
  HEART_RATE_SERIES,
  READINGS,
  SLOT_GROUPS,
  STALE_AFTER_MINUTES,
  TIMELINE,
  VISITS,
  isStale,
} from "@/lib/fixtures/healthcare-data";

/**
 * Healthcare appointment and monitoring — a demonstration, not a product.
 *
 * What it is for: showing that the existing catalogue composes into a credible clinical surface, and
 * exercising the states that a real one lives or dies by — a slot that cannot be chosen, a reading
 * that is too old to act on, a device that is offline, a confirmed booking.
 *
 * What it is NOT: a completed business application, and not evidence of healthcare domain coverage.
 * `healthcare` reaches zero capabilities in the discovery index, so every identity used here is
 * domain-neutral and the page states that where a reader will see it.
 *
 * The staleness rule is applied in ONE place (`isStale`), because a freshness claim that is computed
 * in two places will eventually disagree with itself, and a monitoring surface that contradicts
 * itself about whether a reading is current is worse than one that shows no readings.
 */

const CHART_CONFIG = {
  resting: { label: "Resting heart rate", color: "hsl(var(--chart-1))" },
} satisfies ChartConfig;

const BAND_LABEL: Record<string, string> = {
  expected: "within expected range",
  watch: "worth watching",
  act: "needs action",
};

function freshness(minutes: number) {
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / (60 * 24))} days ago`;
}

export function HealthcareDemonstration() {
  const [slot, setSlot] = React.useState<string | null>(null);
  const [booked, setBooked] = React.useState<string | null>(null);
  const stale = READINGS.filter(isStale);

  return (
    <div className="space-y-10">
      <PageHeader
        title="Cardiology follow-up"
        description={`${CLINIC.name} · ${CLINIC.clinician}`}
        actions={
          <Badge variant="outline" className="font-mono">
            synthetic data
          </Badge>
        }
      />

      <section className="space-y-4" aria-labelledby="booking-heading">
        <h2 id="booking-heading" className="font-display text-title-md text-foreground">
          Book an appointment
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card>
            <CardContent className="pt-6">
              <TimeSlotPicker
                label="Appointment time"
                timeZoneLabel={CLINIC.timeZoneLabel}
                groups={SLOT_GROUPS.map((group) => ({ label: group.label, slots: [...group.slots] }))}
                value={slot ?? ""}
                onValueChange={(value) => setSlot(value)}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <h3 className="font-display text-title-sm font-semibold leading-none tracking-tight">Summary</h3>
            </CardHeader>
            <CardContent className="space-y-4">
              <DescriptionList>
                <DescriptionListItem term="Clinician">{CLINIC.clinician}</DescriptionListItem>
                <DescriptionListItem term="Reason">{CLINIC.speciality}</DescriptionListItem>
                <DescriptionListItem term="Time">
                  {slot ? slot.replace("T", " ") : "Not chosen yet"}
                </DescriptionListItem>
                <DescriptionListItem term="Time zone">{CLINIC.timeZoneLabel}</DescriptionListItem>
              </DescriptionList>
              <Button disabled={!slot} onClick={() => setBooked(slot)} data-kx-demo-confirm>
                {slot ? "Confirm appointment" : "Choose a time first"}
              </Button>
              {booked ? (
                <Alert>
                  <AlertTitle>Appointment confirmed</AlertTitle>
                  <AlertDescription>
                    {booked.replace("T", " ")} ({CLINIC.timeZoneLabel}). Nothing was booked: this demonstration holds
                    no record and sends no request.
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="monitoring-heading">
        <h2 id="monitoring-heading" className="font-display text-title-md text-foreground">
          Home monitoring
        </h2>
        {stale.length ? (
          <Alert variant="destructive">
            <AlertTitle>
              {stale.length} of {READINGS.length} readings are older than {STALE_AFTER_MINUTES / 60} hours
            </AlertTitle>
            <AlertDescription>
              {stale.map((reading) => reading.label).join(", ")}. A stale reading is shown with its age rather than
              presented as current, because the age is what decides whether it can be acted on.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {READINGS.map((reading) => (
            <Metric
              key={reading.id}
              label={reading.label}
              value={reading.value}
              trend="neutral"
              change={
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={isStale(reading) ? "destructive" : "outline"}>
                    {freshness(reading.observedMinutesAgo)}
                  </Badge>
                  <Badge variant={reading.connectivity === "online" ? "default" : "outline"}>
                    {reading.connectivity}
                  </Badge>
                  <span className="text-body-sm text-muted-foreground">{BAND_LABEL[reading.band]}</span>
                </span>
              }
            />
          ))}
        </div>

        <Card>
          <CardHeader>
            <h3 className="font-display text-title-sm font-semibold leading-none tracking-tight">
              Resting heart rate, last 7 days
            </h3>
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={CHART_CONFIG}
              className="h-[260px] w-full"
              label="Resting heart rate over seven synthetic days, between 60 and 66 beats per minute."
            >
              <LineChart data={HEART_RATE_SERIES} margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis domain={[55, 70]} tickLine={false} axisLine={false} width={34} />
                <Line
                  dataKey="resting"
                  type="monotone"
                  stroke="var(--color-resting)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4" aria-labelledby="history-heading">
        <h2 id="history-heading" className="font-display text-title-md text-foreground">
          History
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <h3 className="font-display text-title-sm font-semibold leading-none tracking-tight">Past visits</h3>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Kind</TableHead>
                    <TableHead>Outcome</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {VISITS.map((visit) => (
                    <TableRow key={visit.id}>
                      <TableCell className="whitespace-nowrap">{visit.date}</TableCell>
                      <TableCell>{visit.kind}</TableCell>
                      <TableCell>{visit.outcome}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <h3 className="font-display text-title-sm font-semibold leading-none tracking-tight">What happens next</h3>
            </CardHeader>
            <CardContent>
              <Timeline items={[...TIMELINE]} />
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
