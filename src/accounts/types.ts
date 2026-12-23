/**
 * The Accounts module: managing work accounts that belong to different people,
 * the taskers who work on them, the jobs they are given and the money that
 * follows from it.
 *
 * It is self-contained: these types, the rules in `rules.ts` and the sums in
 * `finance.ts` know nothing about the screens, so another interface (a
 * taskers' side, a web front end) can be built on the same foundation.
 * Money is kept in minor units (cents), so sums are exact.
 */

import type { PrivateFile } from "./privateFile";

export type Id = string;

/** Someone in the system: an account owner, a tasker, or both. */
export interface Person {
  id: Id;
  name: string;
  /** Owns one or more managed accounts. */
  owner: boolean;
  /** Can be assigned to accounts and given jobs. */
  tasker: boolean;
  contact: string;
  /** The client number the manager uses for this person (1.1.58). */
  clientNo?: string;
  /** Introduces account owners and earns a percentage on the accounts they brought (1.1.58). */
  referrer?: boolean;
  /** Sign-in secret for the taskers' side (salted hash, never the PIN itself). */
  pin: Secret | null;
  /** The manager's ratings, reviews and notes on this person; never shown to a tasker (1.1.59). */
  file?: PrivateFile;
  active: boolean;
  createdAt: number;
}

/** A salted PBKDF2 hash. */
export interface Secret {
  salt: string;
  hash: string;
}

/**
 * Where an account stands. The built-in statuses below, or any text the manager types.
 * Added in 1.1.58; an account without one counts as "working".
 */
export const ACCOUNT_STATUSES = {
  working: { label: "Working", tone: "var(--success)" },
  in_progress: { label: "Work in progress", tone: "var(--accent)" },
  waiting_work: { label: "Waiting for work", tone: "var(--warning)" },
  onboarding: { label: "Onboarding / assessment", tone: "var(--accent-2)" },
  not_activated: { label: "Not yet activated", tone: "var(--muted)" },
  under_review: { label: "Under review", tone: "var(--warning)" },
  suspended: { label: "Suspended", tone: "var(--danger)" },
  closed: { label: "Closed", tone: "var(--muted)" },
} as const;
export type KnownStatus = keyof typeof ACCOUNT_STATUSES;

/** How the platform pays the account's owner. */
export type WorkType = "1099" | "W2" | "either" | "";

/** A dated note in an account's history. */
export interface LogNote {
  at: number;
  text: string;
}

/** A managed account: it belongs to an owner and has its own profit split and tax rate. */
export interface Account {
  id: Id;
  name: string;
  ownerId: Id | null;
  /** Share of the profit that goes to the owner, in percent; the manager keeps the rest. */
  ownerSharePct: number;
  /** Tax taken off the revenue, in percent. */
  taxPct: number;
  /** ISO 4217 code, e.g. "USD", "KES". */
  currency: string;
  /** Taskers assigned to this account. */
  memberIds: Id[];
  notes: string;
  active: boolean;
  createdAt: number;
  // ---- added in 1.1.58; all optional, so older records stay valid
  /** The platform from the catalogue (see platforms.ts), when it is one of them. */
  platformId?: string;
  workType?: WorkType;
  /** A key of ACCOUNT_STATUSES, or the manager's own wording. */
  status?: string;
  /** There is work on the account now. */
  hasWork?: boolean;
  /** What the work is (the project on the platform). */
  workNote?: string;
  /** Who introduced the owner, and their percentage of the revenue left after tax. */
  referrerId?: Id | null;
  referrerPct?: number;
  /** Dates as YYYY-MM-DD: when the account was opened, activated, and got its first project. */
  openedOn?: string;
  activatedOn?: string;
  firstProjectOn?: string;
  /** When to check in on this account next (YYYY-MM-DD). */
  followUpOn?: string;
  /** Its history, as dated notes. */
  log?: LogNote[];
}

/** A project lives in exactly one account at a time. Another account may have a project of the same name: that is a separate project. */
export interface Project {
  id: Id;
  accountId: Id;
  name: string;
  status: "active" | "paused" | "done";
  notes: string;
  /** The manager's ratings, reviews and notes on this project; never shown to a tasker (1.1.59). */
  file?: PrivateFile;
  createdAt: number;
}

export type JobStatus = "assigned" | "in_progress" | "submitted" | "approved" | "paid";
export const JOB_FLOW: JobStatus[] = ["assigned", "in_progress", "submitted", "approved", "paid"];

/** A piece of work given to a tasker at a rate. */
export interface Job {
  id: Id;
  projectId: Id;
  assigneeId: Id | null;
  title: string;
  notes: string;
  /** How the tasker is paid: a fixed amount, or per hour worked. */
  rateType: "fixed" | "hourly";
  /** Cents: the fixed amount, or the amount per hour. */
  rate: number;
  /** Hours worked (hourly jobs). */
  hours: number;
  /** Cents the account earns for this job. */
  revenue: number;
  status: JobStatus;
  dueAt: number | null;
  createdAt: number;
  /** When it was approved: the moment it counts in the books. */
  approvedAt: number | null;
}

export type EntryKind = "income" | "expense" | "tasker_pay" | "owner_payout" | "tax" | "referrer_pay";

/** Money that actually moved: a payment to a tasker, a payout to an owner, tax paid, other income or costs. */
export interface Entry {
  id: Id;
  accountId: Id;
  kind: EntryKind;
  /** Cents, always positive; the kind says which way it went. */
  amount: number;
  /** The tasker paid or the owner paid out, where that applies. */
  personId: Id | null;
  jobId: Id | null;
  note: string;
  at: number;
}

/** What a stored document is, for finding it again. */
export const DOC_CATEGORIES = { cv: "CV", details: "Project details", docs: "Documentation", code: "Source code", image: "Image", other: "Other" } as const;
export type DocCategory = keyof typeof DOC_CATEGORIES;

/** A file kept for a person or project, or a link to a folder that stays where it is (1.1.60). Manager only. */
export interface Doc {
  id: Id;
  ownerKind: "person" | "project";
  ownerId: Id;
  category: DocCategory;
  name: string;
  /** Bytes; 0 for a folder. */
  size: number;
  /** Where the folder is, for a linked folder. */
  folder?: string;
  at: number;
}

/** What the manager adds to the platform catalogue: their own platform, their own scores, or both (1.1.60). */
export interface PlatformRecord {
  /** The catalogue's id, or "own-…" for the manager's own platform. */
  id: Id;
  own?: { name: string; category: string; type: WorkType; note: string };
  /** 1 to 5 stars; missing means not rated. */
  mine?: { payment?: number; tasks?: number; reputation?: number; note?: string };
}

export interface Books {
  people: Person[];
  accounts: Account[];
  projects: Project[];
  jobs: Job[];
  entries: Entry[];
  documents: Doc[];
  platforms: PlatformRecord[];
}

export const EMPTY_BOOKS: Books = { people: [], accounts: [], projects: [], jobs: [], entries: [], documents: [], platforms: [] };

/** Who is signed in to the Accounts area. */
export type Session = { role: "admin" } | { role: "tasker"; personId: Id };

export type RecordKind = "person" | "account" | "project" | "job" | "entry" | "document" | "platform" | "auth";
