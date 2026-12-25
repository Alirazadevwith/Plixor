import { Link } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { Avatar } from "./Avatar";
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
        aria-label="Sidebar navigation"
        className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-1.5"
      >
        <div
          className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--color-sidebar-muted)" }}
        >
          {sectionLabel}
        </div>
        {items.map((item) => {
          const active = activeCheck(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={onCloseMobile}
              aria-current={active ? "page" : undefined}
              className="flex items-center gap-3 px-4 py-2.5 rounded-[var(--radius-full)] border text-sm whitespace-nowrap transition-all duration-150"
              style={{
                fontWeight: active ? 700 : 500,
                background: active ? "var(--color-sidebar-active-bg)" : "transparent",
                borderColor: active ? "var(--color-sidebar-active-border)" : "transparent",
                color: active ? "var(--color-sidebar-active-text)" : "var(--color-sidebar-text)",
                boxShadow: active ? "var(--shadow-xs)" : "none",
              }}
              onMouseEnter={(e) => {
                if (!active) e.currentTarget.style.background = "var(--color-sidebar-hover)";
              }}
              onMouseLeave={(e) => {
                if (!active) e.currentTarget.style.background = "transparent";
              }}
            >
              <item.Icon size={18} strokeWidth={active ? 2.3 : 1.9} className="shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div
        className="p-4 border-t shrink-0"
        style={{ borderColor: "var(--color-sidebar-border)" }}
      >
        <Link
          to="/profile"
          onClick={onCloseMobile}
          className="flex items-center gap-3 mb-3 p-1.5 rounded-[var(--radius-md)] transition-colors"
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "var(--color-sidebar-hover)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
          }}
        >
          <Avatar src={avatarUrl} name={user?.full_name} size="md" />
          <div className="min-w-0 flex-1">
            <div
              className="text-sm font-semibold truncate"
              style={{ color: "var(--color-sidebar-text)" }}
            >
              {user?.full_name}
            </div>
            <div
              className="text-xs capitalize truncate"
              style={{ color: "var(--color-sidebar-muted)" }}
            >
              {user?.role}
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className="btn-fx btn-fx-primary w-full h-9 px-3 rounded-[var(--radius-sm)] border border-transparent text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer bg-[var(--color-primary)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary-hover)] shadow-[var(--shadow-xs)]"
        >
          <LogOut size={14} strokeWidth={2.2} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed top-0 left-0 bottom-0 w-[var(--sidebar-width)] z-40">
        {content}
      </aside>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[90] flex">
          <div
            className="fixed inset-0 backdrop-blur-[2px]"
            style={{ background: "var(--color-backdrop)" }}
            onClick={onCloseMobile}
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full z-10 animate-slide-in-left shadow-[var(--shadow-lg)]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};

export default Sidebar;
