import type { WorkType } from "./types";

/**
 * The catalogue of platforms an account can be on: freelance marketplaces, AI-training and
 * data platforms, and remote employers. Researched in December 2026; platforms that had closed
 * or merged by then are left out (Stellar AI closed, Toloka became Mindrift, Remotasks moved to
 * Outlier, Lionbridge AI to TELUS Digital).
 *
 * `type` is how the platform usually pays someone in the US: "1099" as an independent
 * contractor, "W2" as an employee, "either" when it depends on the role. It is a starting
 * point: the contract for the account decides, and the manager can change it per account.
 * Each platform's own terms say who may work on an account; almost all require the verified
 * account holder to do the work.
 */
export interface Platform {
  id: string;
  name: string;
  category: PlatformCategory;
  type: WorkType;
  note: string;
}

export const PLATFORM_CATEGORIES = {
  "ai": "AI training",
  "lang": "Language and data collection",
  "team": "Annotation companies",
  "study": "Studies and testing",
  "free": "Freelance marketplaces",
  "tutor": "Tutoring",
  "text": "Transcription",
  "w2": "Remote employers and staffing (W-2)",
  "cs": "Contract customer service",
  "board": "Job boards"
} as const;
export type PlatformCategory = keyof typeof PLATFORM_CATEGORIES;

/** Withholding kept back on an account's revenue unless the manager sets another rate. */
export const WITHHOLDING_PCT = 15;

