const TONE_MAP = {
  neutral:
    "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] border-[var(--color-border)]",
  primary:
    "bg-[var(--color-primary-soft)] text-[var(--color-primary)] border-[var(--color-primary-border)]",
  success:
    "bg-[var(--color-success-soft)] text-[var(--color-success)] border-[var(--color-success-border)]",
  warning:
    "bg-[var(--color-warning-soft)] text-[var(--color-warning)] border-[var(--color-warning-border)]",
  danger:
    "bg-[var(--color-danger-soft)] text-[var(--color-danger)] border-[var(--color-danger-border)]",
  info:
    "bg-[var(--color-info-soft)] text-[var(--color-info)] border-[var(--color-info-border)]",
};

export const Badge = ({ children, tone = "neutral", className = "", title }) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-full)] border text-[11px] font-semibold leading-5 whitespace-nowrap ${TONE_MAP[tone] || TONE_MAP.neutral} ${className}`}
  >
    {children}
  </span>
);

export default Badge;
