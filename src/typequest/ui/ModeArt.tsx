import type { ModeId } from "../types";

/**
 * A small drawn scene for each game mode, used on the mode cards. Everything
 * is drawn here as vector shapes: no picture files are shipped or fetched.
 */

const W = 320;
const H = 140;

function Race() {
  const lines = [0, 1, 2, 3, 4, 5, 6];
  return (
    <>
      <defs>
        <linearGradient id="ma-race-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e1b4b" />
          <stop offset="1" stopColor="#be185d" />
        </linearGradient>
        <linearGradient id="ma-race-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f472b6" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-race-sky)" />
      <circle cx="160" cy="74" r="38" fill="url(#ma-race-sun)" />
      {[58, 66, 73, 79].map((y, i) => (
        <rect key={y} x="118" y={y} width="84" height={2 + i * 0.7} fill="#3b1a5e" opacity="0.85" />
      ))}
      <path d="M0 84 40 60 70 78 104 54 132 84Z" fill="#2a1052" />
      <path d="M190 84 226 58 252 76 284 50 320 84Z" fill="#2a1052" />
      <rect y="84" width={W} height="56" fill="#12082a" />
      {lines.map((i) => (
        <line key={`h${i}`} x1="0" x2={W} y1={84 + (i * i * 56) / 36} y2={84 + (i * i * 56) / 36} stroke="#f472b6" strokeWidth="1" opacity={0.25 + i * 0.09} />
      ))}
      {[-7, -5, -3, -1, 1, 3, 5, 7].map((k) => (
        <line key={`v${k}`} x1="160" y1="84" x2={160 + k * 62} y2={H} stroke="#f472b6" strokeWidth="1" opacity="0.45" />
      ))}
      <path d="M150 84 170 84 232 140 88 140Z" fill="#0b0618" opacity="0.92" />
      <path d="M159 96h2v8h-2zM158 112h4v12h-4z" fill="#fde68a" />
      <g transform="translate(160 122)">
        <path d="M-25 8-22-5-13-12 13-12 22-5 25 8Z" fill="#f472b6" />
        <path d="M-13-11-9-17 9-17 13-11Z" fill="#1e1b4b" />
        <rect x="-22" y="-2" width="12" height="3" rx="1.5" fill="#fff" />
        <rect x="10" y="-2" width="12" height="3" rx="1.5" fill="#fff" />
        <rect x="-26" y="6" width="9" height="6" rx="2" fill="#0b0618" />
        <rect x="17" y="6" width="9" height="6" rx="2" fill="#0b0618" />
      </g>
    </>
  );
}

function Defender() {
  const stars = [
    [20, 18], [58, 44], [96, 12], [140, 30], [188, 16], [232, 48], [270, 22], [300, 60], [36, 84], [118, 70], [214, 86], [286, 104], [74, 112], [168, 58],
  ];
  return (
    <>
      <defs>
        <radialGradient id="ma-def-bg" cx="0.5" cy="0.2" r="0.9">
          <stop offset="0" stopColor="#3b0764" />
          <stop offset="1" stopColor="#05020f" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-def-bg)" />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.4 : 0.8} fill="#e9d5ff" opacity={0.5 + (i % 4) * 0.12} />
      ))}
      <line x1="160" y1="112" x2="104" y2="42" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="160" y1="112" x2="104" y2="42" stroke="#fff" strokeWidth="0.8" />
      <g transform="translate(104 40)">
        <path d="M-17-6-8-15 9-13 17-2 12 12-6 15-16 7Z" fill="#6b21a8" stroke="#c084fc" strokeWidth="1.4" />
        <circle cx="-4" cy="-2" r="3" fill="#3b0764" />
        <circle cx="6" cy="5" r="2" fill="#3b0764" />
      </g>
      <g transform="translate(226 52)">
        <path d="M-13-4-5-12 8-10 13 0 8 10-7 12-12 5Z" fill="#581c87" stroke="#a855f7" strokeWidth="1.2" />
      </g>
      <g transform="translate(56 78)">
        <path d="M-9-3-3-9 6-7 9 1 5 8-5 8-9 3Z" fill="#581c87" stroke="#a855f7" strokeWidth="1" />
      </g>
      <rect x="82" y="16" width="44" height="13" rx="6.5" fill="#0b0618" stroke="#22d3ee" />
      <text x="104" y="25.500" textAnchor="middle" fontSize="8.500" fontFamily="var(--tq-mono)" fill="#e0f2fe">
        <tspan fill="#22d3ee">or</tspan>bit
      </text>
      <rect x="206" y="30" width="40" height="13" rx="6.5" fill="#0b0618" stroke="#a855f7" />
      <text x="226" y="39.500" textAnchor="middle" fontSize="8.500" fontFamily="var(--tq-mono)" fill="#e9d5ff">laser</text>
      <g transform="translate(160 116)">
        <path d="M0-16 7 2 16 10 5 9 0 14-5 9-16 10-7 2Z" fill="#e2e8f0" />
        <path d="M0-16 3-2-3-2Z" fill="#22d3ee" />
        <path d="M-4 10 0 22 4 10Z" fill="#fbbf24" />
      </g>
      <circle cx="104" cy="40" r="24" fill="none" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 5" opacity="0.7" />
    </>
  );
}

