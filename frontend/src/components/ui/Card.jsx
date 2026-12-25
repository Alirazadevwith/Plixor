export const Card = ({
  children,
  interactive = false,
  padding = "md",
  className = "",
  ...props
}) => {
  const padClass =
    padding === "none"
      ? "p-0"
      : padding === "sm"
        ? "p-4"
        : padding === "lg"
          ? "p-6 sm:p-8"
          : "p-5 sm:p-6";

  const hoverClass = interactive ? "card-lift" : "";

  return (
    <div
      className={`bg-[var(--color-card)] text-[var(--color-text)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-sm)] ${padClass} ${hoverClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader = ({ children, className = "", ...props }) => (
  <div
    className={`px-5 py-4 sm:px-6 border-b border-[var(--color-border)] flex items-center justify-between gap-4 flex-wrap ${className}`}
    {...props}
  >
    {children}
  </div>
);

export const CardTitle = ({ children, className = "", ...props }) => (
  <h3
    className={`text-base font-bold text-[var(--color-text)] m-0 leading-snug ${className}`}
    style={{ fontFamily: "var(--font-display)" }}
    {...props}
  >
    {children}
  </h3>
);

export const CardDescription = ({ children, className = "", ...props }) => (
  <p
    className={`text-xs sm:text-sm text-[var(--color-text-muted)] mt-1 mb-0 leading-relaxed ${className}`}
    {...props}
  >
    {children}
  </p>
);

export const CardContent = ({ children, className = "", ...props }) => (
  <div className={`p-5 sm:p-6 ${className}`} {...props}>
    {children}
  </div>
);

export const CardFooter = ({ children, className = "", ...props }) => (
  <div
    className={`px-5 py-4 sm:px-6 border-t border-[var(--color-border)] flex items-center justify-end gap-2.5 flex-wrap ${className}`}
    {...props}
  >
    {children}
  </div>
);

export default Card;
