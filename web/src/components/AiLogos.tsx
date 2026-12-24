import type { AgentId } from "../types";

interface LogoProps {
  className?: string;
}

/** Anthropic Claude sunburst mark */
export function ClaudeLogo({ className = "h-7 w-7" }: LogoProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="Claude">
      <g stroke="var(--color-brand-claude)" strokeWidth="2.4" strokeLinecap="round">
        <line x1="16" y1="3.5" x2="16" y2="11.5" />
        <line x1="16" y1="20.5" x2="16" y2="28.5" />
        <line x1="3.5" y1="16" x2="11.5" y2="16" />
        <line x1="20.5" y1="16" x2="28.5" y2="16" />
        <line x1="7.2" y1="7.2" x2="12.8" y2="12.8" />
        <line x1="19.2" y1="19.2" x2="24.8" y2="24.8" />
        <line x1="24.8" y1="7.2" x2="19.2" y2="12.8" />
        <line x1="12.8" y1="19.2" x2="7.2" y2="24.8" />
        <line x1="11.1" y1="4.6" x2="14.1" y2="11.9" strokeWidth="1.7" />
        <line x1="17.9" y1="20.1" x2="20.9" y2="27.4" strokeWidth="1.7" />
        <line x1="27.4" y1="11.1" x2="20.1" y2="14.1" strokeWidth="1.7" />
        <line x1="11.9" y1="17.9" x2="4.6" y2="20.9" strokeWidth="1.7" />
      </g>
      <circle cx="16" cy="16" r="3.2" fill="var(--color-brand-claude)" />
    </svg>
  );
}

/** OpenAI Codex geometric knot mark */
export function CodexLogo({ className = "h-7 w-7" }: LogoProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="OpenAI Codex">
      <g stroke="var(--color-ink)" strokeWidth="1.9" strokeLinejoin="round">
        <path d="M16 4.5a5.2 5.2 0 0 1 4.9 3.4l4.5 2.6a5.2 5.2 0 0 1 1.9 7.1l-4.5 2.6" />
        <path d="M26 10.2a5.2 5.2 0 0 1 .1 6l-2.6 4.5a5.2 5.2 0 0 1-7.1 1.9l-4.5-2.6" />
        <path d="M26 21.8a5.2 5.2 0 0 1-5.1 2.7H15.7a5.2 5.2 0 0 1-5.2-5.2v-5.2" />
        <path d="M16 27.5a5.2 5.2 0 0 1-4.9-3.4l-4.5-2.6a5.2 5.2 0 0 1-1.9-7.1l4.5-2.6" />
        <path d="M6 21.8a5.2 5.2 0 0 1-.1-6l2.6-4.5a5.2 5.2 0 0 1 7.1-1.9l4.5 2.6" />
        <path d="M6 10.2a5.2 5.2 0 0 1 5.1-2.7h5.2a5.2 5.2 0 0 1 5.2 5.2v5.2" />
      </g>
      <polygon points="16,12.2 19.3,14.1 19.3,17.9 16,19.8 12.7,17.9 12.7,14.1" fill="var(--color-ink)" opacity="0.12" />
    </svg>
  );
}

/** Google Antigravity delta-arch mark */
export function AntigravityLogo({ className = "h-7 w-7" }: LogoProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} role="img" aria-label="Google Antigravity">
      <defs>
        <linearGradient id="agy-grad" x1="4" y1="28" x2="28" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--color-brand-agy-start)" />
          <stop offset="55%" stopColor="var(--color-brand-agy-mid)" />
          <stop offset="100%" stopColor="var(--color-brand-agy-end)" />
        </linearGradient>
      </defs>
      <path
        d="M7.5 25.5C10.8 15.8 13.4 6.5 16 6.5C18.6 6.5 21.2 15.8 24.5 25.5"
        stroke="url(#agy-grad)"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.2 19.2C14.1 17.3 17.9 17.3 20.8 19.2"
        stroke="url(#agy-grad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="16" cy="12.2" r="2.1" fill="var(--color-brand-agy-mid)" />
    </svg>
  );
}

export function AgentLogo({ agent, className }: { agent: AgentId; className?: string }) {
  if (agent === "claude") return <ClaudeLogo className={className} />;
  if (agent === "codex") return <CodexLogo className={className} />;
  return <AntigravityLogo className={className} />;
}

/** Top-left geometric brand cube */
export function BrandMark({ className = "h-7 w-7" }: LogoProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} role="img" aria-label="skill-search">
      <path
        d="M14 2.5L24 8.2V19.8L14 25.5L4 19.8V8.2L14 2.5Z"
        stroke="var(--color-ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M14 2.5V14M14 14L24 8.2M14 14L4 8.2" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 14V25.5" stroke="var(--color-accent)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
