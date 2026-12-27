import { AlertTriangle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { Button } from "./Button";
import { BrandLoader } from "./BrandLogo";

export const LoadingState = ({ label = "Loading...", fullScreen = false }) => {
  if (fullScreen) {
    return <BrandLoader subtitle="SMART ASSESSMENT" />;
  }
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-[var(--color-text-muted)] py-16">
      <Loader2 size={28} className="spin text-[var(--color-primary)]" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
};

export const SkeletonGrid = ({ count = 3, height = 220 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="skeleton rounded-[var(--radius-lg)]"
        style={{ height }}
      />
    ))}
  </div>
);

export const SkeletonRows = ({ count = 4, height = 52 }) => (
  <div className="flex flex-col gap-2.5">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="skeleton rounded-[var(--radius-md)]"
        style={{ height }}
      />
    ))}
  </div>
);

export const EmptyState = ({
  icon: Icon = Inbox,
  title = "Nothing here yet",
  description,
  actionLabel,
  onAction,
  className = "",
}) => (
  <div
    className={`flex flex-col items-center justify-center text-center py-12 px-6 bg-[var(--color-card)] border border-dashed border-[var(--color-border-strong)] rounded-[var(--radius-lg)] ${className}`}
  >
    {Icon && (
      <div className="w-12 h-12 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center mb-4">
        <Icon size={22} />
      </div>
    )}
    <h3
      className="text-base font-bold text-[var(--color-text)] m-0"
      style={{ fontFamily: "var(--font-display)" }}
    >
      {title}
    </h3>
    {description && (
      <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-0 max-w-sm leading-relaxed">
        {description}
      </p>
    )}
    {actionLabel && onAction && (
      <Button onClick={onAction} className="mt-5" size="sm">
        {actionLabel}
      </Button>
    )}
  </div>
);

export const ErrorState = ({
  title = "Unable to load content",
  message = "We ran into a problem while loading this page. Please try again.",
  onRetry,
}) => (
  <div
    role="alert"
    className="flex flex-col items-center justify-center text-center py-12 px-6 bg-[var(--color-card)] border border-[var(--color-danger-border)] rounded-[var(--radius-lg)]"
  >
    <div className="w-12 h-12 rounded-[var(--radius-md)] bg-[var(--color-danger-soft)] text-[var(--color-danger)] flex items-center justify-center mb-4">
      <AlertTriangle size={22} />
    </div>
    <h3
      className="text-base font-bold text-[var(--color-text)] m-0"
      style={{ fontFamily: "var(--font-display)" }}
    >
      {title}
    </h3>
    <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-0 max-w-md leading-relaxed">
      {message}
    </p>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry} className="mt-5">
        <RefreshCw size={14} />
        Try again
      </Button>
    )}
  </div>
);
