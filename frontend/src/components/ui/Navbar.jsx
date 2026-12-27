import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";

export const Navbar = ({
  left,
  center,
  right,
  showPaletteButton = true,
  sticky = true,
  className = "",
  background = "var(--color-navbar)",
  foreground = "var(--color-navbar-text)",
  borderColor = "var(--color-navbar-border)",
}) => {
  const { setPaletteOpen } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!sticky) return;
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sticky]);

  return (
    <header
      className={`h-[var(--navbar-height)] border-b px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 transition-shadow duration-200 ${sticky ? "sticky top-0 z-30 backdrop-blur-md" : ""} ${scrolled ? "shadow-[var(--shadow-sm)]" : ""} ${className}`}
      style={{
        background: scrolled
          ? `color-mix(in srgb, ${background} 92%, transparent)`
          : background,
        color: foreground,
        borderColor,
      }}
    >
      <div className="flex items-center gap-3 min-w-0 shrink-0">{left}</div>
      {center && (
        <div className="hidden md:flex items-center justify-center min-w-0 flex-1">{center}</div>
      )}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {showPaletteButton && (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open theme palette"
            title="Customize theme"
            className="h-9 w-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] border cursor-pointer transition-colors hover:opacity-85"
            style={{
              borderColor,
              background: "transparent",
              color: foreground,
            }}
          >
            <Palette size={17} />
          </button>
        )}
        {right}
      </div>
    </header>
  );
};

export default Navbar;
