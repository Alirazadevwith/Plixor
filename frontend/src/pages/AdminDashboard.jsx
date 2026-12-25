import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  GraduationCap,
  BookOpen,
  FileText,
  NotebookPen,
  AlertTriangle,
  CheckCircle2,
  UserPlus,
  Search,
  Trash2,
  Power,
  Cpu,
  Database,
  Sliders,
  RefreshCw,
  ArrowUpRight,
  Layers,
  KeyRound,
  Download,
  BarChart3,
  Lock,
  Rocket,
  Play,
  X,
} from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import ErrorNotice from "../components/ErrorNotice";
import FieldError, { fieldInputStyle, focusFirstInvalid } from "../components/FieldError";
import friendlyError from "../lib/errors";

const cardStyle = {
  background: "var(--plixor-card, #FFFFFF)",
  color: "var(--plixor-card-text, #1A202C)",
  border: "1px solid var(--plixor-card-border, #E2E8F0)",
  borderRadius: 10,
  padding: 20,
};

const inputStyle = {
  width: "100%",
  padding: "8px 12px",
  border: "1px solid var(--plixor-card-border, #E2E8F0)",
  borderRadius: 6,
  fontSize: 13,
  color: "var(--plixor-card-text, #1A202C)",
  background: "var(--plixor-card, #FFFFFF)",
  outline: "none",
};

const labelStyle = {
  display: "block",
  fontSize: 11,
  fontWeight: 600,
  color: "var(--plixor-card-muted, #718096)",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  marginBottom: 5,
};

