import logoImage from "../../assets/logo.png";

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
  size = "md",
  className = "",
}) => {
  const imageHeight =
    size === "lg"
      ? "h-10"
      : size === "sm"
        ? "h-6"
        : "h-7";

  return (
    <img
      src={logoImage}
      alt="PLIXOR"
      className={`block w-auto max-w-full object-contain ${imageHeight} ${className}`}
    />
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
    <img src={logoImage} alt="PLIXOR" className="mb-5 h-auto w-52 max-w-[70vw]" />
    <div
      className="text-[11px] font-medium uppercase tracking-[0.26em] mt-1.5"
      style={{ color: "var(--color-inverse-muted)" }}
    >
      {subtitle}
    </div>
  </div>
);

export default BrandLogo;