function Campaign() {
  return (
    <>
      <defs>
        <linearGradient id="ma-camp-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#134e4a" />
          <stop offset="0.5" stopColor="#3f3a1d" />
          <stop offset="1" stopColor="#4c1d95" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-camp-bg)" />
      <path d="M0 106Q50 82 96 100T190 88 320 70V140H0Z" fill="#0b2a26" opacity="0.7" />
      <path d="M22 44 40 16 58 44ZM44 48 66 12 88 48Z" fill="#0f3d38" />
      <path d="M40 16 34 26 46 26ZM66 12 59 24 73 24Z" fill="#e2e8f0" opacity="0.8" />
      <path d="M232 30h10v-8h6v8h8v-12h6v12h10v26h-40z" fill="#2e1065" />
      <path d="M236 40h5v8h-5zM262 40h5v8h-5z" fill="#fbbf24" opacity="0.9" />
      <path d="M26 116C70 110 60 74 104 76S150 112 190 96 214 52 262 62 296 30 306 22" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
      <path d="M26 116C70 110 60 74 104 76S150 112 190 96 214 52 262 62 296 30 306 22" fill="none" stroke="#fbbf24" strokeWidth="6" strokeLinecap="round" opacity="0.18" />
      {(
        [
          [26, 116, "1"],
          [104, 76, "2"],
          [190, 96, "3"],
          [262, 62, "4"],
        ] as const
      ).map(([x, y, n]) => (
        <g key={n} transform={`translate(${x} ${y})`}>
          <circle r="10" fill="#0b1020" stroke="#fbbf24" strokeWidth="2" />
          <text y="3.500" textAnchor="middle" fontSize="10" fontWeight="700" fontFamily="var(--tq-display)" fill="#fde68a">{n}</text>
        </g>
      ))}
      <path d="M300 10l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#fbbf24" />
    </>
  );
}

function Adventure() {
  return (
    <>
      <defs>
        <linearGradient id="ma-adv-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e1b4b" />
          <stop offset="1" stopColor="#9a3412" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-adv-bg)" />
      <circle cx="244" cy="40" r="20" fill="#fde68a" opacity="0.9" />
      <path d="M0 96 54 50 92 82 140 34 196 90 236 62 320 104V140H0Z" fill="#431407" />
      <path d="M140 34 126 54 154 54ZM54 50 44 62 64 62Z" fill="#fed7aa" opacity="0.75" />
      <path d="M0 116Q80 96 160 112T320 104V140H0Z" fill="#1c0a03" />
      <g transform="translate(160 104)">
        <path d="M-52-20Q-26-30 0-20Q26-30 52-20V14Q26 4 0 14Q-26 4-52 14Z" fill="#fff7ed" />
        <path d="M0-20V14" stroke="#9a3412" strokeWidth="1.5" />
        {[-12, -6, 0, 6].map((y) => (
          <g key={y}>
            <path d={`M-44 ${y - 8}Q-26 ${y - 14}-8 ${y - 8}`} fill="none" stroke="#c2410c" strokeWidth="1.2" opacity="0.55" />
            <path d={`M8 ${y - 8}Q26 ${y - 14} 44 ${y - 8}`} fill="none" stroke="#c2410c" strokeWidth="1.2" opacity="0.55" />
          </g>
        ))}
      </g>
      <path d="M88 26l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#fde68a" opacity="0.8" />
    </>
  );
}

