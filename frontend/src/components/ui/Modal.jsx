import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const SIZE_MAP = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export const Modal = ({
  open = true,
  onClose,
  title,
  subtitle,
  size = "md",
  headerActions,
  children,
  footer,
  ariaLabel,
}) => {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title || "Dialog"}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto p-3 sm:p-6 backdrop-blur-[2px] animate-fade-in"
      style={{ background: "var(--color-backdrop)" }}
    >
      <div
        className={`my-auto w-full ${SIZE_MAP[size] || SIZE_MAP.md} max-h-[calc(100vh-1.5rem)] flex min-h-0 flex-col bg-[var(--color-card)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-xl)] shadow-[var(--shadow-lg)] overflow-hidden`}
        style={{ maxHeight: "calc(100dvh - 1.5rem)" }}
      >
        {(title || onClose) && (
          <div className="px-5 py-4 sm:px-6 border-b border-[var(--color-border)] flex items-center justify-between gap-4 shrink-0">
            <div className="min-w-0">
              {title && (
                <h2
                  className="text-lg font-bold text-[var(--color-text)] m-0 truncate"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-0.5 mb-0">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerActions}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] border border-transparent text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-4 py-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  , document.body);
};

export default Modal;
