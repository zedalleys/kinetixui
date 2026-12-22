/**
 * Synthetic data for the healthcare demonstration fixture.
 *
 * Every name, time, reading and reference here is invented. No real person, clinic, device or record
 * is represented, and nothing is fetched: the brief requires synthetic data only, and a demonstration
 * that reached for real clinical data would be the wrong kind of realistic.
 *
 * It is also NOT evidence of healthcare coverage. `healthcare` is a registered domain in
 * `discovery-index.json` that reaches ZERO capabilities, because no shipping row cites it. Everything
 * below is composed from domain-neutral catalogue identities, and the page says so on its face.
 */

export const CLINIC = {
  name: "Mill Road Clinic",
  clinician: "Dr A. Rivera",
  speciality: "Cardiology follow-up",
  timeZoneLabel: "Europe/London",
};

export const SLOT_GROUPS = [
  {
    label: "Morning",
    slots: [
      { value: "2026-12-08T09:00", label: "09:00" },
      { value: "2026-12-08T09:30", label: "09:30", note: "last one" },
      { value: "2026-12-08T10:00", label: "10:00", unavailable: true },
      { value: "2026-12-08T10:30", label: "10:30" },
    ],
  },
  {
    label: "Afternoon",
    slots: [
      { value: "2026-12-08T14:00", label: "14:00" },
      { value: "2026-12-08T14:30", label: "14:30", unavailable: true },
      { value: "2026-12-08T15:00", label: "15:00", note: "video" },
    ],
  },
] as const;

/**
 * The monitoring readings use the IoT vocabulary the project instructions set out — connectivity,
 * freshness, confirmed state — rather than smart-home language, because the same distinctions decide
 * whether a clinical reading may be acted on.
 */
export type Reading = {
  id: string;
  label: string;
  value: string;
  /** When the device last reported. A stale reading is not a reading. */
  observedMinutesAgo: number;
  connectivity: "online" | "offline" | "unknown";
  /** The clinically meaningful band, so the demonstration shows state rather than just a number. */
  band: "expected" | "watch" | "act";
};

export const READINGS: Reading[] = [
  { id: "hr", label: "Resting heart rate", value: "62 bpm", observedMinutesAgo: 4, connectivity: "online", band: "expected" },
  { id: "bp", label: "Blood pressure", value: "128/82", observedMinutesAgo: 51, connectivity: "online", band: "watch" },
  { id: "spo2", label: "Oxygen saturation", value: "97%", observedMinutesAgo: 6, connectivity: "online", band: "expected" },
  { id: "weight", label: "Weight", value: "78.4 kg", observedMinutesAgo: 2880, connectivity: "offline", band: "expected" },
];

/** A reading older than this is presented as stale rather than current. One rule, used everywhere. */
export const STALE_AFTER_MINUTES = 120;

export const isStale = (reading: Reading) => reading.observedMinutesAgo > STALE_AFTER_MINUTES;

export const HEART_RATE_SERIES = [
  { day: "Mon", resting: 64 },
  { day: "Tue", resting: 63 },
  { day: "Wed", resting: 66 },
  { day: "Thu", resting: 62 },
  { day: "Fri", resting: 61 },
  { day: "Sat", resting: 60 },
  { day: "Sun", resting: 62 },
];

export const VISITS = [
  { id: "v-204", date: "18 Nov 2026", kind: "Follow-up", clinician: "Dr A. Rivera", outcome: "Medication unchanged" },
  { id: "v-188", date: "02 Oct 2026", kind: "Review", clinician: "Dr A. Rivera", outcome: "Dose reduced" },
  { id: "v-151", date: "14 Aug 2026", kind: "First visit", clinician: "Dr M. Okonjo", outcome: "Monitoring started" },
];

export const TIMELINE = [
  { time: "18 Nov", title: "Follow-up completed", status: "complete" as const },
  { time: "25 Nov", title: "Home readings reviewed", status: "complete" as const },
  { time: "08 Dec", title: "Next appointment", status: "current" as const },
  { time: "Jan", title: "Annual review", status: "pending" as const },
];
