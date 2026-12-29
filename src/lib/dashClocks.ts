import { KENYA_ZONE, clockFor, normalizeZone } from "./time";

/** The two clocks on the dashboard: always two, always different zones. 1.1.66. */
export type ClockPair = [string, string];

/** Offered first in the clock's list; every other zone follows below them. */
export const PLACES: { zone: string; tag: string; name: string; also: string }[] = [
  { zone: KENYA_ZONE, tag: "KE", name: "Kenya", also: "Nairobi" },
  { zone: "America/Chicago", tag: "TX", name: "Texas · US Central", also: "Houston, Dallas, Austin, Chicago" },
  { zone: "America/New_York", tag: "ET", name: "US Eastern", also: "New York, Atlanta, Miami" },
  { zone: "America/Denver", tag: "MT", name: "US Mountain", also: "El Paso, Denver" },
  { zone: "America/Phoenix", tag: "AZ", name: "Arizona", also: "Phoenix" },
  { zone: "America/Los_Angeles", tag: "PT", name: "US Pacific", also: "Los Angeles, Seattle" },
  { zone: "Europe/London", tag: "UK", name: "United Kingdom", also: "London" },
  { zone: "Europe/Berlin", tag: "EU", name: "Central Europe", also: "Berlin, Paris, Amsterdam" },
  { zone: "Asia/Dubai", tag: "AE", name: "Dubai", also: "United Arab Emirates" },
  { zone: "Asia/Kolkata", tag: "IN", name: "India", also: "Delhi, Mumbai" },
  { zone: "Asia/Manila", tag: "PH", name: "Philippines", also: "Manila" },
  { zone: "Australia/Sydney", tag: "AU", name: "Australia", also: "Sydney, Melbourne" },
  { zone: "UTC", tag: "UTC", name: "UTC", also: "world time" },
];

const city = (zone: string) => (zone.split("/").pop() ?? zone).replace(/_/g, " ");

export function placeOf(zone: string): { tag: string; name: string } {
  return PLACES.find((p) => p.zone === zone) ?? { tag: city(zone).replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "UTC", name: city(zone) };
}

/** What was saved, or null (Kenya and the Texas zone from Settings) when it is not two different real zones. */
export function normalizeClocks(raw: unknown): ClockPair | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [a, b] = raw.map((z) => (typeof z === "string" ? normalizeZone(z, "") : ""));
  return a && b && a !== b ? [a, b] : null;
}

export const dashClocks = (saved: ClockPair | null, texasZone: string): ClockPair => saved ?? [KENYA_ZONE, texasZone];

/** Show `zone` in place `at`. When the other place already shows it, the two change places. */
export function setClock(pair: ClockPair, at: 0 | 1, zone: string): ClockPair {
  if (pair[1 - at] === zone) return [pair[1], pair[0]];
  return at === 0 ? [zone, pair[1]] : [pair[0], zone];
}

/** A list entry: the place, its time now and the zone's short name, e.g. "US Eastern (New York…) · 10:43 PM EST". */
export function optionLabel(zone: string, now: number, hour12: boolean): string {
  const c = clockFor(zone, now, hour12);
  const p = PLACES.find((x) => x.zone === zone);
  return `${p ? `${p.name} (${p.also})` : zone.replace(/_/g, " ")} · ${c.time}${c.meridiem ? ` ${c.meridiem}` : ""} ${c.abbr}`;
}

/** "8 h", "5 h 30 min": how far apart two zones are, given the difference in hours. */
export function gap(hours: number): string {
  const min = Math.round(Math.abs(hours) * 60);
  return [Math.floor(min / 60) ? `${Math.floor(min / 60)} h` : "", min % 60 ? `${min % 60} min` : ""].filter(Boolean).join(" ");
}

export const ALL_ZONES: string[] = (() => {
  try {
    return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone");
  } catch {
    return [];
  }
})();
