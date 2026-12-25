import { useEffect, useState } from "react";

const WORDMARK = "PLIXOR";

export const BrandMark = ({ size = 34, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <circle cx="20" cy="20" r="18" stroke="currentColor" strokeWidth="2.4" />
    <path
      d="M14 28V12.8C14 12.3582 14.3582 12 14.8 12H21.2C24.4033 12 27 14.4177 27 17.4C27 20.3823 24.4033 22.8 21.2 22.8H14"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M18.6 17.4L20.4 19.2L23.8 15.6"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.5 27.6H26.4"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

export const BrandLogo = ({
  typed = true,
  size = "md",
  className = "",
  colorStyle,
}) => {
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const [count, setCount] = useState(() => (typed && !reducedMotion ? 0 : WORDMARK.length));
  const [phase, setPhase] = useState("typing");

  useEffect(() => {
    if (!typed || reducedMotion) {
      setCount(WORDMARK.length);
      return;
    }

    if (phase === "typing") {
      if (count >= WORDMARK.length) {
        const timer = window.setTimeout(() => setPhase("deleting"), 2600);
        return () => window.clearTimeout(timer);
      }
      const timer = window.setTimeout(
        () => setCount((prev) => Math.min(prev + 1, WORDMARK.length)),
        150
      );
      return () => window.clearTimeout(timer);
    }

    if (count <= 1) {
      const timer = window.setTimeout(() => setPhase("typing"), 520);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(
      () => setCount((prev) => Math.max(prev - 1, 1)),
      85
    );
    return () => window.clearTimeout(timer);
  }, [count, phase, typed, reducedMotion]);

  const iconSize = size === "lg" ? 40 : size === "sm" ? 28 : 34;
  const textClass =
    size === "lg"
      ? "text-xl tracking-wide"
      : size === "sm"
        ? "text-base tracking-wide"
        : "text-[19px] tracking-wide";

  const displayed = typed && !reducedMotion ? WORDMARK.slice(0, count) : WORDMARK;

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
      style={colorStyle}
    >
      <BrandMark size={iconSize} />
      <span
        className={`grid font-extrabold leading-none ${textClass}`}
        style={{ fontFamily: "var(--font-display)" }}
      >
        <span aria-hidden="true" className="col-start-1 row-start-1 invisible">
          {WORDMARK}
          <span className="inline-block w-[4px]" />
        </span>
        <span className="col-start-1 row-start-1 inline-flex items-center">
          <span>{displayed}</span>
          {typed && !reducedMotion && (
            <span
              aria-hidden="true"
              className="brand-typing-cursor inline-block w-[2px] h-[0.88em] ml-[2px] rounded-full bg-current"
            />
          )}
        </span>
      </span>
    </span>
  );
};

export const BrandLoader = ({
  subtitle = "SMART ASSESSMENT",
  fading = false,
  overlay = false,
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Loading PLIXOR"
    className={`${
      overlay ? "fixed inset-0 z-[120]" : "min-h-screen w-full"
    } flex flex-col items-center justify-center transition-opacity duration-200 ${
      fading ? "opacity-0 pointer-events-none" : "opacity-100"
    }`}
    style={{
      background:
        "radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--color-primary) 14%, var(--color-inverse-bg)) 0%, var(--color-inverse-bg) 72%)",
      color: "var(--color-inverse-text)",
    }}
  >
    <div className="relative w-24 h-24 flex items-center justify-center mb-5">
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full border-2"
        style={{
          borderColor: "color-mix(in srgb, var(--color-inverse-text) 16%, transparent)",
        }}
      />
      <div
        aria-hidden="true"
        className="brand-orbit-ring absolute inset-0 rounded-full"
      >
        <span
          className="absolute -top-[3px] left-1/2 -translate-x-1/2 w-[6px] h-[6px] rounded-full"
          style={{
            background: "color-mix(in srgb, var(--color-primary) 75%, var(--color-inverse-text))",
            boxShadow:
              "0 0 10px color-mix(in srgb, var(--color-primary) 80%, transparent)",
          }}
        />
      </div>
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center shadow-[var(--shadow-md)]"
        style={{
          background: "color-mix(in srgb, var(--color-inverse-text) 8%, transparent)",
          border: "1px solid color-mix(in srgb, var(--color-inverse-text) 16%, transparent)",
          color: "var(--color-inverse-text)",
        }}
      >
        <BrandMark size={38} />
      </div>
    </div>

    <div
      className="text-xl font-extrabold tracking-tight"
      style={{ fontFamily: "var(--font-display)" }}
    >
      PLIXOR
    </div>
    <div
      className="text-[11px] font-medium uppercase tracking-[0.26em] mt-1.5"
      style={{ color: "var(--color-inverse-muted)" }}
    >
      {subtitle}
    </div>
  </div>
);

export default BrandLogo;
