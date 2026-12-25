export const DEFAULT_AVATAR_URL =
  "/assets/aistudio/London_at_Sunset__Thames_and_Big_Ben_574016ba.png";

const SIZE_MAP = {
  xs: "w-7 h-7 text-xs",
  sm: "w-8 h-8 text-xs",
  md: "w-9 h-9 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-20 h-20 sm:w-24 sm:h-24 text-2xl sm:text-3xl",
};

export const Avatar = ({
  src,
  name = "",
  size = "md",
  className = "",
}) => {
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;
  const isDefault = !src;
  const imageSrc = src || DEFAULT_AVATAR_URL;

  return (
    <div
      className={`${sizeClass} rounded-[var(--radius-full)] overflow-hidden flex items-center justify-center font-bold shrink-0 border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] select-none ${className}`}
    >
      <img
        src={imageSrc}
        alt={name ? `${name}'s profile photo` : "Profile photo"}
        className={`w-full h-full object-cover block ${isDefault ? "object-[76%_50%]" : "object-center"}`}
      />
    </div>
  );
};

export default Avatar;