export const PLATFORMS: Platform[] = [
  { id: "outlier", name: "Outlier", category: "ai", type: "1099", note: "AI training by Scale AI: generalist and expert tasks, paid weekly. Took over Remotasks work. Country list narrowed in 2026." },
  { id: "dataannotation", name: "DataAnnotation", category: "ai", type: "1099", note: "AI response evaluation and coding tasks; PayPal payouts. Accepts a short list of countries. Work can dry up." },
  { id: "mercor", name: "Mercor", category: "ai", type: "1099", note: "Expert projects in law, finance, medicine, engineering; weekly pay. Longer contracts than microtasks." },
  { id: "handshake-ai", name: "Handshake AI", category: "ai", type: "1099", note: "Expert AI training for US students, graduates and PhDs with US work authorization; weekly pay." },
  { id: "micro1", name: "micro1", category: "ai", type: "1099", note: "Experts and engineers; paid twice a month through Deel. Proctored interview first." },
  { id: "alignerr", name: "Alignerr", category: "ai", type: "1099", note: "Labelbox's contributor platform; many expert roles, weekly pay for accepted tasks." },
  { id: "mindrift", name: "Mindrift", category: "ai", type: "1099", note: "Formerly Toloka (accounts moved July 2026). Fixed-price project tasks, paid twice a month." },
  { id: "turing", name: "Turing", category: "ai", type: "1099", note: "Developers and data scientists on longer AI contracts. Waits in the talent pool are common." },
  { id: "snorkel", name: "Snorkel AI Expert Community", category: "ai", type: "either", note: "Per-task expert work for master's, PhD and JD holders; paid weekly through HireArt." },
  { id: "begun", name: "Begun (formerly Ethos)", category: "ai", type: "1099", note: "Expert roles in law, finance and medicine; monthly bank transfer." },
  { id: "afterquery", name: "AfterQuery", category: "ai", type: "1099", note: "Expert tasks across several fields; weekly pay, uneven project supply." },
  { id: "ixo", name: "IXO", category: "ai", type: "1099", note: "Expert network for doctors, lawyers and STEM specialists; weekly pay." },
  { id: "terac", name: "Terac", category: "ai", type: "1099", note: "Verified-expert tasks; pay shown per task." },
  { id: "sme-careers", name: "SME Careers", category: "ai", type: "1099", note: "Subject-matter and language specialists; rate depends on country; weekly through Deel." },
  { id: "anyone-ai", name: "Anyone AI", category: "ai", type: "1099", note: "Expert roles in science, engineering, software and finance; rate per listing." },
  { id: "deccan", name: "Deccan AI Experts", category: "ai", type: "1099", note: "Formerly Soul AI. Invite-only; paid every two weeks in USD." },
  { id: "rise-data-labs", name: "Rise Data Labs", category: "ai", type: "1099", note: "RLHF and model evaluation projects." },
  { id: "surge-ai", name: "Surge AI", category: "ai", type: "1099", note: "Selective, higher-paid RLHF contracts." },
  { id: "shipd", name: "Shipd (Datacurve)", category: "ai", type: "1099", note: "Coding bounties paid per accepted solution." },
  { id: "invisible", name: "Invisible Technologies", category: "ai", type: "either", note: "Team-based AI operations projects; many openings." },
  { id: "scale-ai", name: "Scale AI", category: "ai", type: "either", note: "Enterprise annotation and evaluation; few direct openings (most contributor work is on Outlier)." },
  { id: "superannotate", name: "SuperAnnotate", category: "ai", type: "1099", note: "Image, video and text annotation projects." },
  { id: "abaka", name: "Abaka AI", category: "ai", type: "1099", note: "Reasoning and annotation work." },
  { id: "gloz", name: "Gloz", category: "ai", type: "1099", note: "Language annotation and LLM evaluation." },
  { id: "workada", name: "Workada", category: "ai", type: "1099", note: "Text and image evaluation on flexible contracts." },
  { id: "opentrain", name: "OpenTrain AI", category: "ai", type: "1099", note: "Marketplace for AI-training freelancers; clients set the pay." },
  { id: "uber-ai", name: "Uber AI Solutions", category: "ai", type: "1099", note: "Short on-demand labeling and evaluation tasks." },
  { id: "xai-tutor", name: "xAI (AI tutor roles)", category: "ai", type: "W2", note: "Direct AI tutor and specialist roles; selective." },
  { id: "telus-digital", name: "TELUS Digital (AI Community)", category: "lang", type: "either", note: "Search evaluation and multilingual data work; took over Lionbridge AI roles. Also hires remote employees." },
  { id: "appen", name: "Appen", category: "lang", type: "1099", note: "Long-running crowd work; strongest for non-English languages. Few openings." },
  { id: "welocalize", name: "Welocalize", category: "lang", type: "either", note: "Localization and search/ads rating work." },
  { id: "oneforma", name: "OneForma", category: "lang", type: "1099", note: "Centific's platform: data collection, transcription, evaluation in many languages. Lower pay." },
  { id: "transperfect", name: "TransPerfect (DataForce)", category: "lang", type: "1099", note: "AI data, transcription and language projects." },
  { id: "rws", name: "RWS (TrainAI)", category: "lang", type: "1099", note: "Localization and AI data work." },
  { id: "lxt", name: "LXT", category: "lang", type: "1099", note: "Speech and language data projects." },
  { id: "sigma-ai", name: "Sigma AI", category: "lang", type: "1099", note: "Annotation by native speakers in many languages." },
  { id: "datamundi", name: "DATAmundi", category: "lang", type: "1099", note: "Voice recording and rare-language data." },
  { id: "lifted", name: "Lifted (Upwork)", category: "lang", type: "1099", note: "Upwork's recruiter for native speakers and experts on AI projects." },
  { id: "babel-audio", name: "Babel Audio", category: "lang", type: "1099", note: "Paid voice recordings from native speakers." },
  { id: "shaip", name: "Shaip", category: "lang", type: "1099", note: "Voice recording and transcription." },
  { id: "imerit", name: "iMerit", category: "team", type: "either", note: "Enterprise annotation and evaluation; also runs an expert program (iMerit Scholars)." },
  { id: "sama", name: "Sama", category: "team", type: "W2", note: "Image, video and sensor annotation with teams in East Africa; few openings." },
  { id: "cloudfactory", name: "CloudFactory", category: "team", type: "1099", note: "Team-based human-in-the-loop data work." },
  { id: "innodata", name: "Innodata", category: "team", type: "either", note: "Enterprise data services and expert annotation." },
  { id: "centific", name: "Centific", category: "team", type: "either", note: "Enterprise data pipelines; contributor work runs on OneForma." },
  { id: "prolific", name: "Prolific", category: "study", type: "1099", note: "Short research studies; steady but limited supply." },
  { id: "cleverx", name: "CleverX", category: "study", type: "1099", note: "Paid research studies and expert interviews." },
  { id: "respondent", name: "Respondent", category: "study", type: "1099", note: "Paid research interviews for professionals." },
  { id: "user-interviews", name: "User Interviews", category: "study", type: "1099", note: "Paid research studies and interviews." },
  { id: "usertesting", name: "UserTesting", category: "study", type: "1099", note: "Recorded website and app tests." },
  { id: "dscout", name: "dscout", category: "study", type: "1099", note: "Diary studies and research missions." },
  { id: "clickworker", name: "Clickworker", category: "study", type: "1099", note: "Microtasks; low pay, easy entry." },
  { id: "upwork", name: "Upwork", category: "free", type: "1099", note: "The largest general freelance marketplace; hourly and fixed-price contracts. Agencies are supported." },
  { id: "fiverr", name: "Fiverr", category: "free", type: "1099", note: "Packaged services (gigs); buyers come to the seller." },
  { id: "freelancer", name: "Freelancer.com", category: "free", type: "1099", note: "Bidding marketplace with contests." },
  { id: "toptal", name: "Toptal", category: "free", type: "1099", note: "Vetted network for developers, designers and finance experts." },
  { id: "peopleperhour", name: "PeoplePerHour", category: "free", type: "1099", note: "UK-based marketplace with hourly offers and proposals." },
  { id: "guru", name: "Guru", category: "free", type: "1099", note: "General freelance marketplace." },
  { id: "contra", name: "Contra", category: "free", type: "1099", note: "Commission-free freelance network." },
  { id: "braintrust", name: "Braintrust", category: "free", type: "1099", note: "Talent network for tech, design and AI work." },
  { id: "99designs", name: "99designs", category: "free", type: "1099", note: "Design contests and direct design projects." },
  { id: "codeable", name: "Codeable", category: "free", type: "1099", note: "Vetted WordPress developers." },
  { id: "arc", name: "Arc.dev", category: "free", type: "either", note: "Vetted remote developers; freelance and full-time roles." },
  { id: "gun-io", name: "Gun.io", category: "free", type: "1099", note: "Vetted freelance software engineers." },
  { id: "lemon-io", name: "Lemon.io", category: "free", type: "1099", note: "Vetted developers matched with startups." },
  { id: "twine", name: "Twine", category: "free", type: "1099", note: "Creative and technical freelance projects." },
  { id: "andela", name: "Andela", category: "free", type: "either", note: "Global technologist network, strong in Africa." },
  { id: "wyzant", name: "Wyzant", category: "tutor", type: "1099", note: "Tutoring marketplace; tutors set their rate." },
  { id: "preply", name: "Preply", category: "tutor", type: "1099", note: "Language and subject tutoring." },
  { id: "cambly", name: "Cambly", category: "tutor", type: "1099", note: "English conversation tutoring." },
  { id: "varsity-tutors", name: "Varsity Tutors", category: "tutor", type: "1099", note: "Online tutoring across subjects." },
  { id: "studypool", name: "Studypool", category: "tutor", type: "1099", note: "Homework-help questions answered for a bid." },
  { id: "tutor-com", name: "Tutor.com", category: "tutor", type: "1099", note: "Scheduled online tutoring." },
  { id: "rev", name: "Rev", category: "text", type: "1099", note: "Transcription and captions, paid per audio minute." },
  { id: "transcribeme", name: "TranscribeMe", category: "text", type: "1099", note: "Short transcription tasks." },
  { id: "gotranscript", name: "GoTranscript", category: "text", type: "1099", note: "Transcription and translation." },
  { id: "verbit", name: "Verbit", category: "text", type: "1099", note: "Transcription and caption editing." },
  { id: "concentrix", name: "Concentrix", category: "w2", type: "W2", note: "Remote customer service, tech support and sales employees. Openings limited by US state." },
  { id: "alorica", name: "Alorica", category: "w2", type: "W2", note: "Remote and on-site customer experience and sales roles." },
  { id: "ttec", name: "TTEC", category: "w2", type: "W2", note: "Remote customer service employees." },
  { id: "foundever", name: "Foundever", category: "w2", type: "W2", note: "Remote customer support employees (formerly Sitel / SYKES)." },
  { id: "transcom", name: "Transcom", category: "w2", type: "W2", note: "Remote customer service; high on FlexJobs' 2026 remote-hiring list." },
  { id: "broadpath", name: "BroadPath", category: "w2", type: "W2", note: "Remote healthcare customer service and claims roles." },
  { id: "afni", name: "Afni", category: "w2", type: "W2", note: "Remote customer service representatives." },
  { id: "kellyconnect", name: "KellyConnect", category: "w2", type: "W2", note: "Kelly's remote contact-center and support roles." },
  { id: "randstad", name: "Randstad", category: "w2", type: "W2", note: "Staffing agency; temporary and contract remote roles." },
  { id: "robert-half", name: "Robert Half", category: "w2", type: "W2", note: "Staffing for finance, admin and IT; many remote contracts." },
  { id: "insight-global", name: "Insight Global", category: "w2", type: "W2", note: "IT and professional staffing; contract roles." },
  { id: "teksystems", name: "TEKsystems", category: "w2", type: "W2", note: "IT staffing and services." },
  { id: "adecco", name: "Adecco", category: "w2", type: "W2", note: "General staffing, including remote support roles." },
  { id: "unitedhealth", name: "UnitedHealth Group", category: "w2", type: "W2", note: "Large remote employer: claims, customer service, clinical roles." },
  { id: "elevance", name: "Elevance Health", category: "w2", type: "W2", note: "Remote healthcare support and clinical roles." },
  { id: "working-solutions", name: "Working Solutions", category: "cs", type: "1099", note: "Contract customer service and sales agents (US and Canada)." },
  { id: "liveops", name: "Liveops", category: "cs", type: "1099", note: "Independent contact-center agents; flexible hours." },
  { id: "omni", name: "Omni Interactions", category: "cs", type: "1099", note: "Contract customer support agents." },
  { id: "arise", name: "Arise", category: "cs", type: "1099", note: "Contract customer service through client programs." },
  { id: "belay", name: "BELAY", category: "cs", type: "1099", note: "Virtual assistants and bookkeepers on contract." },
  { id: "flexjobs", name: "FlexJobs", category: "board", type: "either", note: "Paid, vetted board for remote and flexible jobs." },
  { id: "weworkremotely", name: "We Work Remotely", category: "board", type: "either", note: "Remote job board." },
  { id: "remote-ok", name: "Remote OK", category: "board", type: "either", note: "Remote job board, mostly tech." },
  { id: "wellfound", name: "Wellfound", category: "board", type: "either", note: "Startup jobs, many remote." },
  { id: "linkedin", name: "LinkedIn", category: "board", type: "either", note: "Job search and client outreach." },
  { id: "indeed", name: "Indeed", category: "board", type: "either", note: "General job search with a remote filter." },
  { id: "handshake", name: "Handshake (jobs)", category: "board", type: "either", note: "Job network for students and recent graduates." },
];

const BY_ID = new Map(PLATFORMS.map((p) => [p.id, p]));
export const platformById = (id: string | undefined | null): Platform | undefined => (id ? BY_ID.get(id) : undefined);

export const WORK_TYPE_LABEL: Record<WorkType, string> = { "1099": "1099 contractor", W2: "W-2 employee", either: "1099 or W-2", "": "Not set" };
