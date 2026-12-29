import { useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { PRESET_THEMES, useTheme } from "../hooks/useTheme";
import { Button } from "./ui";

const COLOR_FIELDS = [
  { key: "button", label: "Button color" },
  { key: "navbar", label: "Navbar color" },
  { key: "sidebar", label: "Sidebar color" },
  { key: "card", label: "Card color" },
  { key: "text", label: "Text color" },
  { key: "background", label: "Background color" },
];

const MAX_BG_IMAGE_BYTES = 2 * 1024 * 1024;

export const ThemePalettePanel = () => {
  const {
    theme,
    paletteOpen,
    setPaletteOpen,
    updateTheme,
    applyPreset,
    setBgImage,
    setBgOverlayOpacity,
    resetTheme,
  } = useTheme();
  const fileRef = useRef(null);
  const [imageError, setImageError] = useState("");

  useEffect(() => {
    if (!paletteOpen) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen, setPaletteOpen]);

  if (!paletteOpen) return null;

  const handleImageUpload = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > MAX_BG_IMAGE_BYTES) {
      setImageError("Please choose an image smaller than 2 MB so your theme saves reliably.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageError("");
        setBgImage(reader.result);
      }
    };
    reader.onerror = () => {
      setImageError("We could not read that image. Please try another file.");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Theme palette"
    >
      <div
        className="fixed inset-0 backdrop-blur-[2px]"
        style={{ background: "var(--color-backdrop)" }}
        onClick={() => setPaletteOpen(false)}
      />
      <div className="relative z-10 w-full max-w-[360px] h-full bg-[var(--color-card)] text-[var(--color-text)] border-l border-[var(--color-border)] shadow-[var(--shadow-lg)] flex flex-col animate-slide-in-right">
        <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Theme Palette
            </h2>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5 mb-0">
              Changes apply instantly and save automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPaletteOpen(false)}
            aria-label="Close theme palette"
            className="h-9 w-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
              Preset Themes
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {PRESET_THEMES.map((preset) => {
                const active = theme.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`w-full p-3 rounded-[var(--radius-md)] border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      active
                        ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)]"
                        : "border-[var(--color-border)] bg-[var(--color-card)] hover:border-[var(--color-border-strong)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--color-text)] truncate">
                        {preset.name}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] truncate">
                        {preset.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {[preset.colors.background, preset.colors.appSidebar || preset.colors.sidebar, preset.colors.button].map(
                        (swatch, idx) => (
                          <span
                            key={idx}
                            className="w-4 h-4 rounded-[var(--radius-full)] border border-[var(--color-border-strong)]"
                            style={{ backgroundColor: swatch }}
                          />
                        )
                      )}
                      {active && <Check size={15} className="ml-1 text-[var(--color-primary)]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
              Custom Colors
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {COLOR_FIELDS.map(({ key, label }) => (
                <label
                  key={key}
                  className="p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex items-center gap-2.5 cursor-pointer hover:border-[var(--color-border-strong)] transition-colors"
                >
                  <input
                    type="color"
                    value={(key === "navbar" && theme.appNavbar) || (key === "sidebar" && theme.appSidebar) || theme[key]}
                    onChange={(e) => updateTheme({ [key]: e.target.value })}
                    className="w-8 h-8 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-transparent p-0 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--color-text)] truncate">
                      {label}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--color-text-muted)] uppercase">
                      {(key === "navbar" && theme.appNavbar) || (key === "sidebar" && theme.appSidebar) || theme[key]}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
              Background Image
            </h3>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            {theme.bgImage ? (
              <div className="space-y-3">
                <div className="relative h-28 rounded-[var(--radius-md)] overflow-hidden border border-[var(--color-border)]">
                  <img
                    src={theme.bgImage}
                    alt="Selected background preview"
                    className="w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: "var(--bg-overlay-color)",
                      opacity: theme.bgOverlayOpacity,
                    }}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[var(--color-text-secondary)]">
                      Readability overlay
                    </span>
                    <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
                      {Math.round(theme.bgOverlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.9"
                    step="0.05"
                    value={theme.bgOverlayOpacity}
                    onChange={(e) => setBgOverlayOpacity(parseFloat(e.target.value))}
                    className="w-full accent-[var(--color-primary)] cursor-pointer"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={14} />
                    Change image
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setImageError("");
                      setBgImage("");
                    }}
                    aria-label="Remove background image"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full p-5 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] hover:border-[var(--color-primary)] transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
              >
                <div className="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
                  <ImageIcon size={18} />
                </div>
                <div className="text-sm font-semibold text-[var(--color-text)]">
                  Upload background image
                </div>
                <div className="text-xs text-[var(--color-text-muted)]">
                  PNG, JPG, or WebP up to 2 MB
                </div>
              </button>
            )}
            {imageError && (
              <div
                role="alert"
                className="mt-2 text-xs text-[var(--color-danger)] leading-snug"
              >
                {imageError}
              </div>
            )}
          </section>
        </div>

        <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex items-center gap-2.5 shrink-0">
          <Button variant="secondary" fullWidth onClick={resetTheme}>
            <RotateCcw size={14} />
            Reset to default
          </Button>
          <Button onClick={() => setPaletteOpen(false)}>Done</Button>
        </div>
      </div>
    </div>
  );
};

export default ThemePalettePanel;
