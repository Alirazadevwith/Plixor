import { forwardRef } from "react";

const CONTROL_BASE =
  "w-full rounded-[var(--radius-sm)] border bg-[var(--color-input-bg)] text-[var(--color-text)] text-sm outline-none transition-all duration-150 placeholder:text-[var(--color-text-muted)] disabled:opacity-60 disabled:cursor-not-allowed";

const stateClasses = (error) =>
  error
    ? "border-[var(--color-danger)] ring-2 ring-[var(--color-danger-soft)]"
    : "border-[var(--color-border)] focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]";

export const Label = ({ children, htmlFor, className = "", ...props }) => (
  <label
    htmlFor={htmlFor}
    className={`block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5 ${className}`}
    {...props}
  >
    {children}
  </label>
);

export const Input = forwardRef(({ error = false, className = "", ...props }, ref) => (
  <input
    ref={ref}
    aria-invalid={error || undefined}
    className={`${CONTROL_BASE} ${stateClasses(error)} h-10 px-3.5 ${className}`}
    {...props}
  />
));

Input.displayName = "Input";

export const Textarea = forwardRef(({ error = false, className = "", ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={error || undefined}
    className={`${CONTROL_BASE} ${stateClasses(error)} px-3.5 py-2.5 leading-relaxed ${className}`}
    {...props}
  />
));

Textarea.displayName = "Textarea";

export const Select = forwardRef(({ error = false, className = "", children, ...props }, ref) => (
  <select
    ref={ref}
    aria-invalid={error || undefined}
    className={`${CONTROL_BASE} ${stateClasses(error)} h-10 px-3 cursor-pointer ${className}`}
    {...props}
  >
    {children}
  </select>
));

Select.displayName = "Select";

export const FormField = ({ label, htmlFor, error, hint, children, className = "" }) => (
  <div className={className}>
    {label && <Label htmlFor={htmlFor}>{label}</Label>}
    {children}
    {error ? (
      <div role="alert" className="text-xs text-[var(--color-danger)] mt-1.5 leading-snug">
        {error}
      </div>
    ) : hint ? (
      <div className="text-xs text-[var(--color-text-muted)] mt-1.5 leading-snug">
        {hint}
      </div>
    ) : null}
  </div>
);

export default Input;
