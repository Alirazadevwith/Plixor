import { useEffect, useRef, useState } from "react";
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
  House,
} from "lucide-react";
import { useApp } from "../hooks/useApp";
import plixorLogo from "../pages/plixor-logo.png";
import api from "../api/api";
import friendlyError from "../lib/errors";

const Layout = () => {
  const { user, logout, isTeacher, isStudent } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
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
      if (profileRef.current && !profileRef.current.contains(event.target)) setProfileOpen(false);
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
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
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
      setPasswordError(friendlyError(error, "Password could not be changed."));
    } finally {
      setPasswordSaving(false);
    }
  };

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + "/");

  const teacherMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
    { path: "/exams", label: "Exams", Icon: FileText },
    { path: "/assignments", label: "Assignments", Icon: NotebookPen },
    { path: "/submissions", label: "Submissions", Icon: ClipboardList },
    { path: "/sections", label: "Students", Icon: Users },
    { path: "/results", label: "Results", Icon: TrendingUp },
  ];

  const studentMenu = [
    { path: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
    { path: "/exams", label: "My Exams", Icon: ClipboardList },
    { path: "/flashcards", label: "Flashcards", Icon: NotebookPen },
    { path: "/assignments", label: "My Assignments", Icon: NotebookPen },
    { path: "/results", label: "My Results", Icon: TrendingUp },
  ];

  const menuItems = isTeacher ? teacherMenu : studentMenu;

  const breadcrumb = () => {
    const path = location.pathname.replace("/", "");
    if (!path || path === "dashboard") return "Dashboard";
    return path.charAt(0).toUpperCase() + path.slice(1).replace(/\//g, " › ");
  };

  return (
    <div style={{ display: "flex", width: "100vw", height: "100vh", overflow: "hidden", fontFamily: "'Inter', sans-serif" }}>

      <aside style={{
        width: 240,
        minWidth: 240,
        background: "#FFFFFF",
        borderRight: "1px solid #E2E8F0",
        display: "flex",
        flexDirection: "column",
        position: "fixed",
        top: 0,
        left: 0,
        bottom: 0,
        height: "100vh",
        overflow: "hidden",
        zIndex: 50,
      }}>
        <div style={{
          height: 65,
          display: "flex",
          alignItems: "center",
          padding: "0 24px",
          borderBottom: "1px solid #E2E8F0",
        }}>
          <Link to="/dashboard" style={{ display: "flex", alignItems: "center", textDecoration: "none" }}>
            <img
              src={plixorLogo}
              alt="PLIXOR"
              style={{ width: 150, height: 48, objectFit: "contain", objectPosition: "left center" }}
            />
          </Link>
        </div>

        <nav style={{ flex: 1, padding: "18px 12px", display: "flex", flexDirection: "column", gap: 3 }}>
          <div style={{ padding: "0 12px", marginBottom: 8, color: "#718096", fontSize: 10, fontWeight: 800, letterSpacing: "0.08em" }}>
            WORKSPACE
          </div>
          {menuItems.map((item) => {
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 6,
                  textDecoration: "none",
                  fontSize: 14,
                  fontWeight: active ? 600 : 500,
                  color: active ? "#2C5F8A" : "#718096",
                  background: active ? "#EEF5FF" : "transparent",
                  borderLeft: active ? "3px solid #4A90E2" : "3px solid transparent",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  if (!active) {
                    e.currentTarget.style.background = "#F7FAFC";
                    e.currentTarget.style.color = "#1A202C";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!active) {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "#718096";
                  }
                }}
              >
                <item.Icon size={18} strokeWidth={2} style={{ flexShrink: 0 }} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div style={{
          padding: "16px 16px 20px",
          borderTop: "1px solid #E2E8F0",
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 12,
          }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              background: "rgba(74, 144, 226, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
              fontWeight: 700,
              color: "#4A90E2",
            }}>
              {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{
                fontSize: 13,
                fontWeight: 600,
                color: "#1A202C",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}>
                {user?.full_name}
              </div>
              <div style={{
                fontSize: 11,
                color: "#718096",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                fontWeight: 600,
              }}>
                {user?.role}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            style={{
              width: "100%",
              padding: "8px 12px",
              borderRadius: 6,
              border: "1px solid #E2E8F0",
              background: "#FFFFFF",
              color: "#718096",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(229, 62, 62, 0.1)";
              e.currentTarget.style.borderColor = "rgba(229, 62, 62, 0.3)";
              e.currentTarget.style.color = "#E53E3E";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "#FFFFFF";
              e.currentTarget.style.borderColor = "#E2E8F0";
              e.currentTarget.style.color = "#718096";
            }}
          >
            <LogOut size={16} strokeWidth={2} />
            Sign Out
          </button>
        </div>
      </aside>

      <div style={{ flex: 1, height: "100vh", marginLeft: 240, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
        <header style={{
          height: 65,
          background: "#FFFFFF",
          borderBottom: "1px solid #E2E8F0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 32px",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Link
              to="/dashboard"
              aria-label="Go to dashboard"
              title="Dashboard"
              style={{ display: "inline-flex", alignItems: "center", color: "#718096" }}
            >
              <House size={16} strokeWidth={2} />
            </Link>
            <span style={{ fontSize: 14, color: "#718096" }}>/</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: "#1A202C" }}>{breadcrumb()}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{
              padding: "4px 12px",
              borderRadius: 12,
              fontSize: 11,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              background: isTeacher ? "#EBF4FF" : "#F0FFF4",
              color: isTeacher ? "#4A90E2" : "#38A169",
            }}>
              {user?.role}
            </span>
            <div ref={profileRef} style={{ position: "relative" }}>
              <button
                type="button"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: "1px solid #DCE6F2",
                  background: "#EBF4FF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 13,
                  fontWeight: 700,
                  color: "#4A90E2",
                  cursor: "pointer",
                }}
              >
                {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
              </button>
              {profileOpen && (
                <div style={{
                  position: "absolute",
                  top: 40,
                  right: 0,
                  width: 170,
                  border: "1px solid #E2E8F0",
                  borderRadius: 8,
                  background: "#FFFFFF",
                  boxShadow: "0 10px 24px rgba(26,32,44,0.12)",
                  padding: 6,
                  zIndex: 80,
                }}>
                  <div style={{ padding: "8px 10px", borderBottom: "1px solid #EDF2F7", marginBottom: 4 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#1A202C", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {user?.full_name}
                    </div>
                    <div style={{ marginTop: 2, fontSize: 10, color: "#718096", textTransform: "uppercase", fontWeight: 600 }}>
                      {user?.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setPasswordError("");
                      setPasswordModalOpen(true);
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      border: 0,
                      borderRadius: 5,
                      background: "transparent",
                      color: "#4A5568",
                      cursor: "pointer",
                      padding: "9px 10px",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <KeyRound size={15} />
                    Change password
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      border: 0,
                      borderRadius: 5,
                      background: "transparent",
                      color: "#C53030",
                      cursor: "pointer",
                      padding: "9px 10px",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <LogOut size={15} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {passwordModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change password"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPasswordModalOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 120,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
              background: "rgba(26,32,44,0.48)",
            }}
          >
            <form
              onSubmit={handlePasswordChange}
              style={{
                width: "min(420px, 100%)",
                background: "#FFFFFF",
                borderRadius: 10,
                border: "1px solid #E2E8F0",
                boxShadow: "0 24px 60px rgba(26,32,44,0.24)",
                padding: 24,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 18, color: "#1A202C" }}>Change password</h2>
              <p style={{ margin: "6px 0 18px", fontSize: 13, color: "#718096" }}>Enter the temporary password, then choose a new password.</p>

              {[
                { label: "Current password", value: currentPassword, setValue: setCurrentPassword },
                { label: "New password", value: newPassword, setValue: setNewPassword },
                { label: "Confirm new password", value: confirmPassword, setValue: setConfirmPassword },
              ].map((field) => (
                <label key={field.label} style={{ display: "block", marginBottom: 12 }}>
                  <span style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 600, color: "#4A5568" }}>{field.label}</span>
                  <input
                    type="password"
                    value={field.value}
                    onChange={(event) => field.setValue(event.target.value)}
                    required
                    style={{ width: "100%", height: 38, border: "1px solid #E2E8F0", borderRadius: 6, padding: "8px 10px", fontSize: 13, color: "#1A202C" }}
                  />
                </label>
              ))}

              {passwordError && <div style={{ marginBottom: 12, fontSize: 12, color: "#C53030" }}>{passwordError}</div>}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button type="button" onClick={() => setPasswordModalOpen(false)} style={{ border: "1px solid #E2E8F0", borderRadius: 6, background: "#FFFFFF", color: "#4A5568", padding: "8px 12px", fontSize: 13, cursor: "pointer" }}>Cancel</button>
                <button type="submit" disabled={passwordSaving} style={{ border: 0, borderRadius: 6, background: "#4A90E2", color: "#FFFFFF", padding: "8px 12px", fontSize: 13, fontWeight: 600, cursor: passwordSaving ? "wait" : "pointer" }}>{passwordSaving ? "Saving..." : "Change password"}</button>
              </div>
            </form>
          </div>
        )}

        <main style={{
          flex: 1,
          minHeight: 0,
          padding: "24px 32px",
          background: "#F7F8FC",
          overflowY: "auto",
        }}>
          <div style={{
            width: "100%",
            maxWidth: location.pathname.startsWith("/results") ? 1220 : 860,
            margin: "0 auto",
            transition: "max-width 0.2s",
          }}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
