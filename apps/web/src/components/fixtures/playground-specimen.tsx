"use client";

import * as React from "react";
import {
  Alert,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Metric,
  NumberInput,
  Progress,
  RadioGroup,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Toggle,
} from "@kinetixui/ui";
import { CircleAlert, Star } from "lucide-react";
import { RadioGroupItem } from "@kinetixui/ui";

/**
 * One specimen per catalogue slug: the component, composed the smallest way that still shows what the
 * controls do.
 *
 * Every prop here is set from the control state by name. Nothing is translated, mapped through a lookup
 * or renamed on the way in, because a rename is where a playground stops describing the library: the
 * code example the panel shows is generated from the same object, so if the prop reaching the component
 * were not the prop in the state, the example would be fiction. That is also why `variantProps` arrives
 * as a bag and is spread — the bag's keys are the keys the component's own `cva` declared.
 */

export type SpecimenState = {
  variants: Record<string, string>;
  flags: Record<string, boolean>;
  numbers: Record<string, number>;
  choices: Record<string, string>;
};

const EMPTY: SpecimenState = { variants: {}, flags: {}, numbers: {}, choices: {} };

/** Synthetic content. Short, neutral, and never a real person, product or price. */
const TRAIL = ["Home", "Components", "Overlays", "Dialog", "Anatomy", "Keyboard"];

function CheckedValue(value: string): boolean | "indeterminate" {
  if (value === "indeterminate") return "indeterminate";
  return value === "true";
}

