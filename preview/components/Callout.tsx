import type { ReactNode } from "react";

type Tone = "info" | "tip" | "warn" | "danger";

const TONE_LABEL: Record<Tone, string> = {
  info: "说明",
  tip: "建议",
  warn: "注意",
  danger: "禁止",
};

function ToneIcon({ tone }: { tone: Tone }) {
  if (tone === "tip") {
    return (
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path
          d="M10 2.5l1.6 4.2 4.4.4-3.3 2.9 1 4.3L10 11.9 6.3 14.3l1-4.3L4 7.1l4.4-.4L10 2.5z"
          fill="currentColor"
          opacity="0.9"
        />
      </svg>
    );
  }
  if (tone === "warn") {
    return (
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path d="M10 2.6l7.4 13.2H2.6L10 2.6z" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M10 7.4v3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="10" cy="13.6" r="0.9" fill="currentColor" />
      </svg>
    );
  }
  if (tone === "danger") {
    return (
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <circle cx="10" cy="10" r="7.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M7.2 7.2l5.6 5.6M12.8 7.2l-5.6 5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle cx="10" cy="10" r="7.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10 9.1v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="6.6" r="0.95" fill="currentColor" />
    </svg>
  );
}

interface CalloutProps {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}

export default function Callout({ tone = "info", title, children }: CalloutProps) {
  return (
    <div className={`callout callout--${tone}`}>
      <span className="callout-icon">
        <ToneIcon tone={tone} />
      </span>
      <div className="callout-body">
        <span className="callout-label">{title ?? TONE_LABEL[tone]}</span>
        <div className="callout-content">{children}</div>
      </div>
    </div>
  );
}
