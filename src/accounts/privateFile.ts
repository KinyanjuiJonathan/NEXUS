import type { Id } from "./types";

/**
 * The manager's private file on a person or a project: ratings, dated reviews, notes and links.
 * Only the manager sees it (`visibleTo` takes it out of what a tasker gets). Added in 1.1.59.
 */
export interface PrivateFile {
  /** Stars from 1 to 5 per criterion; a criterion without one is not rated. */
  ratings: Record<string, number>;
  reviews: Review[];
  notes: Note[];
  links: FileLink[];
}
export interface Review {
  id: Id;
  at: number;
  stars: number;
  text: string;
}
export interface Note {
  id: Id;
  at: number;
  text: string;
}
export interface FileLink {
  id: Id;
  label: string;
  url: string;
}

export type FileKind = "person" | "project";
export const EMPTY_FILE: PrivateFile = { ratings: {}, reviews: [], notes: [], links: [] };

export const CRITERIA: Record<FileKind, { id: string; label: string }[]> = {
  person: [
    { id: "quality", label: "Quality of work" },
    { id: "reliability", label: "Reliability and deadlines" },
    { id: "communication", label: "Communication" },
    { id: "knowledge", label: "Skill and knowledge" },
  ],
  project: [
    { id: "pay", label: "Pays well and on time" },
    { id: "tasks", label: "Enough tasks" },
    { id: "clarity", label: "Clear instructions" },
    { id: "again", label: "Would take it again" },
  ],
};

export const MAX_TEXT = 10_000;
const star = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;

/** The average of the criteria that are rated, or null when none is. */
export function overall(file: PrivateFile | undefined): number | null {
  const v = Object.values(file?.ratings ?? {}).filter(star);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Why a file cannot be saved as it is, or null. */
export function checkFile(kind: FileKind, f: PrivateFile): string | null {
  const known = new Set(CRITERIA[kind].map((c) => c.id));
  if (Object.entries(f.ratings).some(([k, v]) => !known.has(k) || !star(v))) return "A rating is from 1 to 5 stars.";
  if (f.reviews.some((r) => !star(r.stars))) return "Give the review 1 to 5 stars.";
  if (f.reviews.some((r) => !r.text.trim())) return "Write the review first.";
  if (f.notes.some((n) => !n.text.trim())) return "Write the note first.";
  if ([...f.reviews, ...f.notes].some((x) => x.text.length > MAX_TEXT)) return `Keep each entry under ${MAX_TEXT.toLocaleString("en")} characters.`;
  for (const l of f.links) {
    let ok = false;
    try {
      ok = ["https:", "http:"].includes(new URL(l.url).protocol);
    } catch {
      /* not a link */
    }
    if (!ok) return "Enter a web link that starts with https://";
  }
  return null;
}
