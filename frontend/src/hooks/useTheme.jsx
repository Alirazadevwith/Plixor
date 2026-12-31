import { createContext, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "plixor-theme-v4";
const PREVIOUS_STORAGE_KEYS = ["plixor-theme-v3", "plixor-theme-v2"];
const OLD_DEFAULT_PRESETS = ["plixor-default", "royal-indigo"];

export const DEFAULT_THEME = {
  presetId: "emerald-campus",
  appNavbar: "",
  appSidebar: "",
  button: "#0F766E",
  navbar: "#FFFFFF",
  sidebar: "#F0F7F4",
  card: "#FFFFFF",
  text: "#0F2922",
  background: "#F4F9F7",
  bgImage: "",
  bgOverlayOpacity: 0.45,
};

export const PRESET_THEMES = [
  {
    id: "plixor-default",
    name: "Plixor Default",
    description: "Light workspace with indigo accents",
    colors: {
      button: "#1C366F",
      navbar: "#251E59",
      sidebar: "#251E59",
      card: "#FFFFFF",
      text: "#221F1D",
      background: "#F5FFFC",
      appNavbar: "#FAF9F6",
      appSidebar: "#FFFFFF",
    },
  },
  {
    id: "royal-indigo",
    name: "Royal Indigo",
    description: "Deep indigo chrome & crisp mint canvas",
    colors: {
      button: "#1C366F",
      navbar: "#251E59",
      sidebar: "#251E59",
      card: "#FFFFFF",
      text: "#221F1D",
      background: "#F5FFFC",
    },
  },
  {
    id: "emerald-campus",
    name: "Emerald Campus",
    description: "Fresh academic calm",
    colors: {
      button: "#0F766E",
      navbar: "#FFFFFF",
      sidebar: "#F0F7F4",
      card: "#FFFFFF",
      text: "#0F2922",
      background: "#F4F9F7",
    },
  },
  {
    id: "obsidian-night",
    name: "Obsidian Night",
    description: "Refined dark mode",
    colors: {
      button: "#3B82F6",
      navbar: "#111827",
      sidebar: "#0B1120",
      card: "#1E293B",
      text: "#F1F5F9",
      background: "#0F172A",
    },
  },
  {
    id: "warm-sand",
    name: "Warm Sand",
    description: "Editorial stone & charcoal",
    colors: {
      button: "#B45309",
      navbar: "#FAF8F5",
      sidebar: "#1C1917",
      card: "#FFFFFF",
      text: "#1C1917",
      background: "#F5F2EC",
    },
  },
  {
    id: "nordic-navy",
    name: "Nordic Navy",
    description: "Deep navy sidebar & crisp white",
    colors: {
      button: "#0284C7",
      navbar: "#FFFFFF",
      sidebar: "#0F253E",
      card: "#FFFFFF",
      text: "#0F172A",
      background: "#F1F5F9",
    },
  },
];

function hexToRgb(hex) {
  if (typeof hex !== "string") return { r: 255, g: 255, b: 255 };
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 255, g: 255, b: 255 };
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isDarkColor(hex) {
  return relativeLuminance(hex) < 0.36;
}

function adjustHex(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r + amount);
  const ng = clamp(g + amount);
  const nb = clamp(b + amount);
  return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
}

