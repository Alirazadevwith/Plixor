export const fieldInputStyle = (base, hasError) =>
  hasError
    ? {
        ...base,
        borderColor: "#E53E3E",
        boxShadow: "0 0 0 1px rgba(229, 62, 62, 0.25)",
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
      style={{
        fontSize: 12,
        color: "#C53030",
        marginTop: 4,
        lineHeight: 1.35,
      }}
    >
      {message}
    </div>
  );
};

export default FieldError;
