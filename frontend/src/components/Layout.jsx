import { Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  FileText,
  TrendingUp,
  ClipboardList,
  NotebookPen,
  LogOut,
  KeyRound,
  Menu,
  ShieldCheck,
  Layers,
  ChevronDown,
  UserRound,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import { useTheme } from "../hooks/useTheme";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { Avatar, Button, FormField, Input, LoadingState, Modal, Navbar, Sidebar } from "./ui";
import ErrorNotice from "./ErrorNotice";

const Layout = () => {
  const { user, avatarUrl, logout, isTeacher, isAdmin } = useApp();
  const { isNavbarDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const closeProfile = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", closeProfile);
    return () => document.removeEventListener("mousedown", closeProfile);
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordError("");
    if (newPassword.length < 6) {
      setPasswordError("Use at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords don't match.");
      return;
    }

    setPasswordSaving(true);
    try {
      await api.put("/auth/me", {
        current_password: currentPassword,
        password: newPassword,
      });
      setPasswordModalOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setPasswordError(friendlyError(error, "Couldn't update password."));
    } finally {
      setPasswordSaving(false);
    }
  };

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(path + "/");

  const teacherMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
    { path: "/exams", label: "Exams", Icon: FileText },
    { path: "/assignments", label: "Assignments", Icon: NotebookPen },
    { path: "/submissions", label: "Submissions", Icon: ClipboardList },
    { path: "/sections", label: "Sections", Icon: Users },
    { path: "/results", label: "Results", Icon: TrendingUp },
  ];

  const studentMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
    { path: "/exams", label: "My Exams", Icon: ClipboardList },
    { path: "/assignments", label: "My Assignments", Icon: NotebookPen },
    { path: "/flashcards", label: "Flashcards", Icon: Layers },
    { path: "/results", label: "My Results", Icon: TrendingUp },
  ];

  const adminMenu = [
    { path: "/admin", label: "Admin Console", Icon: ShieldCheck },
    { path: "/exams", label: "Exams", Icon: FileText },
    { path: "/assignments", label: "Assignments", Icon: NotebookPen },
    { path: "/sections", label: "Sections", Icon: Users },
    { path: "/submissions", label: "Submissions", Icon: ClipboardList },
    { path: "/results", label: "Results", Icon: TrendingUp },
  ];

  const menuItems = isAdmin ? adminMenu : isTeacher ? teacherMenu : studentMenu;

  const wideRoute =
    location.pathname.startsWith("/results") ||
    location.pathname.startsWith("/submissions") ||
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/analytics") ||
    location.pathname.startsWith("/exams");

  const activeTabLabel = (() => {
    const matched = menuItems.find((item) => isActive(item.path));
    if (matched) return matched.label.replace(/^My\s+/i, "");
    const clean = location.pathname.replace(/^\//, "").split("/")[0];
    if (!clean || clean === "dashboard") return "Dashboard";
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  })();

  return (
    <div className="min-h-screen flex bg-transparent">
      <Sidebar
        homePath={isAdmin ? "/admin" : "/dashboard"}
        sectionLabel={isAdmin ? "Administration" : "Workspace"}
        items={menuItems}
        activeCheck={isActive}
        user={user}
        avatarUrl={avatarUrl}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 lg:pl-[var(--sidebar-width)] flex flex-col min-h-screen">
        <Navbar
          left={
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-[var(--radius-sm)] border cursor-pointer transition-opacity hover:opacity-80 shrink-0"
                style={{
                  borderColor: "var(--color-navbar-border)",
                  color: "var(--color-navbar-text)",
                }}
              >
                <Menu size={18} />
              </button>
              <span
                className="inline-flex items-center h-9 px-5 rounded-[var(--radius-full)] border text-[12px] font-bold uppercase tracking-[0.08em] whitespace-nowrap select-none"
                style={{
                  borderColor: isNavbarDark
                    ? "color-mix(in srgb, var(--color-navbar-text) 32%, transparent)"
                    : "var(--color-border-strong)",
                  background: "transparent",
                  color: "var(--color-navbar-text)",
                }}
              >
                {activeTabLabel}
              </span>
            </div>
          }
          right={
            <div className="flex items-center gap-2.5">
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  aria-label="Open profile menu"
                  aria-expanded={profileOpen}
                  onClick={() => setProfileOpen((open) => !open)}
                  className="h-10 pl-1.5 pr-3 rounded-[var(--radius-full)] border flex items-center gap-2.5 cursor-pointer transition-all duration-150 hover:opacity-90"
                  style={{
                    borderColor: isNavbarDark
                      ? "color-mix(in srgb, var(--color-navbar-text) 20%, transparent)"
                      : "var(--color-navbar-border)",
                    background: isNavbarDark
                      ? "color-mix(in srgb, var(--color-navbar-text) 10%, transparent)"
                      : "var(--color-surface-subtle)",
                    color: "var(--color-navbar-text)",
                  }}
                >
                  <Avatar src={avatarUrl} name={user?.full_name} size="sm" />
                  <span className="hidden sm:inline text-sm font-semibold max-w-[140px] truncate">
                    {user?.full_name}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`transition-transform duration-200 opacity-75 ${
                      profileOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {profileOpen && (
                  <div className="absolute top-12 right-0 w-60 bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-lg)] overflow-hidden z-50 animate-fade-in">
                    <div className="px-4 py-3.5 border-b border-[var(--color-border)] flex items-center gap-3">
                      <Avatar src={avatarUrl} name={user?.full_name} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--color-text)] truncate">
                          {user?.full_name}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] capitalize mt-0.5 truncate">
                          {user?.role}
                        </div>
                      </div>
                    </div>

                    <div className="p-1.5 flex flex-col gap-0.5">
                      <Link
                        to="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)] transition-colors"
                      >
                        <UserRound size={16} className="text-[var(--color-text-muted)] shrink-0" />
                        Your Profile
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setPasswordError("");
                          setPasswordModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer bg-transparent border-0 text-left"
                      >
                        <KeyRound size={16} className="text-[var(--color-text-muted)] shrink-0" />
                        Change password
                      </button>
                    </div>

                    <div className="p-2 border-t border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="btn-fx btn-fx-primary w-full h-9 px-3 rounded-[var(--radius-sm)] border border-transparent bg-[var(--color-primary)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary-hover)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-[var(--shadow-xs)]"
                      >
                        <LogOut size={15} strokeWidth={2.2} />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          <div
            className={`w-full mx-auto transition-all ${wideRoute ? "max-w-7xl" : "max-w-5xl"}`}
          >
            <Suspense fallback={<LoadingState label="Loading..." />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <Modal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        title="Change password"
        subtitle="Enter your current password, then choose a new one."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPasswordModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="plixor-password-form"
              loading={passwordSaving}
            >
              Update password
            </Button>
          </>
        }
      >
        <form
          id="plixor-password-form"
          onSubmit={handlePasswordChange}
          className="space-y-4"
        >
          <FormField label="Current password" htmlFor="current-password">
            <Input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </FormField>
          <FormField label="New password" htmlFor="new-password">
            <Input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              placeholder="At least 6 characters"
            />
          </FormField>
          <FormField label="Confirm new password" htmlFor="confirm-password">
            <Input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          </FormField>
          {passwordError && <ErrorNotice message={passwordError} compact />}
        </form>
      </Modal>
    </div>
  );
};

export default Layout;
