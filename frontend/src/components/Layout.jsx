import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  Bell,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import { useTheme } from "../hooks/useTheme";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { Avatar, Button, FormField, Input, LoadingState, Modal, Navbar, Sidebar } from "./ui";
import ErrorNotice from "./ErrorNotice";

const Layout = () => {
  const { user, avatarUrl, logout, isTeacher, isAdmin } = useApp();
  const { appChromeStyle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const profileRef = useRef(null);
  const notificationRef = useRef(null);

  const { data: evaluationQueue = [] } = useQuery({
    queryKey: ["teacher-evaluation-queue"],
    queryFn: async () => {
      const [examResponse, assignmentResponse] = await Promise.all([
        api.get("/submissions/queue"),
        api.get("/assignments/evaluation/queue"),
      ]);
      const examPending = (examResponse.data || []).filter((row) =>
        row.status === "submitted" || row.status === "grading_failed"
      );
      const assignmentPending = (assignmentResponse.data || []).filter((row) =>
        row.status === "submitted" || row.status === "grading_failed"
      );
      return [...examPending, ...assignmentPending];
    },
    enabled: isTeacher || isAdmin,
    refetchInterval: 15000,
  });

  useEffect(() => {
    const closeProfile = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setNotificationOpen(false);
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

  const isActive = useCallback(
    (path) =>
      location.pathname === path || location.pathname.startsWith(path + "/"),
    [location.pathname]
  );

  const teacherMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard, section: "Overview" },
    { path: "/exams", label: "Examinations", Icon: FileText, section: "Assessments" },
    { path: "/assignments", label: "Assignments", Icon: NotebookPen, section: "Assessments" },
    { path: "/submissions", label: "Evaluation Queue", Icon: ClipboardList, section: "Assessments" },
    { path: "/sections", label: "Sections & Roster", Icon: Users, section: "Classes" },
    { path: "/results", label: "Results", Icon: TrendingUp, section: "Classes" },
  ];

  const studentMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard, section: "Overview" },
    { path: "/exams", label: "My Exams", Icon: ClipboardList, section: "Coursework" },
    { path: "/assignments", label: "My Assignments", Icon: NotebookPen, section: "Coursework" },
    { path: "/flashcards", label: "Flashcards", Icon: BookOpen, section: "Coursework" },
    { path: "/results", label: "My Results", Icon: TrendingUp, section: "Performance" },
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
    location.pathname.startsWith("/dashboard") ||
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
    <div className="flex bg-transparent" style={appChromeStyle}>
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

      <div className="flex-1 min-w-0 lg:pl-[var(--sidebar-width)] flex flex-col">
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
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 min-w-0 text-[13px]">
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="text-[var(--color-navbar-muted)] hover:text-[var(--color-navbar-text)] transition-colors cursor-pointer"
                >
                  Workspace
                </button>
                <span className="text-[var(--color-navbar-muted)]">/</span>
                <span className="truncate font-semibold text-[var(--color-navbar-text)]">{activeTabLabel}</span>
              </nav>
            </div>
          }
          right={
            <div className="flex items-center gap-1.5">
              {(isTeacher || isAdmin) && (
                <div ref={notificationRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationOpen((open) => !open);
                      setProfileOpen(false);
                    }}
                    aria-label="Notifications"
                    aria-expanded={notificationOpen}
                    className="relative h-9 w-9 rounded-lg inline-flex items-center justify-center text-[var(--color-navbar-muted)] hover:text-[var(--color-navbar-text)] hover:bg-[var(--color-sidebar-hover)] transition-colors cursor-pointer"
                  >
                    <Bell size={17} />
                    {evaluationQueue.length > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D13C3C] ring-2 ring-[var(--color-navbar)]" />
                    )}
                  </button>

                  {notificationOpen && (
                    <div className="absolute right-0 mt-2 w-72 bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] overflow-hidden z-50">
                      <div className="px-4 py-3 border-b border-[var(--color-border)]">
                        <p className="text-[13px] font-semibold text-[var(--color-text)]">Notifications</p>
                      </div>
                      {evaluationQueue.length > 0 ? (
                        <div className="p-3">
                          <button
                            type="button"
                            onClick={() => {
                              setNotificationOpen(false);
                              navigate("/submissions");
                            }}
                            className="w-full text-left p-2.5 rounded-lg hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer"
                          >
                            <p className="text-[13px] font-medium text-[var(--color-text)]">
                              {evaluationQueue.length} {evaluationQueue.length === 1 ? "submission needs" : "submissions need"} review
                            </p>
                            <p className="text-[12px] text-[var(--color-primary)] font-medium mt-1">
                              Open Evaluation Queue -&gt;
                            </p>
                          </button>
                        </div>
                      ) : (
                        <div className="px-4 py-7 text-center">
                          <CheckCircle2 className="w-5 h-5 text-[var(--color-primary)] mx-auto mb-2" />
                          <p className="text-[13px] font-medium text-[var(--color-text)]">All caught up</p>
                          <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">No pending items right now.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  aria-label="Open profile menu"
                  aria-expanded={profileOpen}
                  onClick={() => setProfileOpen((open) => !open)}
                  className="h-10 pl-1.5 pr-3 rounded-[var(--radius-full)] border flex items-center gap-2.5 cursor-pointer transition-all duration-150 hover:opacity-90"
                  style={{
                    borderColor: "var(--color-navbar-border)",
                    background: "var(--color-card)",
                    color: "var(--color-text)",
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
                  <div className="absolute top-12 right-0 w-60 bg-[var(--color-card)] border border-[var(--color-border)] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.12)] overflow-hidden z-50 animate-fade-in">
                    <div className="px-4 py-3 border-b border-[var(--color-border)]">
                      <p className="text-[13px] font-semibold text-[var(--color-text)] truncate">
                        {user?.full_name}
                      </p>
                      <p className="text-[12px] text-[var(--color-text-secondary)] truncate mt-0.5">
                        {user?.email}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] capitalize truncate mt-0.5">
                        {user?.role}
                      </p>
                    </div>

                    <div className="p-1.5">
                      <Link
                        to="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)] transition-colors"
                      >
                        <UserRound size={16} className="text-[var(--color-text-secondary)] shrink-0" />
                        <span>Your profile</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setPasswordError("");
                          setPasswordModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] transition-colors cursor-pointer bg-transparent border-0 text-left"
                      >
                        <KeyRound size={16} className="shrink-0" />
                        <span>Change password</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)] transition-colors cursor-pointer bg-transparent border-0 text-left"
                      >
                        <LogOut size={16} className="shrink-0" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          }
        />

        <main className="flex-1 p-3 sm:p-6 lg:p-8 min-w-0 pb-3 sm:pb-6 lg:pb-8 lg:pb-5">
          <div
            className={`w-full mx-auto transition-all ${wideRoute ? "max-w-7xl" : "max-w-5xl"}`}
          >
            <Suspense fallback={<LoadingState label="Loading..." />}>
              <div key={location.pathname} className="animate-fade-in">
                <Outlet />
              </div>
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