function Speed() {
  const ticks = Array.from({ length: 11 }, (_, i) => Math.PI * (1 + i / 10));
  return (
    <>
      <defs>
        <linearGradient id="ma-speed-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#082f49" />
          <stop offset="1" stopColor="#0c0a2a" />
        </linearGradient>
        <linearGradient id="ma-speed-arc" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-speed-bg)" />
      {[18, 40, 66, 96].map((y, i) => (
        <rect key={y} x={10 + i * 22} y={y} width={60 - i * 8} height="2" rx="1" fill="#22d3ee" opacity={0.18 + i * 0.06} />
      ))}
      <path d="M90 118A70 70 0 0 1 230 118" fill="none" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
      <path d="M90 118A70 70 0 0 1 208 67" fill="none" stroke="url(#ma-speed-arc)" strokeWidth="12" strokeLinecap="round" />
      {ticks.map((a, i) => (
        <line key={i} x1={160 + Math.cos(a) * 54} y1={118 + Math.sin(a) * 54} x2={160 + Math.cos(a) * 60} y2={118 + Math.sin(a) * 60} stroke="#e0f2fe" strokeWidth={i % 5 === 0 ? 2 : 1} opacity="0.7" />
      ))}
      <path d="M160 118 204 72" stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="160" cy="118" r="7" fill="#f8fafc" />
      <text x="160" y="104" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="var(--tq-display)" fill="#a5f3fc">WPM</text>
    </>
  );
}

function Code() {
  const rows = [
    [14, "#4ade80", 46],
    [26, "#e879f9", 88],
    [26, "#4ade80", 64],
    [38, "#86efac", 52],
    [26, "#e879f9", 74],
    [14, "#4ade80", 30],
  ] as const;
  return (
    <>
      <rect width={W} height={H} fill="#03120a" />
      {Array.from({ length: 16 }, (_, i) => (
        <text key={i} x={8 + i * 20} y={12 + ((i * 37) % 120)} fontSize="9" fontFamily="var(--tq-mono)" fill="#4ade80" opacity={0.1 + (i % 4) * 0.05}>
          {(i * 7) % 2}
          {(i * 3) % 2}
        </text>
      ))}
      <rect x="48" y="18" width="224" height="108" rx="8" fill="#020a06" stroke="#4ade80" strokeOpacity="0.55" />
      <rect x="48" y="18" width="224" height="16" rx="8" fill="#062814" />
      <circle cx="60" cy="26" r="3" fill="#fb7185" />
      <circle cx="70" cy="26" r="3" fill="#fbbf24" />
      <circle cx="80" cy="26" r="3" fill="#4ade80" />
      {rows.map(([indent, color, width], i) => (
        <rect key={i} x={48 + indent} y={44 + i * 12} width={width} height="4" rx="2" fill={color} opacity={i < 3 ? 0.95 : 0.4} />
      ))}
      <rect x={48 + 26 + 66} y={66} width="5" height="8" fill="#f0fdf4" />
      <rect x="214" y="96" width="50" height="20" rx="5" fill="#052e16" stroke="#e879f9" strokeOpacity="0.7" />
      <text x="239" y="110" textAnchor="middle" fontSize="9" fontWeight="700" fontFamily="var(--tq-display)" fill="#f0abfc">TRACE</text>
    </>
  );
}

function Knowledge() {
  const nodes = [
    [70, 40], [112, 70], [160, 34], [206, 78], [250, 44], [128, 108], [222, 112],
  ] as const;
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [3, 6], [2, 4]] as const;
  return (
    <>
      <defs>
        <linearGradient id="ma-know-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0c4a6e" />
          <stop offset="1" stopColor="#111033" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-know-bg)" />
      {links.map(([a, b], i) => (
        <line key={i} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="#7dd3fc" strokeWidth="1.2" opacity="0.5" />
      ))}
      {nodes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 2 ? 0 : 4} fill="#e0f2fe" opacity="0.85" />
      ))}
      <g transform="translate(160 44)">
        <circle r="26" fill="#fde68a" opacity="0.14" />
        <path d="M0-20a15 15 0 0 0-9 27v6h18v-6a15 15 0 0 0-9-27z" fill="#fde68a" />
        <rect x="-7" y="15" width="14" height="4" rx="2" fill="#f59e0b" />
        <rect x="-5" y="21" width="10" height="3" rx="1.5" fill="#f59e0b" />
        <path d="M-4 2 0-6 4 2" fill="none" stroke="#b45309" strokeWidth="1.6" />
      </g>
    </>
  );
}

