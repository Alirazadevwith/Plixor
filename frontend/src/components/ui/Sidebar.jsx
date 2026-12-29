import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

export const Sidebar = ({
  homePath = "/dashboard",
  sectionLabel = "Workspace",
  items = [],
  activeCheck,
  user,
  avatarUrl,
  onLogout,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const navRef = useRef(null);
  const itemRefs = useRef({});
  const [activeIndicator, setActiveIndicator] = useState({ top: 0, height: 0, opacity: 0 });

  useEffect(() => {
    const updateIndicator = () => {
      const activeItem = items.find((item) => activeCheck(item.path));
      const activeElement = activeItem ? itemRefs.current[activeItem.path] : null;
      const navElement = navRef.current;
      if (!activeElement || !navElement) {
        setActiveIndicator((current) => ({ ...current, opacity: 0 }));
        return;
      }

      const navRect = navElement.getBoundingClientRect();
      const itemRect = activeElement.getBoundingClientRect();
      setActiveIndicator({
        top: itemRect.top - navRect.top + navElement.scrollTop + 8,
        height: itemRect.height - 16,
        opacity: 1,
      });
    };

    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(updateIndicator);
    });
    navRef.current?.addEventListener("scroll", updateIndicator);
    window.addEventListener("resize", updateIndicator);

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      navRef.current?.removeEventListener("scroll", updateIndicator);
      window.removeEventListener("resize", updateIndicator);
    };
  }, [items, activeCheck]);

  const groupedItems = items.reduce((groups, item) => {
    const title = item.section || sectionLabel;
    const existing = groups.find((group) => group.title === title);
    if (existing) existing.items.push(item);
    else groups.push({ title, items: [item] });
    return groups;
  }, []);

  const content = (
    <div
      className="h-full flex flex-col border-r"
      style={{
        background: "var(--color-sidebar)",
        color: "var(--color-sidebar-text)",
        borderColor: "var(--color-sidebar-border)",
      }}
    >
      <div
        className="h-[var(--navbar-height)] px-5 flex items-center justify-between border-b shrink-0"
        style={{ borderColor: "var(--color-sidebar-border)" }}
      >
        <Link
          to={homePath}
          onClick={onCloseMobile}
          className="flex items-center shrink-0 transition-opacity hover:opacity-90"
          aria-label="PLIXOR home"
          style={{ color: "var(--color-sidebar-text)" }}
        >
          <BrandLogo size="md" typed />
        </Link>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] cursor-pointer transition-colors"
            style={{ color: "var(--color-sidebar-muted)" }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav
        ref={navRef}
        aria-label="Sidebar navigation"
        className="relative flex-1 overflow-y-auto px-3 py-5 flex flex-col gap-5"
      >
        {groupedItems.map((group) => (
          <div key={group.title}>
            <div
              className="px-3 mb-2 text-[11px] font-semibold tracking-[0.06em] uppercase"
              style={{ color: "var(--color-sidebar-muted)" }}
            >
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = activeCheck(item.path);
                return (
                  <Link
                    ref={(element) => {
                      itemRefs.current[item.path] = element;
                    }}
                    key={item.path}
                    to={item.path}
                    onClick={onCloseMobile}
                    aria-current={active ? "page" : undefined}
                    className="relative flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-sm)] text-[13.5px] whitespace-nowrap transition-[background-color,color,font-weight] duration-300 ease-out"
                    style={{
                      fontWeight: active ? 700 : 500,
                      background: active ? "var(--color-sidebar-active-bg)" : "transparent",
                      color: active ? "var(--color-sidebar-active-text)" : "var(--color-sidebar-text)",
                    }}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.background = "var(--color-sidebar-hover)";
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <item.Icon size={17} strokeWidth={active ? 2.3 : 1.9} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 w-[3px] rounded-full bg-[var(--color-sidebar-active-text)] transition-[top,height,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={activeIndicator}
        />
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed top-0 left-0 bottom-0 w-[var(--sidebar-width)] z-40">
        {content}
      </aside>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[90] flex justify-end">
          <div
            className="fixed inset-0 backdrop-blur-[2px] animate-fade-in"
            style={{ background: "var(--color-backdrop)" }}
            onClick={onCloseMobile}
          />
          <aside className="relative w-[272px] max-w-[85vw] h-[100dvh] z-10 animate-slide-in-right shadow-[var(--shadow-lg)] transition-transform duration-300 ease-out">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};

export default Sidebar;