const primaryBtnStyle = {
  padding: "8px 14px",
  borderRadius: 6,
  border: "none",
  background: "var(--plixor-btn, #4A90E2)",
  color: "var(--plixor-btn-text, #FFFFFF)",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const secondaryBtnStyle = {
  padding: "8px 12px",
  borderRadius: 6,
  border: "1px solid var(--plixor-card-border, #E2E8F0)",
  background: "var(--plixor-card, #FFFFFF)",
  color: "var(--plixor-card-text, #1A202C)",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
};

const ROLE_BADGE = {
  admin: { bg: "#FAF5FF", color: "#6B46C1", border: "#E9D8FD" },
  teacher: { bg: "#EBF4FF", color: "#2B6CB0", border: "#BEE3F8" },
  student: { bg: "#F0FFF4", color: "#276749", border: "#C6F6D5" },
};

const AdminDashboard = () => {
  const { user: currentAdmin } = useApp();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("users");
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [showAddUser, setShowAddUser] = useState(false);

  const [newUser, setNewUser] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "teacher",
  });
  const [userFieldErrors, setUserFieldErrors] = useState({});
  const userRefs = {
    full_name: useRef(null),
    email: useRef(null),
    password: useRef(null),
  };

  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const resetRef = useRef(null);

  const overview = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => (await api.get("/admin/overview")).data,
  });

  const users = useQuery({
    queryKey: ["admin-users", roleFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (roleFilter) params.set("role", roleFilter);
      if (search.trim()) params.set("search", search.trim());
      const qs = params.toString();
      return (await api.get(`/admin/users${qs ? `?${qs}` : ""}`)).data;
    },
  });

  const gradingIssues = useQuery({
    queryKey: ["admin-grading-issues"],
    queryFn: async () => (await api.get("/admin/grading-issues")).data,
  });

  const proctoringLogs = useQuery({
    queryKey: ["admin-proctoring-logs"],
    queryFn: async () => (await api.get("/admin/proctoring-logs")).data,
    enabled: tab === "proctoring",
  });

  const analyticsRows = useQuery({
    queryKey: ["admin-analytics"],
    queryFn: async () => (await api.get("/admin/analytics")).data,
    enabled: tab === "analytics",
  });

  const activity = useQuery({
    queryKey: ["admin-activity"],
    queryFn: async () => (await api.get("/admin/activity")).data,
    enabled: tab === "content",
  });

  const refreshAll = () => {
    overview.refetch();
    users.refetch();
    gradingIssues.refetch();
    if (tab === "proctoring") proctoringLogs.refetch();
    if (tab === "analytics") analyticsRows.refetch();
    if (tab === "content") activity.refetch();
  };

  const createUserMutation = useMutation({
    mutationFn: async (payload) => (await api.post("/admin/users", payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setNewUser({ full_name: "", email: "", password: "", role: "teacher" });
      setUserFieldErrors({});
      setActionError("");
      setActionNotice("User account created.");
      setShowAddUser(false);
    },
    onError: (err) => {
      const msg = friendlyError(err, "User could not be created.");
      if (/email/i.test(msg)) {
        setUserFieldErrors({ email: msg });
        focusFirstInvalid({ email: msg }, userRefs);
      } else {
        setActionError(msg);
      }
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, payload }) =>
      (await api.patch(`/admin/users/${id}`, payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setActionError("");
    },
    onError: (err) => setActionError(friendlyError(err, "User could not be updated.")),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ id, new_password }) => {
      await api.post(`/admin/users/${id}/reset-password`, { new_password });
    },
    onSuccess: () => {
      setResetTarget(null);
      setResetPassword("");
      setResetError("");
      setActionNotice("Password updated.");
    },
    onError: (err) => setResetError(friendlyError(err, "Password could not be reset.")),
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/admin/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setActionError("");
      setActionNotice("User account deleted.");
    },
    onError: (err) => setActionError(friendlyError(err, "User could not be deleted.")),
  });

  const bulkRegradeMutation = useMutation({
    mutationFn: async () => (await api.post("/admin/regrade-failed")).data,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["admin-grading-issues"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setActionError("");
      setActionNotice(
        data.total_scheduled > 0
          ? `Scheduled ${data.total_scheduled} failed submission(s) for re-grading.`
          : "No failed submissions to retry."
      );
    },
    onError: (err) => setActionError(friendlyError(err, "Re-grading could not be started.")),
  });

  const retrySingleMutation = useMutation({
    mutationFn: async ({ kind, id }) =>
      (await api.post(`/admin/grading-issues/${kind}/${id}/retry`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-grading-issues"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setActionError("");
      setActionNotice("Submission queued for re-grading.");
    },
    onError: (err) => setActionError(friendlyError(err, "Submission could not be retried.")),
  });

  const contentActionMutation = useMutation({
    mutationFn: async ({ method, url }) => {
      if (method === "delete") await api.delete(url);
      else await api.post(url);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-activity"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setActionError("");
      setActionNotice("Updated successfully.");
    },
    onError: (err) => setActionError(friendlyError(err, "Action could not be completed.")),
  });

  const handleExportCsv = async () => {
    try {
      const res = await api.get("/admin/analytics/export", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = "plixor-platform-report.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(friendlyError(err, "Report could not be exported."));
    }
  };

  const handleCreateUser = (e) => {
    e.preventDefault();
    setActionError("");
    const nextErrors = {};
    if (!newUser.full_name.trim()) nextErrors.full_name = "Enter full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newUser.email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!newUser.password || newUser.password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setUserFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, userRefs);
      return;
    }
    setUserFieldErrors({});
    createUserMutation.mutate({
      ...newUser,
      full_name: newUser.full_name.trim(),
      email: newUser.email.trim(),
    });
  };

  const handleResetPasswordSubmit = (e) => {
    e.preventDefault();
    if (!resetPassword || resetPassword.length < 6) {
      setResetError("Password must be at least 6 characters.");
      resetRef.current?.focus();
      return;
    }
    resetPasswordMutation.mutate({ id: resetTarget.id, new_password: resetPassword });
  };

  const ov = overview.data;
  const kpis = [
    {
      label: "Total Users",
      value: ov?.users?.total ?? "—",
      sub: ov
        ? `${ov.users.teachers} teachers · ${ov.users.students} students · ${ov.users.admins} admins`
        : "Loading...",
      Icon: Users,
      accent: "var(--plixor-btn, #4A90E2)",
    },
    {
      label: "Sections & Exams",
      value: ov ? `${ov.academic.sections} / ${ov.academic.exams}` : "—",
      sub: ov
        ? `${ov.academic.active_exams} active exams · ${ov.academic.assignments} assignments`
        : "Loading...",
      Icon: BookOpen,
      accent: "#38A169",
    },
    {
      label: "Submissions",
      value: ov?.submissions?.total ?? "—",
      sub: ov
        ? `${ov.submissions.evaluated} evaluated · ${ov.submissions.pending} pending`
        : "Loading...",
      Icon: CheckCircle2,
      accent: "#805AD5",
    },
    {
      label: "Grading Queue",
      value: ov ? ov.submissions.grading_failed + ov.submissions.needs_review : "—",
      sub: ov
        ? `${ov.submissions.grading_failed} failed · ${ov.submissions.needs_review} flagged`
        : "Loading...",
      Icon: AlertTriangle,
      accent: "#D69E2E",
    },
    {
      label: "Proctoring Alerts",
      value: ov?.proctoring_violations ?? "—",
      sub: ov?.system_health
        ? `Warning limit: ${ov.system_health.cheating_warning_limit}`
        : "Loading...",
      Icon: ShieldAlert,
      accent: "#E53E3E",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldCheck size={24} color="var(--plixor-btn, #4A90E2)" />
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Admin Console</h1>
          </div>
          <p style={{ fontSize: 13, color: "var(--plixor-card-muted, #718096)", margin: "4px 0 0" }}>
            Full-access platform governance, user management, proctoring, and grading operations.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={refreshAll} style={secondaryBtnStyle}>
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" onClick={handleExportCsv} style={secondaryBtnStyle}>
            <Download size={14} />
            Export Report
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("users");
              setShowAddUser((v) => !v);
            }}
            style={primaryBtnStyle}
          >
            <UserPlus size={15} />
            Add User
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
          gap: 14,
        }}
      >
        {kpis.map(({ label, value, sub, Icon, accent }) => (
          <div key={label} style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--plixor-card-muted, #718096)" }}>
                {label}
              </span>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "var(--plixor-btn-soft, #EBF4FF)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon size={17} color={accent} />
              </div>
            </div>
            <div style={{ fontSize: 25, fontWeight: 700, marginBottom: 4 }}>{value}</div>
            <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* System Health & Config Strip */}
      {ov && (
        <div
          style={{
            ...cardStyle,
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", fontSize: 13 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Database size={15} color="#38A169" />
              <strong>DB:</strong> {ov.system_health?.database || "connected"}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Cpu size={15} color="var(--plixor-btn, #4A90E2)" />
              <strong>AI:</strong>{" "}
              <span style={{ color: "var(--plixor-card-muted, #718096)" }}>{ov.ai_provider}</span>
            </span>
            {ov.system_health && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  color: "var(--plixor-card-muted, #718096)",
                  fontSize: 12,
                }}
              >
                <Sliders size={14} />
                Upload {ov.system_health.max_upload_mb} MB · PDF {ov.system_health.max_pdf_pages}p · Pass{" "}
                {ov.system_health.pass_mark_percent}% · Min words {ov.system_health.min_submission_words}
              </span>
            )}
          </div>
          {ov.submissions?.grading_failed > 0 && (
            <button
              type="button"
              disabled={bulkRegradeMutation.isPending}
              onClick={() => bulkRegradeMutation.mutate()}
              style={{ ...primaryBtnStyle, padding: "6px 12px", fontSize: 12 }}
            >
              <RefreshCw size={13} />
              {bulkRegradeMutation.isPending
                ? "Scheduling..."
                : `Retry ${ov.submissions.grading_failed} Failed`}
            </button>
          )}
        </div>
      )}

      {actionNotice && (
        <div
          style={{
            ...cardStyle,
            padding: "10px 14px",
            background: "#F0FFF4",
            borderColor: "#C6F6D5",
            color: "#276749",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={15} />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice("")}
            style={{ background: "none", border: "none", color: "#276749", cursor: "pointer" }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {actionError && (
        <ErrorNotice message={actionError} compact onDismiss={() => setActionError("")} />
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[
          { id: "users", label: "User Management", Icon: Users },
          {
            id: "issues",
            label: `Grading Queue (${gradingIssues.data?.length ?? 0})`,
            Icon: AlertTriangle,
          },
          { id: "proctoring", label: "Proctoring & Integrity", Icon: ShieldAlert },
          { id: "analytics", label: "Platform Analytics", Icon: BarChart3 },
          { id: "content", label: "Platform Content", Icon: Layers },
        ].map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: `1px solid ${
                  active
                    ? "var(--plixor-btn, #4A90E2)"
                    : "var(--plixor-card-border, #E2E8F0)"
                }`,
                background: active
                  ? "var(--plixor-btn, #4A90E2)"
                  : "var(--plixor-card, #FFFFFF)",
                color: active
                  ? "var(--plixor-btn-text, #FFFFFF)"
                  : "var(--plixor-card-text, #1A202C)",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
              }}
            >
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Users */}
      {tab === "users" && (
        <div style={cardStyle}>
          {showAddUser && (
            <form
              onSubmit={handleCreateUser}
              noValidate
              style={{
                padding: 16,
                marginBottom: 18,
                borderRadius: 8,
                border: "1px solid var(--plixor-card-border, #E2E8F0)",
                background: "var(--plixor-screen, #F7F8FC)",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>
                Create New Account
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: 12,
                }}
              >
                <div>
                  <label style={labelStyle}>Full Name</label>
                  <input
                    ref={userRefs.full_name}
                    type="text"
                    placeholder="Dr. Sarah Khan"
                    value={newUser.full_name}
                    onChange={(e) => {
                      setNewUser({ ...newUser, full_name: e.target.value });
                      if (userFieldErrors.full_name)
                        setUserFieldErrors((p) => ({ ...p, full_name: undefined }));
                    }}
                    aria-invalid={Boolean(userFieldErrors.full_name)}
                    style={fieldInputStyle(inputStyle, Boolean(userFieldErrors.full_name))}
                  />
                  <FieldError message={userFieldErrors.full_name} />
                </div>
                <div>
                  <label style={labelStyle}>Email</label>
                  <input
                    ref={userRefs.email}
                    type="email"
                    placeholder="sarah@university.edu"
                    value={newUser.email}
                    onChange={(e) => {
                      setNewUser({ ...newUser, email: e.target.value });
                      if (userFieldErrors.email)
                        setUserFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    aria-invalid={Boolean(userFieldErrors.email)}
                    style={fieldInputStyle(inputStyle, Boolean(userFieldErrors.email))}
                  />
                  <FieldError message={userFieldErrors.email} />
                </div>
                <div>
                  <label style={labelStyle}>Password</label>
                  <input
                    ref={userRefs.password}
                    type="password"
                    placeholder="Min 6 characters"
                    value={newUser.password}
                    onChange={(e) => {
                      setNewUser({ ...newUser, password: e.target.value });
                      if (userFieldErrors.password)
                        setUserFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={Boolean(userFieldErrors.password)}
                    style={fieldInputStyle(inputStyle, Boolean(userFieldErrors.password))}
                  />
                  <FieldError message={userFieldErrors.password} />
                </div>
                <div>
                  <label style={labelStyle}>Role</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                    style={{ ...inputStyle, cursor: "pointer" }}
                  >
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                <button type="submit" disabled={createUserMutation.isPending} style={primaryBtnStyle}>
                  {createUserMutation.isPending ? "Creating..." : "Create User"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  style={secondaryBtnStyle}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {resetTarget && (
            <form
              onSubmit={handleResetPasswordSubmit}
              noValidate
              style={{
                padding: 14,
                marginBottom: 16,
                borderRadius: 8,
                border: "1px solid var(--plixor-btn, #4A90E2)",
                background: "var(--plixor-btn-soft, #EBF4FF)",
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ flex: "1 1 220px" }}>
                <label style={labelStyle}>
                  New Password for {resetTarget.full_name}
                </label>
                <input
                  ref={resetRef}
                  type="password"
                  placeholder="Min 6 characters"
                  value={resetPassword}
                  onChange={(e) => {
                    setResetPassword(e.target.value);
                    if (resetError) setResetError("");
                  }}
                  aria-invalid={Boolean(resetError)}
                  style={fieldInputStyle(inputStyle, Boolean(resetError))}
                />
                <FieldError message={resetError} />
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 19 }}>
                <button type="submit" disabled={resetPasswordMutation.isPending} style={primaryBtnStyle}>
                  <KeyRound size={14} />
                  {resetPasswordMutation.isPending ? "Saving..." : "Save Password"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    setResetPassword("");
                    setResetError("");
                  }}
                  style={secondaryBtnStyle}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Filter bar */}
          <div
            style={{
              display: "flex",
              gap: 12,
              marginBottom: 16,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <div style={{ position: "relative", flex: "1 1 240px" }}>
              <Search
                size={15}
                color="var(--plixor-card-muted, #718096)"
                style={{ position: "absolute", left: 10, top: 10 }}
              />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ ...inputStyle, paddingLeft: 32 }}
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ ...inputStyle, width: 170, cursor: "pointer" }}
            >
              <option value="">All Roles</option>
              <option value="admin">Admins</option>
              <option value="teacher">Teachers</option>
              <option value="student">Students</option>
            </select>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr
                  style={{
                    borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                    textAlign: "left",
                    color: "var(--plixor-card-muted, #718096)",
                    fontSize: 11,
                    textTransform: "uppercase",
                  }}
                >
                  <th style={{ padding: "10px 8px" }}>User</th>
                  <th style={{ padding: "10px 8px" }}>Role</th>
                  <th style={{ padding: "10px 8px" }}>Status</th>
                  <th style={{ padding: "10px 8px", textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(users.data || []).map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  const badge = ROLE_BADGE[u.role] || ROLE_BADGE.student;
                  return (
                    <tr
                      key={u.id}
                      style={{ borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)" }}
                    >
                      <td style={{ padding: "10px 8px" }}>
                        <div style={{ fontWeight: 600 }}>
                          {u.full_name}{" "}
                          {isSelf && (
                            <span style={{ fontSize: 11, color: "var(--plixor-btn, #4A90E2)" }}>
                              (You)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                          {u.email}
                        </div>
                      </td>
                      <td style={{ padding: "10px 8px" }}>
                        <select
                          disabled={isSelf || updateUserMutation.isPending}
                          value={u.role}
                          onChange={(e) =>
                            updateUserMutation.mutate({
                              id: u.id,
                              payload: { role: e.target.value },
                            })
                          }
                          style={{
                            padding: "4px 8px",
                            borderRadius: 6,
                            border: `1px solid ${badge.border}`,
                            background: badge.bg,
                            color: badge.color,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: isSelf ? "not-allowed" : "pointer",
                          }}
                        >
                          <option value="student">student</option>
                          <option value="teacher">teacher</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td style={{ padding: "10px 8px" }}>
                        <span
                          style={{
                            padding: "3px 9px",
                            borderRadius: 12,
                            fontSize: 11,
                            fontWeight: 600,
                            background: u.is_active ? "#F0FFF4" : "#FFF5F5",
                            color: u.is_active ? "#276749" : "#C53030",
                          }}
                        >
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ padding: "10px 8px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            title="Reset password"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword("");
                              setResetError("");
                            }}
                            style={{
                              padding: "5px 9px",
                              borderRadius: 6,
                              border: "1px solid var(--plixor-card-border, #E2E8F0)",
                              background: "transparent",
                              color: "var(--plixor-card-text, #1A202C)",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            <KeyRound size={13} />
                            Reset
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || updateUserMutation.isPending}
                            title={u.is_active ? "Deactivate user" : "Activate user"}
                            onClick={() =>
                              updateUserMutation.mutate({
                                id: u.id,
                                payload: { is_active: !u.is_active },
                              })
                            }
                            style={{
                              padding: "5px 9px",
                              borderRadius: 6,
                              border: "1px solid var(--plixor-card-border, #E2E8F0)",
                              background: "transparent",
                              color: u.is_active ? "#D69E2E" : "#38A169",
                              cursor: isSelf ? "not-allowed" : "pointer",
                              opacity: isSelf ? 0.45 : 1,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            <Power size={13} />
                            {u.is_active ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            disabled={isSelf || deleteUserMutation.isPending}
                            title="Delete user"
                            onClick={() => deleteUserMutation.mutate(u.id)}
                            style={{
                              padding: "5px 8px",
                              borderRadius: 6,
                              border: "1px solid #FED7D7",
                              background: "#FFF5F5",
                              color: "#C53030",
                              cursor: isSelf ? "not-allowed" : "pointer",
                              opacity: isSelf ? 0.45 : 1,
                              display: "inline-flex",
                              alignItems: "center",
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Grading Queue */}
      {tab === "issues" && (
        <div style={cardStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 14,
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              Failed & Flagged Grading Queue
            </div>
            <button
              type="button"
              disabled={bulkRegradeMutation.isPending}
              onClick={() => bulkRegradeMutation.mutate()}
              style={{ ...primaryBtnStyle, padding: "6px 12px", fontSize: 12 }}
            >
              <RefreshCw size={13} />
              Retry All Failed
            </button>
          </div>
          {(gradingIssues.data || []).length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--plixor-card-muted, #718096)", fontSize: 13 }}>
              No failed or flagged submissions right now.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {(gradingIssues.data || []).map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid var(--plixor-card-border, #E2E8F0)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: "uppercase",
                          background: item.kind === "exam" ? "#EBF4FF" : "#FAF5FF",
                          color: item.kind === "exam" ? "#2B6CB0" : "#6B46C1",
                        }}
                      >
                        {item.kind}
                      </span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</span>
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 10,
                          fontSize: 11,
                          fontWeight: 600,
                          background: item.status === "grading_failed" ? "#FFF5F5" : "#FFFAF0",
                          color: item.status === "grading_failed" ? "#C53030" : "#C05621",
                        }}
                      >
                        {item.status === "grading_failed" ? "Grading Failed" : "Needs Review"}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                      {item.student_name} ({item.student_email})
                      {item.review_reason ? ` — ${item.review_reason}` : ""}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    {item.status !== "evaluated" && (
                      <button
                        type="button"
                        disabled={retrySingleMutation.isPending}
                        onClick={() =>
                          retrySingleMutation.mutate({ kind: item.kind, id: item.id })
                        }
                        style={{ ...secondaryBtnStyle, padding: "6px 10px", fontSize: 12 }}
                      >
                        <Play size={12} />
                        Retry
                      </button>
                    )}
                    <Link
                      to={item.kind === "exam" ? `/results/${item.id}` : `/assignments/${item.target_id}`}
                      style={{
                        ...primaryBtnStyle,
                        textDecoration: "none",
                        fontSize: 12,
                        padding: "6px 12px",
                      }}
                    >
                      Inspect <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Proctoring & Integrity */}
      {tab === "proctoring" && (
        <div style={cardStyle}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
            Proctoring & Academic Integrity Logs
          </div>
          {(proctoringLogs.data || []).length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--plixor-card-muted, #718096)", fontSize: 13 }}>
              No proctoring violations recorded.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr
                    style={{
                      borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                      textAlign: "left",
                      color: "var(--plixor-card-muted, #718096)",
                      fontSize: 11,
                      textTransform: "uppercase",
                    }}
                  >
                    <th style={{ padding: "8px" }}>Student</th>
                    <th style={{ padding: "8px" }}>Exam</th>
                    <th style={{ padding: "8px" }}>Event</th>
                    <th style={{ padding: "8px" }}>Warnings</th>
                    <th style={{ padding: "8px" }}>Time</th>
                    <th style={{ padding: "8px", textAlign: "right" }}>Submission</th>
                  </tr>
                </thead>
                <tbody>
                  {(proctoringLogs.data || []).map((log) => (
                    <tr key={log.id} style={{ borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)" }}>
                      <td style={{ padding: "8px" }}>
                        <div style={{ fontWeight: 600 }}>{log.student_name}</div>
                        <div style={{ fontSize: 11, color: "var(--plixor-card-muted, #718096)" }}>
                          {log.student_email}
                        </div>
                      </td>
                      <td style={{ padding: "8px", fontWeight: 500 }}>{log.exam_title}</td>
                      <td style={{ padding: "8px" }}>
                        <span style={{ fontWeight: 600, color: "#C53030" }}>{log.event_type}</span>
                        <div style={{ fontSize: 11, color: "var(--plixor-card-muted, #718096)" }}>
                          {log.event_data}
                        </div>
                      </td>
                      <td style={{ padding: "8px" }}>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 10,
                            fontSize: 11,
                            fontWeight: 700,
                            background: "#FFF5F5",
                            color: "#C53030",
                          }}
                        >
                          {log.warning_count}
                        </span>
                      </td>
                      <td style={{ padding: "8px", fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td style={{ padding: "8px", textAlign: "right" }}>
                        <Link
                          to={`/results/${log.submission_id}`}
                          style={{ color: "var(--plixor-btn, #4A90E2)", fontWeight: 600, fontSize: 12 }}
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Platform Analytics */}
      {tab === "analytics" && (
        <div style={cardStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 12,
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              Platform-Wide Exam & Assignment Analytics
            </div>
            <button type="button" onClick={handleExportCsv} style={secondaryBtnStyle}>
              <Download size={14} />
              Export CSV
            </button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr
                  style={{
                    borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                    textAlign: "left",
                    color: "var(--plixor-card-muted, #718096)",
                    fontSize: 11,
                    textTransform: "uppercase",
                  }}
                >
                  <th style={{ padding: "8px" }}>Title</th>
                  <th style={{ padding: "8px" }}>Type</th>
                  <th style={{ padding: "8px" }}>Teacher</th>
                  <th style={{ padding: "8px" }}>Submissions</th>
                  <th style={{ padding: "8px" }}>Avg Score</th>
                  <th style={{ padding: "8px" }}>Pass Rate</th>
                </tr>
              </thead>
              <tbody>
                {(analyticsRows.data || []).map((r) => (
                  <tr key={`${r.kind}-${r.id}`} style={{ borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)" }}>
                    <td style={{ padding: "8px", fontWeight: 600 }}>{r.title}</td>
                    <td style={{ padding: "8px", textTransform: "uppercase", fontSize: 11, fontWeight: 700 }}>
                      {r.kind}
                    </td>
                    <td style={{ padding: "8px", color: "var(--plixor-card-muted, #718096)" }}>
                      {r.teacher_name}
                    </td>
                    <td style={{ padding: "8px" }}>
                      {r.evaluated_count} / {r.submission_count}
                    </td>
                    <td style={{ padding: "8px" }}>
                      {r.avg_score !== null ? `${r.avg_score} / ${r.total_marks} (${r.avg_percent}%)` : "—"}
                    </td>
                    <td style={{ padding: "8px", fontWeight: 600 }}>
                      {r.pass_rate_percent !== null ? `${r.pass_rate_percent}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Platform Content */}
      {tab === "content" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 16,
          }}
        >
          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, marginBottom: 12 }}>
              <GraduationCap size={17} color="var(--plixor-btn, #4A90E2)" />
              Sections ({activity.data?.sections?.length ?? 0})
            </div>
            {(activity.data?.sections || []).map((s) => (
              <div
                key={s.id}
                style={{
                  padding: "10px 0",
                  borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                    {s.department} · {s.semester} · {s.teacher_name}
                  </div>
                </div>
                <button
                  type="button"
                  title="Delete section"
                  onClick={() =>
                    contentActionMutation.mutate({ method: "delete", url: `/sections/${s.id}` })
                  }
                  style={{
                    padding: "4px 6px",
                    borderRadius: 5,
                    border: "1px solid #FED7D7",
                    background: "#FFF5F5",
                    color: "#C53030",
                    cursor: "pointer",
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, marginBottom: 12 }}>
              <FileText size={17} color="#38A169" />
              Exams ({activity.data?.exams?.length ?? 0})
            </div>
            {(activity.data?.exams || []).map((ex) => (
              <div
                key={ex.id}
                style={{
                  padding: "10px 0",
                  borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {ex.title}{" "}
                    <span style={{ fontSize: 11, color: "var(--plixor-card-muted, #718096)" }}>
                      ({ex.status})
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                    {ex.subject} · {ex.total_marks} marks · {ex.teacher_name}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 5 }}>
                  {ex.status === "draft" && (
                    <button
                      type="button"
                      title="Publish exam"
                      onClick={() =>
                        contentActionMutation.mutate({ method: "post", url: `/exams/${ex.id}/publish` })
                      }
                      style={{ ...secondaryBtnStyle, padding: "4px 7px", fontSize: 11 }}
                    >
                      <Rocket size={12} />
                    </button>
                  )}
                  {ex.status === "active" && (
                    <button
                      type="button"
                      title="Force close exam"
                      onClick={() =>
                        contentActionMutation.mutate({ method: "post", url: `/admin/exams/${ex.id}/close` })
                      }
                      style={{ ...secondaryBtnStyle, padding: "4px 7px", fontSize: 11 }}
                    >
                      <Lock size={12} />
                    </button>
                  )}
                  <Link
                    to={`/analytics/${ex.id}`}
                    title="Analytics"
                    style={{ ...secondaryBtnStyle, padding: "4px 7px", fontSize: 11, textDecoration: "none" }}
                  >
                    <BarChart3 size={12} />
                  </Link>
                  <button
                    type="button"
                    title="Delete exam"
                    onClick={() =>
                      contentActionMutation.mutate({ method: "delete", url: `/exams/${ex.id}` })
                    }
                    style={{
                      padding: "4px 6px",
                      borderRadius: 5,
                      border: "1px solid #FED7D7",
                      background: "#FFF5F5",
                      color: "#C53030",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, marginBottom: 12 }}>
              <NotebookPen size={17} color="#805AD5" />
              Assignments ({activity.data?.assignments?.length ?? 0})
            </div>
            {(activity.data?.assignments || []).map((a) => (
              <div
                key={a.id}
                style={{
                  padding: "10px 0",
                  borderBottom: "1px solid var(--plixor-card-border, #E2E8F0)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    <Link to={`/assignments/${a.id}`} style={{ color: "inherit" }}>
                      {a.title}
                    </Link>{" "}
                    <span style={{ fontSize: 11, color: "var(--plixor-card-muted, #718096)" }}>
                      ({a.status})
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--plixor-card-muted, #718096)" }}>
                    {a.total_marks} marks · {a.teacher_name}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 5 }}>
                  {a.status === "draft" && (
                    <button
                      type="button"
                      title="Publish assignment"
                      onClick={() =>
                        contentActionMutation.mutate({ method: "post", url: `/assignments/${a.id}/publish` })
                      }
                      style={{ ...secondaryBtnStyle, padding: "4px 7px", fontSize: 11 }}
                    >
                      <Rocket size={12} />
                    </button>
                  )}
                  {a.status === "active" && (
                    <button
                      type="button"
                      title="Close assignment"
                      onClick={() =>
                        contentActionMutation.mutate({ method: "post", url: `/assignments/${a.id}/close` })
                      }
                      style={{ ...secondaryBtnStyle, padding: "4px 7px", fontSize: 11 }}
                    >
                      <Lock size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Delete assignment"
                    onClick={() =>
                      contentActionMutation.mutate({ method: "delete", url: `/assignments/${a.id}` })
                    }
                    style={{
                      padding: "4px 6px",
                      borderRadius: 5,
                      border: "1px solid #FED7D7",
                      background: "#FFF5F5",
                      color: "#C53030",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