function Zen() {
  return (
    <>
      <defs>
        <linearGradient id="ma-zen-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f172a" />
          <stop offset="1" stopColor="#115e59" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-zen-bg)" />
      <circle cx="226" cy="42" r="22" fill="#f1f5f9" opacity="0.92" />
      <circle cx="236" cy="36" r="20" fill="#16263a" />
      <path d="M0 88 60 60 110 82 170 52 230 84 320 62V140H0Z" fill="#0b3b39" opacity="0.8" />
      <rect y="98" width={W} height="42" fill="#06231f" />
      {[104, 112, 121, 131].map((y, i) => (
        <ellipse key={y} cx="150" cy={y} rx={46 + i * 26} ry={2 + i * 0.8} fill="none" stroke="#5eead4" strokeWidth="1" opacity={0.5 - i * 0.1} />
      ))}
      {[[40, 30], [82, 18], [130, 36], [286, 22], [300, 52], [182, 20]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.2" fill="#f1f5f9" opacity="0.7" />
      ))}
    </>
  );
}

function Trainer() {
  const keys = ["A", "S", "D", "F", "J", "K", "L", ";"];
  return (
    <>
      <defs>
        <linearGradient id="ma-train-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#450a0a" />
          <stop offset="1" stopColor="#1e1b4b" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-train-bg)" />
      <g transform="translate(160 52)">
        <circle r="34" fill="none" stroke="#fca5a5" strokeWidth="2" opacity="0.5" />
        <circle r="22" fill="none" stroke="#fca5a5" strokeWidth="2" opacity="0.75" />
        <circle r="9" fill="#f87171" />
        <path d="M-42 0h14M28 0h14M0-42v14M0 28v14" stroke="#fecaca" strokeWidth="2" strokeLinecap="round" />
      </g>
      {keys.map((k, i) => (
        <g key={k} transform={`translate(${40 + i * 31 + (i > 3 ? 12 : 0)} 104)`}>
          <rect width="26" height="24" rx="6" fill={i === 3 || i === 4 ? "#f87171" : "#1f1630"} stroke={i === 3 || i === 4 ? "#fecaca" : "#6b4a66"} />
          <text x="13" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="var(--tq-mono)" fill={i === 3 || i === 4 ? "#1f0a0a" : "#e7c8cf"}>{k}</text>
        </g>
      ))}
    </>
  );
}

function Cert() {
  return (
    <>
      <defs>
        <linearGradient id="ma-cert-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a044e" />
          <stop offset="1" stopColor="#1e1b4b" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#ma-cert-bg)" />
      <rect x="62" y="20" width="196" height="100" rx="8" fill="#fdf4ff" opacity="0.96" />
      <rect x="70" y="28" width="180" height="84" rx="5" fill="none" stroke="#c026d3" strokeWidth="1.5" opacity="0.6" />
      <rect x="110" y="40" width="100" height="6" rx="3" fill="#86198f" />
      <rect x="96" y="56" width="128" height="3" rx="1.5" fill="#a21caf" opacity="0.45" />
      <rect x="110" y="66" width="100" height="3" rx="1.5" fill="#a21caf" opacity="0.45" />
      <g transform="translate(160 92)">
        <path d="M-8 6-12 26-2 20 0 14ZM8 6 12 26 2 20 0 14Z" fill="#e879f9" />
        <circle r="13" fill="#fbbf24" stroke="#b45309" strokeWidth="1.5" />
        <path d="M0-7 2-2 7-2 3 2 5 7 0 4-5 7-3 2-7-2-2-2z" fill="#fff7ed" />
      </g>
    </>
  );
}

const ART: Record<ModeId, () => React.JSX.Element> = { race: Race, defender: Defender, campaign: Campaign, adventure: Adventure, speed: Speed, code: Code, knowledge: Knowledge, zen: Zen, trainer: Trainer, cert: Cert };

export function ModeArt({ mode, className }: { mode: ModeId; className?: string }) {
  const Scene = ART[mode];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <Scene />
    </svg>
  );
}
