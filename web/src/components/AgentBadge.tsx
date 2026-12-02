import { agentInfo } from "@/lib/agent-stats.mjs";

export function AgentIcon({ src, size = 14 }: { src: string; size?: number }) {
  const { id, color } = agentInfo(src);
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: "agent-svg",
  };
  if (id === "claude-code") {
    return (
      <svg {...common}>
        <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5 4.2 16.5" />
      </svg>
    );
  }
  if (id === "codex") {
    return (
      <svg {...common}>
        <polygon points="12 2.5 20.5 7.5 20.5 16.5 12 21.5 3.5 16.5 3.5 7.5" />
        <path d="m9.5 9.5-2.5 2.5 2.5 2.5M14.5 9.5l2.5 2.5-2.5 2.5" />
      </svg>
    );
  }
  if (id === "antigravity") {
    return (
      <svg {...common}>
        <path d="M12 3 4.5 20h3.6l3.9-9.2 3.9 9.2h3.6z" />
        <ellipse cx="12" cy="14" rx="8.5" ry="2.6" transform="rotate(-14 12 14)" />
      </svg>
    );
  }
  if (id === "cursor") {
    return (
      <svg {...common}>
        <polygon points="12 2.5 20 7.2 20 16.8 12 21.5 4 16.8 4 7.2" />
        <path d="m8.5 8.5 8.5 3.8-4.1 1.4-1.4 4.1z" fill={color} stroke="none" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8" />
      <path d="M9 12h6M12 9v6" />
    </svg>
  );
}

export function AgentBadge({
  src,
  prompts,
  pct,
  short = false,
}: {
  src: string;
  prompts?: number;
  pct?: number;
  short?: boolean;
}) {
  const info = agentInfo(src);
  return (
    <span className="agent-pill" style={{ ["--agent-color" as string]: info.color }}>
      <AgentIcon src={info.id} size={14} />
      <span className="agent-pill-name">{short ? info.short : info.label}</span>
      {pct !== undefined && <span className="agent-pill-meta">{pct}%</span>}
      {prompts !== undefined && pct === undefined && <span className="agent-pill-meta">{prompts}</span>}
    </span>
  );
}
