/**
 * What public sources say about a platform, collected on 23 December 2026. Nothing here is a
 * guess: a platform a source did not cover has no entry, and the screen says "Not rated".
 *
 *  reviews  Trustpilot score and number of reviews. December readings with `recent` and
 *           `invitedPct` come from aitrainingpay.com/reviews (read 17-18 December 2026), the rest
 *           from aitraining.jobs/legit-ai-training-jobs. `recent` is the average of the newest 100
 *           reviews; `invitedPct` is the share the company itself asked for, which score higher.
 *           `parent` means the score is for the whole company, not the work platform.
 *  payment  aitraining.jobs' verdict: "pays" (payment terms confirmed) or "risk" (a real company
 *           with a named risk), and the main problem workers report, in our words. That site may
 *           earn referral fees from some platforms.
 *  open     Listings open on humanswanted.io on 23 December 2026: a sign of how much work there is.
 */
export interface Evidence {
  reviews?: { score: number; count: number; read: string; recent?: number; invitedPct?: number; parent?: boolean };
  payment?: { level: "pays" | "risk"; note: string };
  open?: number;
}

export const EVIDENCE: Record<string, Evidence> = {
  "afterquery": {"reviews": {"score": 3.1, "count": 168, "read": "2026-12", "recent": 3.3, "invitedPct": 16}, "payment": {"level": "pays", "note": "Only approved work is paid; some projects closed with work unpaid."}, "open": 296},
  "aligned-labs": {"reviews": {"score": 4.5, "count": 44, "read": "2026-12"}, "payment": {"level": "pays", "note": "Being approved doesn't mean getting a project."}},
  "alignerr": {"reviews": {"score": 4.5, "count": 3212, "read": "2026-12", "recent": 4.6, "invitedPct": 0}, "payment": {"level": "pays", "note": "Per-task work that isn't accepted is unpaid; some sudden deactivations."}, "open": 682},
  "alpheva": {"open": 130},
  "anyone-ai": {"reviews": {"score": 4.4, "count": 48, "read": "2026-12"}, "payment": {"level": "risk", "note": "No public payment terms or schedule."}, "open": 160},
  "appen": {"reviews": {"score": 1.3, "count": 373, "read": "2026-12", "recent": 1.1, "invitedPct": 0}, "payment": {"level": "pays", "note": "Missing hours and billing disputes reported."}, "open": 35},
  "applied-work": {"payment": {"level": "risk", "note": "Rates are confirmed only after applying; no reviews yet."}, "open": 30},
  "aptura": {"open": 37},
  "atlas-capture": {"reviews": {"score": 1.9, "count": 102, "read": "2026-12", "recent": 1.8, "invitedPct": 1}},
  "babel-audio": {"reviews": {"score": 4.0, "count": 202, "read": "2026-12", "recent": 4.0, "invitedPct": 1}, "payment": {"level": "pays", "note": "Time spent waiting for a call partner is unpaid."}, "open": 71},
  "begun": {"reviews": {"score": 4.5, "count": 692, "read": "2026-12", "recent": 4.7, "invitedPct": 88}, "open": 254},
  "braintrust": {"reviews": {"score": 1.8, "count": 21, "read": "2026-12"}, "payment": {"level": "pays", "note": "You are paid after the client pays."}, "open": 47},
  "claru": {"payment": {"level": "risk", "note": "Pay for recordings was cut; approved videos sent back."}, "open": 20},
  "cleverx": {"open": 24},
  "clickworker": {"reviews": {"score": 2.1, "count": 3216, "read": "2026-12", "recent": 1.5, "invitedPct": 0}},
  "cntxt": {"open": 20},
  "dataannotation": {"reviews": {"score": 3.7, "count": 2009, "read": "2026-12", "recent": 1.3, "invitedPct": 0}, "payment": {"level": "pays", "note": "Pays on request; some accounts locked with earnings inside."}, "open": 155},
  "datamundi": {"payment": {"level": "pays", "note": "Invoices are paid after 30 to 45 days."}, "open": 20},
  "deccan": {"reviews": {"score": 2.8, "count": 3, "read": "2026-12"}, "payment": {"level": "risk", "note": "Approved tasks paid late, or rejected afterwards."}},
  "dscout": {"reviews": {"score": 4.2, "count": 112, "read": "2026-12"}, "payment": {"level": "pays", "note": "Applying is unpaid, and small rewards can be refused."}},
  "fleet-ai": {"reviews": {"score": 2.6, "count": 4, "read": "2026-11"}, "payment": {"level": "risk", "note": "Contractors hired through a partner reported months unpaid."}},
  "globik": {"open": 46},
  "gotranscript": {"reviews": {"score": 3.1, "count": 850, "read": "2026-12", "recent": 3.7, "invitedPct": 34, "parent": true}},
  "grayder": {"open": 33},
  "handshake-ai": {"reviews": {"score": 1.7, "count": 34, "read": "2026-12", "recent": 1.3, "invitedPct": 0, "parent": true}, "payment": {"level": "risk", "note": "Pay held back after sudden removals reported."}, "open": 249},
  "hashlist": {"payment": {"level": "pays", "note": "Rejected work is unpaid and kept."}},
  "hive-micro": {"reviews": {"score": 2.3, "count": 96, "read": "2026-12", "recent": 2.3, "invitedPct": 0}},
  "humxn": {"open": 27},
  "imerit": {"reviews": {"score": 1.9, "count": 12, "read": "2026-12"}, "payment": {"level": "pays", "note": "Weekly hourly pay; some hours cut."}},
  "improv-arena": {"open": 135},
  "innodata": {"reviews": {"score": 2.5, "count": 5, "read": "2026-12"}, "payment": {"level": "pays", "note": "Months without a project and sudden layoffs reported."}, "open": 113},
  "invisible": {"reviews": {"score": 1.5, "count": 37, "read": "2026-11"}, "payment": {"level": "pays", "note": "Long unpaid tests; many who pass get no work."}},
  "ixo": {"payment": {"level": "risk", "note": "No payment complaints found; work comes and goes."}, "open": 257},
  "lifted": {"reviews": {"score": 4.2, "count": 17350, "read": "2026-12", "parent": true}, "payment": {"level": "pays", "note": "Paid weekly under an Upwork contract, with about a 10% fee."}, "open": 97},
  "lilt": {"open": 436},
  "lxt": {"open": 21},
  "mercor": {"reviews": {"score": 4.6, "count": 3026, "read": "2026-12", "recent": 4.3, "invitedPct": 88}, "payment": {"level": "pays", "note": "Weekly pay; projects can end at short notice."}, "open": 382},
  "meridial": {"open": 752},
  "micro1": {"reviews": {"score": 4.7, "count": 11503, "read": "2026-12", "recent": 4.7, "invitedPct": 95}, "payment": {"level": "pays", "note": "Pays through Deel twice a month. The interview itself is unpaid."}, "open": 368},
  "mindrift": {"reviews": {"score": 3.8, "count": 1446, "read": "2026-12", "recent": 4.3, "invitedPct": 95}, "payment": {"level": "pays", "note": "Only accepted tasks are paid; some accounts on hold."}, "open": 1197},
  "mturk": {"reviews": {"score": 3.0, "count": 79, "read": "2026-12", "recent": 1.9, "invitedPct": 0}},
  "neevo": {"reviews": {"score": 1.7, "count": 834, "read": "2026-12", "recent": 1.3, "invitedPct": 1}, "payment": {"level": "risk", "note": "Pays only when a whole job ends; waits of months."}},
  "oneforma": {"reviews": {"score": 2.1, "count": 633, "read": "2026-12", "recent": 2.6, "invitedPct": 50}, "payment": {"level": "pays", "note": "Many people report empty queues."}, "open": 456},
  "opentrain": {"reviews": {"score": 3.9, "count": 138, "read": "2026-12", "recent": 4.0, "invitedPct": 6}, "payment": {"level": "pays", "note": "Paid on approved milestones; some late payments."}, "open": 88},
  "outlier": {"reviews": {"score": 3.8, "count": 5856, "read": "2026-12", "recent": 1.3, "invitedPct": 5}, "payment": {"level": "pays", "note": "Some hours reported unpaid after an account was deactivated."}, "open": 24},
  "pareto": {"reviews": {"score": 3.5, "count": 31, "read": "2026-12"}, "payment": {"level": "risk", "note": "Older reports of withheld pay; no published rates."}},
  "pathwize": {"open": 79},
  "patronus": {"open": 72},
  "perle": {"reviews": {"score": 3.2, "count": 1, "read": "2026-12"}, "payment": {"level": "risk", "note": "Some work pays in points or a token, not cash."}, "open": 271},
  "pila8": {"reviews": {"score": 3.0, "count": 54, "read": "2026-12"}, "payment": {"level": "risk", "note": "Rejections, caps and failed payouts reported."}},
  "prime-intellect": {"payment": {"level": "pays", "note": "Bounties were closed when last checked."}},
  "productive-playhouse": {"open": 205},
  "prolific": {"reviews": {"score": 4.5, "count": 16490, "read": "2026-12", "recent": 4.4, "invitedPct": 89}, "payment": {"level": "pays", "note": "Reliable payouts; some accounts put on hold without a clear reason."}, "open": 558},
  "realtrainai": {"payment": {"level": "risk", "note": "Pay comes from whoever you are matched with."}},
  "remoexperts": {"reviews": {"score": 3.3, "count": 93, "read": "2026-12", "recent": 3.5, "invitedPct": 12}, "payment": {"level": "risk", "note": "A final month's pay withheld after leaving reported."}, "open": 33},
  "respondent": {"reviews": {"score": 3.7, "count": 1491, "read": "2026-11"}, "payment": {"level": "pays", "note": "The researcher releases the money; some sessions stayed unpaid for months."}},
  "rev": {"reviews": {"score": 3.9, "count": 6333, "read": "2026-12", "recent": 3.6, "invitedPct": 26, "parent": true}},
  "rise-data-labs": {"payment": {"level": "risk", "note": "Many roles open since 2025 with little paid work."}, "open": 122},
  "rustlabs": {"payment": {"level": "risk", "note": "Paid 10 business days after the client pays."}},
  "rws": {"reviews": {"score": 1.8, "count": 57, "read": "2026-12", "recent": 1.3, "invitedPct": 0, "parent": true}, "payment": {"level": "risk", "note": "Work orders weeks or months late."}, "open": 134},
  "scale-hfc": {"payment": {"level": "pays", "note": "Pay can be delayed or held during an investigation."}},
  "shipd": {"payment": {"level": "pays", "note": "Pays only for accepted solutions."}},
  "sigma-ai": {"reviews": {"score": 2.6, "count": 7, "read": "2026-11"}, "payment": {"level": "risk", "note": "Unpaid tests that go unanswered."}},
  "sme-careers": {"open": 211},
  "snorkel": {"payment": {"level": "pays", "note": "Not every project pays for attempts."}},
  "sovrano": {"reviews": {"score": 4.3, "count": 52, "read": "2026-12", "recent": 4.5, "invitedPct": 2}, "payment": {"level": "pays", "note": "Only accepted work is paid."}, "open": 55},
  "superannotate": {"reviews": {"score": 2.4, "count": 34, "read": "2026-11"}, "payment": {"level": "pays", "note": "Long waits for work, and some offers below the listed rate."}},
  "surge-ai": {"payment": {"level": "pays", "note": "Rejected work goes unpaid, and accounts have been blocked before a payout."}},
  "telus-digital": {"reviews": {"score": 1.2, "count": 313, "read": "2026-12", "recent": 1.1, "invitedPct": 1, "parent": true}, "payment": {"level": "pays", "note": "Unpaid tests, then little or no paid work for many."}, "open": 80},
  "terac": {"reviews": {"score": 4.0, "count": 100, "read": "2026-12", "recent": 4.2, "invitedPct": 76}, "payment": {"level": "pays", "note": "A payment can be taken back if one-off work is rejected later."}, "open": 63},
  "transcribeme": {"reviews": {"score": 1.6, "count": 103, "read": "2026-12", "recent": 3.5, "invitedPct": 62}},
  "transperfect": {"reviews": {"score": 3.6, "count": 144, "read": "2026-11"}, "payment": {"level": "pays", "note": "Payment waits for quality checks, which can take weeks."}, "open": 102},
  "truelancer-ai": {"open": 58},
  "trustscale": {"open": 25},
  "tsmg": {"open": 247},
  "turing": {"reviews": {"score": 3.3, "count": 235, "read": "2026-12", "recent": 3.2, "invitedPct": 47}, "payment": {"level": "pays", "note": "Some earnings reported stuck for two months or more."}, "open": 319},
  "twine": {"reviews": {"score": 3.4, "count": 444, "read": "2026-12", "recent": 3.3, "invitedPct": 62, "parent": true}},
  "uber-ai": {"payment": {"level": "pays", "note": "Pays weekly; the amount of work isn't guaranteed."}},
  "user-interviews": {"reviews": {"score": 3.2, "count": 1274, "read": "2026-12"}, "payment": {"level": "pays", "note": "The researcher decides whether a session counts."}},
  "verita": {"open": 20},
  "vetto": {"reviews": {"score": 2.9, "count": 2, "read": "2026-12"}, "payment": {"level": "risk", "note": "One report of a failed payout and a closed account."}},
  "visora": {"open": 33},
  "volga": {"payment": {"level": "pays", "note": "Onboarding can take over a month before paid work."}, "open": 268},
  "weekday": {"reviews": {"score": 3.0, "count": 2, "read": "2026-12"}, "payment": {"level": "risk", "note": "Most listings don't say who pays or how."}, "open": 161},
  "welo-data": {"reviews": {"score": 1.2, "count": 105, "read": "2026-12", "recent": 1.1, "invitedPct": 1, "parent": true}, "payment": {"level": "pays", "note": "Timed tests are unpaid; some unexplained deactivations."}, "open": 390},
  "wirestock": {"reviews": {"score": 3.3, "count": 392, "read": "2026-11"}, "payment": {"level": "pays", "note": "Some late payments and rejected sets reported."}},
  "workada": {"open": 30},
  "workbolt": {"open": 33},
  "xai-tutor": {"payment": {"level": "pays", "note": "No payment complaints found; posts are temporary."}},
  "ypai": {"open": 1700},
};
