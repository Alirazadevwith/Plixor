export const fieldInputStyle = (base, hasError) =>
  hasError
    ? {
        ...base,
        borderColor: "var(--color-danger)",
        boxShadow: "0 0 0 3px var(--color-danger-soft)",
      }
    : base;

export const focusFirstInvalid = (errors, refs) => {
  const firstKey = Object.keys(errors)[0];
  if (!firstKey) return;
  const el = refs?.[firstKey]?.current;
  if (el && typeof el.focus === "function") {
    el.focus();
    el.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }
};

const FieldError = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="text-xs text-[var(--color-danger)] mt-1.5 leading-snug font-medium"
    >
      {message}
    </div>
  );
};

export default FieldError;
