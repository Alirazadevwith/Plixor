import { AlertTriangle, CheckCircle2, Info, RefreshCw, X } from "lucide-react";

const TONE_MAP = {
  error: {
    container:
      "bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger)]",
    Icon: AlertTriangle,
  },
  warning: {
    container:
      "bg-[var(--color-warning-soft)] border-[var(--color-warning-border)] text-[var(--color-warning)]",
    Icon: AlertTriangle,
  },
  success: {
    container:
      "bg-[var(--color-success-soft)] border-[var(--color-success-border)] text-[var(--color-success)]",
    Icon: CheckCircle2,
  },
  info: {
    container:
      "bg-[var(--color-info-soft)] border-[var(--color-info-border)] text-[var(--color-info)]",
    Icon: Info,
  },
};

const ErrorNotice = ({
  message,
  tone = "error",
  onRetry,
  onDismiss,
  title,
  compact = false,
}) => {
  const { container, Icon } = TONE_MAP[tone] || TONE_MAP.error;

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 border rounded-[var(--radius-md)] text-[13px] leading-relaxed ${compact ? "px-3.5 py-2.5" : "px-4 py-3.5"} ${container}`}
    >
      <Icon size={16} className="shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        {title && <div className="font-semibold mb-0.5">{title}</div>}
        <div>{message}</div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-current/25 bg-[var(--color-card)] text-current text-xs font-semibold cursor-pointer transition-opacity hover:opacity-85"
          >
            <RefreshCw size={12} />
            Try again
          </button>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="border-0 bg-transparent text-current cursor-pointer shrink-0 p-0.5 rounded-[var(--radius-xs)] hover:opacity-75"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
};

export default ErrorNotice;
