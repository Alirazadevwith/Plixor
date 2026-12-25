import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "btn-fx-primary bg-[var(--color-primary)] text-[var(--color-primary-text)] border border-transparent hover:bg-[var(--color-primary-hover)] shadow-[var(--shadow-xs)]",
  secondary:
    "btn-fx-secondary bg-[var(--color-card)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-card)] shadow-[var(--shadow-xs)]",
  outline:
    "btn-fx-outline bg-transparent text-[var(--color-primary)] border border-[var(--color-primary-border)]",
  ghost:
    "btn-fx-ghost bg-transparent text-[var(--color-text-secondary)] border border-transparent",
  navbar:
    "btn-fx-navbar",
  success:
    "btn-fx-success bg-[var(--color-success)] text-[var(--color-primary-text)] border border-transparent hover:brightness-105 shadow-[var(--shadow-xs)]",
  danger:
    "btn-fx-danger bg-[var(--color-danger-soft)] text-[var(--color-danger)] border border-[var(--color-danger-border)]",
  dangerSolid:
    "btn-fx-danger-solid bg-[var(--color-danger)] text-[var(--color-primary-text)] border border-transparent hover:brightness-105 shadow-[var(--shadow-xs)]",
};

const SIZE_CLASSES = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-[var(--radius-sm)]",
  md: "h-10 px-4 text-sm gap-2 rounded-[var(--radius-sm)]",
  lg: "h-11 px-6 text-sm gap-2.5 rounded-[var(--radius-md)]",
  icon: "h-9 w-9 p-0 rounded-[var(--radius-sm)]",
};

export const Button = ({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  className = "",
  type = "button",
  ...props
}) => {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`btn-fx inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 cursor-pointer select-none disabled:opacity-55 disabled:cursor-not-allowed disabled:transform-none ${variantClass} ${sizeClass} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={14} className="spin shrink-0" />}
      {children}
    </button>
  );
};

export default Button;