function readStored(key) {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

function loadSavedTheme() {
  try {
    let parsed = readStored(STORAGE_KEY);
    if (!parsed) {
      const previous = PREVIOUS_STORAGE_KEYS.map(readStored).find(Boolean);
      if (previous && OLD_DEFAULT_PRESETS.includes(previous.presetId)) {
        parsed = { bgImage: previous.bgImage, bgOverlayOpacity: previous.bgOverlayOpacity };
      } else {
        parsed = previous;
      }
    }
    if (!parsed) return DEFAULT_THEME;
    return {
      ...DEFAULT_THEME,
      ...parsed,
      bgOverlayOpacity:
        typeof parsed.bgOverlayOpacity === "number"
          ? Math.max(0, Math.min(0.9, parsed.bgOverlayOpacity))
          : DEFAULT_THEME.bgOverlayOpacity,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

function chromeVariables(navbar, sidebar, button) {
  const darkNavbar = isDarkColor(navbar);
  const darkSidebar = isDarkColor(sidebar);
  return {
    "--color-navbar": navbar,
    "--color-navbar-text": darkNavbar ? "#F8FAFC" : "#0F172A",
    "--color-navbar-muted": darkNavbar ? "rgba(226, 232, 240, 0.72)" : "#64748B",
    "--color-navbar-border": darkNavbar
      ? "rgba(255, 255, 255, 0.10)"
      : "color-mix(in srgb, var(--color-navbar) 86%, #0F172A)",
    "--color-sidebar": sidebar,
    "--color-sidebar-text": darkSidebar ? "#F8FAFC" : "#0F172A",
    "--color-sidebar-muted": darkSidebar ? "rgba(226, 232, 240, 0.68)" : "#64748B",
    "--color-sidebar-border": darkSidebar
      ? "rgba(255, 255, 255, 0.10)"
      : "color-mix(in srgb, var(--color-sidebar) 86%, #0F172A)",
    "--color-sidebar-hover": darkSidebar
      ? "rgba(255, 255, 255, 0.09)"
      : "rgba(15, 23, 42, 0.05)",
    "--color-sidebar-active-bg": darkSidebar
      ? "rgba(255, 255, 255, 0.16)"
      : `color-mix(in srgb, ${button} 13%, transparent)`,
    "--color-sidebar-active-border": darkSidebar
      ? "rgba(255, 255, 255, 0.22)"
      : `color-mix(in srgb, ${button} 30%, transparent)`,
    "--color-sidebar-active-text": darkSidebar
      ? "#FFFFFF"
      : isDarkColor(button)
        ? button
        : "#0F172A",
  };
}

function applyThemeToRoot(theme) {
  const root = document.documentElement;
  const darkCard = isDarkColor(theme.card);
  const darkNavbar = isDarkColor(theme.navbar);
  const darkSidebar = isDarkColor(theme.sidebar);
  const darkButton = isDarkColor(theme.button);
  const darkBg = isDarkColor(theme.background);

  const primaryHover = darkButton
    ? adjustHex(theme.button, 22)
    : adjustHex(theme.button, -22);

  root.style.setProperty("--color-bg", theme.background);
  root.style.setProperty("--color-card", theme.card);
  root.style.setProperty("--color-primary", theme.button);
  root.style.setProperty("--color-primary-hover", primaryHover);
  root.style.setProperty("--color-primary-text", darkButton ? "#FFFFFF" : "#0F172A");
  root.style.setProperty("--color-text", theme.text);

  root.style.setProperty(
    "--color-text-secondary",
    darkCard ? "rgba(241, 245, 249, 0.80)" : "color-mix(in srgb, var(--color-text) 72%, #64748B)"
  );
  root.style.setProperty(
    "--color-text-muted",
    darkCard ? "rgba(203, 213, 225, 0.72)" : "color-mix(in srgb, var(--color-text) 52%, #94A3B8)"
  );
  root.style.setProperty(
    "--color-surface-subtle",
    darkCard ? "rgba(255, 255, 255, 0.05)" : "color-mix(in srgb, var(--color-card) 94%, #0F172A)"
  );
  root.style.setProperty(
    "--color-border",
    darkCard ? "rgba(255, 255, 255, 0.12)" : "color-mix(in srgb, var(--color-card) 86%, #0F172A)"
  );
  root.style.setProperty(
    "--color-border-strong",
    darkCard ? "rgba(255, 255, 255, 0.22)" : "color-mix(in srgb, var(--color-card) 74%, #0F172A)"
  );
  root.style.setProperty(
    "--color-input-bg",
    darkCard ? "rgba(15, 23, 42, 0.55)" : theme.card
  );

  Object.entries(chromeVariables(theme.navbar, theme.sidebar, theme.button)).forEach(
    ([name, value]) => root.style.setProperty(name, value)
  );

  root.style.setProperty(
    "--color-success",
    darkCard ? "#4ADE80" : "#15803D"
  );
  root.style.setProperty(
    "--color-warning",
    darkCard ? "#FBBF24" : "#B45309"
  );
  root.style.setProperty(
    "--color-danger",
    darkCard ? "#F87171" : "#B91C1C"
  );
  root.style.setProperty(
    "--color-info",
    darkCard ? "#38BDF8" : "#0369A1"
  );

  root.style.setProperty(
    "--bg-image",
    theme.bgImage ? `url("${theme.bgImage}")` : "none"
  );
  root.style.setProperty(
    "--bg-overlay-color",
    darkBg ? "#020617" : "#F8FAFC"
  );
  root.style.setProperty(
    "--bg-overlay-opacity",
    theme.bgImage ? String(theme.bgOverlayOpacity) : "0"
  );

  root.style.colorScheme = darkCard ? "dark" : "light";
  root.dataset.themeMode = darkCard ? "dark" : "light";
  root.dataset.navbarDark = darkNavbar ? "true" : "false";
  root.dataset.sidebarDark = darkSidebar ? "true" : "false";
}

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(loadSavedTheme);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    applyThemeToRoot(theme);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
    } catch {
      return;
    }
  }, [theme]);

  const updateTheme = (patch) => {
    setTheme((prev) => ({
      ...prev,
      ...patch,
      ...(patch.navbar !== undefined && { appNavbar: "" }),
      ...(patch.sidebar !== undefined && { appSidebar: "" }),
      presetId: patch.presetId !== undefined ? patch.presetId : "custom",
    }));
  };

  const applyPreset = (presetId) => {
    const preset = PRESET_THEMES.find((p) => p.id === presetId);
    if (!preset) return;
    setTheme((prev) => ({
      ...prev,
      appNavbar: "",
      appSidebar: "",
      ...preset.colors,
      presetId: preset.id,
    }));
  };

  const setBgImage = (dataUrl) => {
    setTheme((prev) => ({
      ...prev,
      bgImage: dataUrl || "",
    }));
  };

  const setBgOverlayOpacity = (opacity) => {
    setTheme((prev) => ({
      ...prev,
      bgOverlayOpacity: Math.max(0, Math.min(0.9, Number(opacity))),
    }));
  };

  const resetTheme = () => {
    setTheme(DEFAULT_THEME);
    try {
      localStorage.removeItem(STORAGE_KEY);
      PREVIOUS_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {
      return;
    }
  };

  const value = useMemo(
    () => ({
      theme,
      paletteOpen,
      setPaletteOpen,
      updateTheme,
      applyPreset,
      setBgImage,
      setBgOverlayOpacity,
      resetTheme,
      appChromeStyle: chromeVariables(
        theme.appNavbar || theme.navbar,
        theme.appSidebar || theme.sidebar,
        theme.button
      ),
      isNavbarDark: isDarkColor(theme.navbar),
      isSidebarDark: isDarkColor(theme.sidebar),
      isCardDark: isDarkColor(theme.card),
    }),
    [theme, paletteOpen]
  );

  return (
    <ThemeContext.Provider value={value}>
      <div className="app-bg-layer" aria-hidden="true" />
      <div className="app-bg-overlay" aria-hidden="true" />
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
};