export function PlaygroundSpecimen({
  slug,
  state = EMPTY,
}: {
  slug: string;
  state?: SpecimenState;
}) {
  const { variants, flags, numbers, choices } = state;
  const [progress, setProgress] = React.useState(numbers.value ?? 40);
  React.useEffect(() => setProgress(numbers.value ?? 40), [numbers.value]);

  switch (slug) {
    case "button":
      return (
        <Button {...variants} disabled={flags.disabled}>
          Save changes
        </Button>
      );

    case "toggle":
      return (
        <Toggle {...variants} pressed={flags.pressed} disabled={flags.disabled} leadingIcon={<Star />}>
          Favourite
        </Toggle>
      );

    case "input":
      return (
        <div className="w-full max-w-sm space-y-2">
          <Label htmlFor="pg-input">Project name</Label>
          <Input
            id="pg-input"
            {...variants}
            placeholder="Northwind rollout"
            disabled={flags.disabled}
            readOnly={flags.readOnly}
            defaultValue={flags.readOnly ? "Northwind rollout" : undefined}
          />
        </div>
      );

    case "textarea":
      return (
        <div className="w-full max-w-sm space-y-2">
          <Label htmlFor="pg-textarea">Release note</Label>
          <Textarea id="pg-textarea" {...variants} rows={4} placeholder="What changed, and for whom." disabled={flags.disabled} />
        </div>
      );

    case "number-input":
      return (
        <div className="w-full max-w-[14rem] space-y-2">
          <Label htmlFor="pg-number">Seats</Label>
          <NumberInput
            id="pg-number"
            defaultValue={Math.max(numbers.min ?? 0, Math.min(numbers.max ?? 100, 12))}
            min={numbers.min}
            max={numbers.max}
            step={numbers.step}
            disabled={flags.disabled}
          />
        </div>
      );

    case "checkbox":
      return (
        <div className="flex items-start gap-3">
          <Checkbox id="pg-checkbox" checked={CheckedValue(choices.checked ?? "false")} disabled={flags.disabled} />
          <div className="space-y-1">
            <Label htmlFor="pg-checkbox">Include archived projects</Label>
            <p className="text-body-sm text-muted-foreground">
              The mixed state is for a parent row whose children disagree.
            </p>
          </div>
        </div>
      );

    case "switch":
      return (
        <div className="flex items-center gap-3">
          <Switch id="pg-switch" checked={flags.checked} disabled={flags.disabled} />
          <Label htmlFor="pg-switch">Email me when a build fails</Label>
        </div>
      );

    case "radio-group":
      return (
        <RadioGroup defaultValue="weekly" disabled={flags.disabled} aria-label="Digest frequency">
          {["daily", "weekly", "never"].map((value) => (
            <div key={value} className="flex items-center gap-3">
              <RadioGroupItem value={value} id={`pg-radio-${value}`} />
              <Label htmlFor={`pg-radio-${value}`} className="capitalize">
                {value}
              </Label>
            </div>
          ))}
        </RadioGroup>
      );

    case "tabs":
      return (
        <Tabs
          defaultValue="overview"
          orientation={(choices.orientation ?? "horizontal") as "horizontal" | "vertical"}
          className={choices.orientation === "vertical" ? "flex w-full gap-6" : "w-full"}
        >
          <TabsList motion={(choices.motion ?? "classic") as "classic" | "fluid" | "none"}>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="text-body-md">
            The indicator travels to the tab you select. Move with the arrow keys to see it follow.
          </TabsContent>
          <TabsContent value="activity" className="text-body-md">
            Nothing has happened in this fixture. That is an empty state, not a failure.
          </TabsContent>
          <TabsContent value="settings" className="text-body-md">
            Settings panel.
          </TabsContent>
        </Tabs>
      );

    case "breadcrumb": {
      const depth = Math.max(2, Math.min(TRAIL.length, numbers.depth ?? 3));
      const trail = TRAIL.slice(0, depth);
      return (
        <Breadcrumb>
          <BreadcrumbList>
            {trail.map((label, index) => {
              const last = index === trail.length - 1;
              return (
                <React.Fragment key={label}>
                  <BreadcrumbItem>
                    {last ? <BreadcrumbPage>{label}</BreadcrumbPage> : <BreadcrumbLink href="#">{label}</BreadcrumbLink>}
                  </BreadcrumbItem>
                  {last ? null : <BreadcrumbSeparator />}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      );
    }

    case "alert":
      return (
        <Alert {...variants} className="max-w-md">
          {flags.icon ? <CircleAlert aria-hidden="true" className="size-4" /> : null}
          <div className="font-medium">Deployment finished</div>
          <div className="text-body-sm">Three of twelve checks are still reporting.</div>
        </Alert>
      );

    case "badge":
      return <Badge {...variants}>Beta</Badge>;

    case "progress":
      return (
        <div className="w-full max-w-sm space-y-3">
          <Progress value={progress} aria-label="Upload" />
          <p className="text-body-sm text-muted-foreground">{progress}% uploaded</p>
        </div>
      );

    case "dialog":
      return (
        <Dialog>
          <DialogTrigger asChild>
            <Button>Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Archive this project?</DialogTitle>
              <DialogDescription>
                Archiving hides the project from the list. Nothing is deleted and you can restore it later.
              </DialogDescription>
            </DialogHeader>
            {flags.showFooter ? (
              <DialogFooter>
                <Button variant="Outline">Cancel</Button>
                <Button>Archive</Button>
              </DialogFooter>
            ) : null}
          </DialogContent>
        </Dialog>
      );

    case "sheet":
      return (
        <Sheet>
          <SheetTrigger asChild>
            <Button>Open sheet</Button>
          </SheetTrigger>
          <SheetContent {...variants}>
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>
                The `start` and `end` sides follow the reading direction. Switch the stage to RTL and open
                this again.
              </SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      );

    case "metric":
      return (
        <Metric
          className="w-full max-w-[16rem]"
          label="Weekly active projects"
          value="1,284"
          change="+4.1%"
          trend={(choices.trend ?? "up") as "up" | "down" | "neutral"}
        />
      );

    default:
      return <p className="text-body-md text-muted-foreground">No specimen is registered for “{slug}”.</p>;
  }
}
