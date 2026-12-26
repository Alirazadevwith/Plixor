import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  NotebookPen,
  Play,
  Power,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import friendlyError from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  ListState,
  FormField,
  Input,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const ROLE_TONE = {
  admin: "info",
  teacher: "primary",
  student: "success",
};

const KPI_TONE_STYLES = {
  primary: "bg-[var(--color-primary-soft)] text-[var(--color-primary)]",
  success: "bg-[var(--color-success-soft)] text-[var(--color-success)]",
  accent: "bg-[var(--color-accent-alt-soft)] text-[var(--color-accent-alt)]",
  warning: "bg-[var(--color-warning-soft)] text-[var(--color-warning)]",
  danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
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
    mutationFn: async (payload) =>
      (await api.post("/admin/users", payload)).data,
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
    onError: (err) =>
      setActionError(friendlyError(err, "User could not be updated.")),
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
    onError: (err) =>
      setResetError(friendlyError(err, "Password could not be reset.")),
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
    onError: (err) =>
      setActionError(friendlyError(err, "User could not be deleted.")),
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
    onError: (err) =>
      setActionError(friendlyError(err, "Re-grading could not be started.")),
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
    onError: (err) =>
      setActionError(friendlyError(err, "Submission could not be retried.")),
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
    onError: (err) =>
      setActionError(friendlyError(err, "Action could not be completed.")),
  });

  const handleExportCsv = async () => {
    try {
      const res = await api.get("/admin/analytics/export", {
        responseType: "blob",
      });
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
    resetPasswordMutation.mutate({
      id: resetTarget.id,
      new_password: resetPassword,
    });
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
      tone: "primary",
    },
    {
      label: "Sections & Exams",
      value: ov ? `${ov.academic.sections} / ${ov.academic.exams}` : "—",
      sub: ov
        ? `${ov.academic.active_exams} active exams · ${ov.academic.assignments} assignments`
        : "Loading...",
      Icon: BookOpen,
      tone: "success",
    },
    {
      label: "Submissions",
      value: ov?.submissions?.total ?? "—",
      sub: ov
        ? `${ov.submissions.evaluated} evaluated · ${ov.submissions.pending} pending`
        : "Loading...",
      Icon: CheckCircle2,
      tone: "accent",
    },
    {
      label: "Grading Queue",
      value: ov
        ? ov.submissions.grading_failed + ov.submissions.needs_review
        : "—",
      sub: ov
        ? `${ov.submissions.grading_failed} failed · ${ov.submissions.needs_review} flagged`
        : "Loading...",
      Icon: AlertTriangle,
      tone: "warning",
    },
    {
      label: "Proctoring Alerts",
      value: ov?.proctoring_violations ?? "—",
      sub: ov?.system_health
        ? `Warning limit: ${ov.system_health.cheating_warning_limit}`
        : "Loading...",
      Icon: ShieldAlert,
      tone: "danger",
    },
  ];

  const tabs = [
    { id: "users", label: "User Management", Icon: Users },
    {
      id: "issues",
      label: `Grading Queue (${gradingIssues.data?.length ?? 0})`,
      Icon: AlertTriangle,
    },
    { id: "proctoring", label: "Proctoring & Integrity", Icon: ShieldAlert },
    { id: "analytics", label: "Platform Analytics", Icon: BarChart3 },
    { id: "content", label: "Platform Content", Icon: Layers },
  ];

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <h1
              className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Admin Console
            </h1>
          </div>
          <p className="text-sm text-[var(--color-text-muted)] mt-1.5 mb-0">
            Platform governance, user management, proctoring, and grading
            operations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={refreshAll}>
            <RefreshCw size={14} />
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download size={14} />
            Export Report
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setTab("users");
              setShowAddUser((v) => !v);
            }}
          >
            <UserPlus size={15} />
            Add User
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map(({ label, value, sub, Icon, tone }) => (
          <Card key={label} padding="sm" className="p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                {label}
              </span>
              <div
                className={`w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 ${
                  KPI_TONE_STYLES[tone] || KPI_TONE_STYLES.primary
                }`}
              >
                <Icon size={16} />
              </div>
            </div>
            <div
              className="text-2xl font-bold text-[var(--color-text)] tabular-nums"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {value}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)] leading-snug">
              {sub}
            </div>
          </Card>
        ))}
      </div>

      {ov && (
        <Card
          padding="sm"
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--color-text)]">
            <span className="inline-flex items-center gap-1.5">
              <Database size={14} className="text-[var(--color-success)]" />
              <strong className="font-semibold">Database:</strong>{" "}
              <span className="text-[var(--color-text-secondary)]">
                {ov.system_health?.database || "connected"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cpu size={14} className="text-[var(--color-primary)]" />
              <strong className="font-semibold">AI:</strong>{" "}
              <span className="text-[var(--color-text-secondary)]">
                {ov.ai_provider}
              </span>
            </span>
            {ov.system_health && (
              <span className="inline-flex items-center gap-1.5 text-[var(--color-text-muted)] tabular-nums">
                <Sliders size={13} />
                Upload {ov.system_health.max_upload_mb} MB · PDF{" "}
                {ov.system_health.max_pdf_pages}p · Pass{" "}
                {ov.system_health.pass_mark_percent}% · Min words{" "}
                {ov.system_health.min_submission_words}
              </span>
            )}
          </div>
          {ov.submissions?.grading_failed > 0 && (
            <Button
              size="sm"
              loading={bulkRegradeMutation.isPending}
              onClick={() => bulkRegradeMutation.mutate()}
            >
              <RefreshCw size={13} />
              {bulkRegradeMutation.isPending
                ? "Scheduling..."
                : `Retry ${ov.submissions.grading_failed} Failed`}
            </Button>
          )}
        </Card>
      )}

      {actionNotice && (
        <ErrorNotice
          tone="success"
          message={actionNotice}
          compact
          onDismiss={() => setActionNotice("")}
        />
      )}

      {actionError && (
        <ErrorNotice
          message={actionError}
          compact
          onDismiss={() => setActionError("")}
        />
      )}

      <div className="flex items-center gap-1.5 p-1 rounded-[var(--radius-md)] bg-[var(--color-card)] border border-[var(--color-border)] overflow-x-auto w-full sm:w-fit">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-[var(--radius-sm)] text-xs sm:text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-all cursor-pointer border-0 ${
                active
                  ? "bg-[var(--color-primary)] text-[var(--color-primary-text)] shadow-[var(--shadow-xs)]"
                  : "bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]"
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          );
        })}
      </div>

      {tab === "users" && (
        <Card className="flex flex-col gap-5">
          {showAddUser && (
            <form
              onSubmit={handleCreateUser}
              noValidate
              className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-col gap-4"
            >
              <div className="text-sm font-bold text-[var(--color-text)]">
                Create New Account
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                <FormField label="Full Name" error={userFieldErrors.full_name}>
                  <Input
                    ref={userRefs.full_name}
                    type="text"
                    placeholder="Dr. Sarah Khan"
                    value={newUser.full_name}
                    onChange={(e) => {
                      setNewUser({ ...newUser, full_name: e.target.value });
                      if (userFieldErrors.full_name) {
                        setUserFieldErrors((p) => ({
                          ...p,
                          full_name: undefined,
                        }));
                      }
                    }}
                    error={Boolean(userFieldErrors.full_name)}
                    aria-invalid={Boolean(userFieldErrors.full_name)}
                  />
                </FormField>
                <FormField label="Email" error={userFieldErrors.email}>
                  <Input
                    ref={userRefs.email}
                    type="email"
                    placeholder="sarah@university.edu"
                    value={newUser.email}
                    onChange={(e) => {
                      setNewUser({ ...newUser, email: e.target.value });
                      if (userFieldErrors.email) {
                        setUserFieldErrors((p) => ({
                          ...p,
                          email: undefined,
                        }));
                      }
                    }}
                    error={Boolean(userFieldErrors.email)}
                    aria-invalid={Boolean(userFieldErrors.email)}
                  />
                </FormField>
                <FormField label="Password" error={userFieldErrors.password}>
                  <Input
                    ref={userRefs.password}
                    type="password"
                    placeholder="Min 6 characters"
                    value={newUser.password}
                    onChange={(e) => {
                      setNewUser({ ...newUser, password: e.target.value });
                      if (userFieldErrors.password) {
                        setUserFieldErrors((p) => ({
                          ...p,
                          password: undefined,
                        }));
                      }
                    }}
                    error={Boolean(userFieldErrors.password)}
                    aria-invalid={Boolean(userFieldErrors.password)}
                  />
                </FormField>
                <FormField label="Role">
                  <Select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({ ...newUser, role: e.target.value })
                    }
                  >
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </Select>
                </FormField>
              </div>
              <div className="flex items-center gap-2.5">
                <Button
                  type="submit"
                  size="sm"
                  loading={createUserMutation.isPending}
                >
                  {createUserMutation.isPending ? "Creating..." : "Create User"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAddUser(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {resetTarget && (
            <form
              onSubmit={handleResetPasswordSubmit}
              noValidate
              className="p-4 rounded-[var(--radius-md)] border border-[var(--color-primary-border)] bg-[var(--color-primary-soft)] flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="flex-1 min-w-[200px]">
                <FormField
                  label={`New Password for ${resetTarget.full_name}`}
                  error={resetError}
                >
                  <Input
                    ref={resetRef}
                    type="password"
                    placeholder="Min 6 characters"
                    value={resetPassword}
                    onChange={(e) => {
                      setResetPassword(e.target.value);
                      if (resetError) setResetError("");
                    }}
                    error={Boolean(resetError)}
                    aria-invalid={Boolean(resetError)}
                  />
                </FormField>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="submit"
                  size="sm"
                  loading={resetPasswordMutation.isPending}
                >
                  <KeyRound size={14} />
                  {resetPasswordMutation.isPending
                    ? "Saving..."
                    : "Save Password"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setResetTarget(null);
                    setResetPassword("");
                    setResetError("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <Input
                type="text"
                placeholder="Search by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="sm:w-44"
            >
              <option value="">All Roles</option>
              <option value="admin">Admins</option>
              <option value="teacher">Teachers</option>
              <option value="student">Students</option>
            </Select>
          </div>

          <ListState
            query={users}
            preset="adminUsers"
            bare
            onAction={() => {
              setSearch("");
              setRoleFilter("");
            }}
          >
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>User</TableHeader>
                  <TableHeader>Role</TableHeader>
                  <TableHeader>Status</TableHeader>
                  <TableHeader align="right">Actions</TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {(users.data || []).map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  const roleTone = ROLE_TONE[u.role] || "neutral";
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="font-semibold text-[var(--color-text)]">
                          {u.full_name}{" "}
                          {isSelf && (
                            <span className="text-xs font-medium text-[var(--color-primary)]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {u.email}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Select
                            disabled={isSelf || updateUserMutation.isPending}
                            value={u.role}
                            onChange={(e) =>
                              updateUserMutation.mutate({
                                id: u.id,
                                payload: { role: e.target.value },
                              })
                            }
                            className="h-8 py-1 px-2.5 text-xs font-semibold w-auto"
                          >
                            <option value="student">student</option>
                            <option value="teacher">teacher</option>
                            <option value="admin">admin</option>
                          </Select>
                          <Badge tone={roleTone} className="hidden sm:inline-flex capitalize">
                            {u.role}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge tone={u.is_active ? "success" : "danger"}>
                          {u.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell align="right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            title="Reset password"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword("");
                              setResetError("");
                            }}
                          >
                            <KeyRound size={13} />
                            Reset
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isSelf || updateUserMutation.isPending}
                            title={
                              u.is_active ? "Deactivate user" : "Activate user"
                            }
                            onClick={() =>
                              updateUserMutation.mutate({
                                id: u.id,
                                payload: { is_active: !u.is_active },
                              })
                            }
                            className={
                              u.is_active
                                ? "text-[var(--color-warning)]"
                                : "text-[var(--color-success)]"
                            }
                          >
                            <Power size={13} />
                            {u.is_active ? "Disable" : "Enable"}
                          </Button>
                          <Button
                            variant="danger"
                            size="icon"
                            className="h-8 w-8"
                            disabled={isSelf || deleteUserMutation.isPending}
                            title="Delete user"
                            aria-label={`Delete ${u.full_name}`}
                            onClick={() => deleteUserMutation.mutate(u.id)}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ListState>
        </Card>
      )}

      {tab === "issues" && (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Failed & Flagged Grading Queue
            </h2>
            <Button
              size="sm"
              loading={bulkRegradeMutation.isPending}
              onClick={() => bulkRegradeMutation.mutate()}
            >
              <RefreshCw size={13} />
              Retry All Failed
            </Button>
          </div>
          <ListState query={gradingIssues} preset="gradingQueue" bare>
            <div className="flex flex-col gap-3">
              {(gradingIssues.data || []).map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <Badge
                        tone={item.kind === "exam" ? "primary" : "info"}
                        className="uppercase"
                      >
                        {item.kind}
                      </Badge>
                      <span className="font-semibold text-sm text-[var(--color-text)]">
                        {item.title}
                      </span>
                      <Badge
                        tone={
                          item.status === "grading_failed"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {item.status === "grading_failed"
                          ? "Grading Failed"
                          : "Needs Review"}
                      </Badge>
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {item.student_name} ({item.student_email})
                      {item.review_reason ? ` — ${item.review_reason}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.status !== "evaluated" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={retrySingleMutation.isPending}
                        onClick={() =>
                          retrySingleMutation.mutate({
                            kind: item.kind,
                            id: item.id,
                          })
                        }
                      >
                        <Play size={12} />
                        Retry
                      </Button>
                    )}
                    <Link
                      to={
                        item.kind === "exam"
                          ? `/results/${item.id}`
                          : `/assignments/${item.target_id}`
                      }
                    >
                      <Button size="sm">
                        Inspect
                        <ArrowUpRight size={14} />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </ListState>
        </Card>
      )}

      {tab === "proctoring" && (
        <Card className="flex flex-col gap-4">
          <h2
            className="text-base font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Proctoring & Academic Integrity Logs
          </h2>
          <ListState query={proctoringLogs} preset="violations" bare>
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>Student</TableHeader>
                  <TableHeader>Exam</TableHeader>
                  <TableHeader>Event</TableHeader>
                  <TableHeader>Warnings</TableHeader>
                  <TableHeader>Time</TableHeader>
                  <TableHeader align="right">Submission</TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {(proctoringLogs.data || []).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="font-semibold">{log.student_name}</div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {log.student_email}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {log.exam_title}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-bold text-[var(--color-danger)]">
                        {log.event_type}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {log.event_data}
                      </div>
                    </TableCell>
                    <TableCell numeric>
                      <Badge tone="danger">{log.warning_count}</Badge>
                    </TableCell>
                    <TableCell
                      numeric
                      className="text-xs text-[var(--color-text-muted)] whitespace-nowrap"
                    >
                      {new Date(log.timestamp).toLocaleString()}
                    </TableCell>
                    <TableCell align="right">
                      <Link
                        to={`/results/${log.submission_id}`}
                        className="text-xs font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        View →
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ListState>
        </Card>
      )}

      {tab === "analytics" && (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Platform-Wide Exam & Assignment Analytics
            </h2>
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download size={14} />
              Export CSV
            </Button>
          </div>
          <ListState
            query={analyticsRows}
            preset="platformAnalytics"
            bare
          >
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>Title</TableHeader>
                  <TableHeader>Type</TableHeader>
                  <TableHeader>Teacher</TableHeader>
                  <TableHeader>Submissions</TableHeader>
                  <TableHeader>Avg Score</TableHeader>
                  <TableHeader>Pass Rate</TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {(analyticsRows.data || []).map((r) => (
                  <TableRow key={`${r.kind}-${r.id}`}>
                    <TableCell className="font-semibold">{r.title}</TableCell>
                    <TableCell>
                      <Badge tone={r.kind === "exam" ? "primary" : "info"} className="uppercase">
                        {r.kind}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {r.teacher_name}
                    </TableCell>
                    <TableCell numeric>
                      {r.evaluated_count} / {r.submission_count}
                    </TableCell>
                    <TableCell numeric>
                      {r.avg_score !== null
                        ? `${r.avg_score} / ${r.total_marks} (${r.avg_percent}%)`
                        : "—"}
                    </TableCell>
                    <TableCell numeric className="font-semibold">
                      {r.pass_rate_percent !== null
                        ? `${r.pass_rate_percent}%`
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ListState>
        </Card>
      )}

      {tab === "content" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="flex flex-col gap-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
              <GraduationCap
                size={17}
                className="text-[var(--color-primary)]"
              />
              <span>Sections ({activity.data?.sections?.length ?? 0})</span>
            </div>
            <ListState
              query={{ ...activity, data: activity.data?.sections }}
              preset="platformSections"
              bare
            >
              <div className="divide-y divide-[var(--color-border)]">
                {(activity.data?.sections || []).map((s) => (
                  <div
                    key={s.id}
                    className="py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[var(--color-text)] truncate">
                        {s.name}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] truncate">
                        {s.department} · {s.semester} · {s.teacher_name}
                      </div>
                    </div>
                    <Button
                      variant="danger"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title="Delete section"
                      aria-label={`Delete section ${s.name}`}
                      onClick={() =>
                        contentActionMutation.mutate({
                          method: "delete",
                          url: `/sections/${s.id}`,
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                ))}
              </div>
            </ListState>
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
              <FileText size={17} className="text-[var(--color-success)]" />
              <span>Exams ({activity.data?.exams?.length ?? 0})</span>
            </div>
            <ListState
              query={{ ...activity, data: activity.data?.exams }}
              preset="platformExams"
              bare
            >
              <div className="divide-y divide-[var(--color-border)]">
                {(activity.data?.exams || []).map((ex) => (
                  <div
                    key={ex.id}
                    className="py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm text-[var(--color-text)] truncate">
                          {ex.title}
                        </span>
                        <Badge tone="neutral">{ex.status}</Badge>
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] truncate mt-0.5 tabular-nums">
                        {ex.subject} · {ex.total_marks} marks · {ex.teacher_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ex.status === "draft" && (
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8"
                          title="Publish exam"
                          aria-label={`Publish ${ex.title}`}
                          onClick={() =>
                            contentActionMutation.mutate({
                              method: "post",
                              url: `/exams/${ex.id}/publish`,
                            })
                          }
                        >
                          <Rocket size={13} />
                        </Button>
                      )}
                      {ex.status === "active" && (
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8"
                          title="Force close exam"
                          aria-label={`Force close ${ex.title}`}
                          onClick={() =>
                            contentActionMutation.mutate({
                              method: "post",
                              url: `/admin/exams/${ex.id}/close`,
                            })
                          }
                        >
                          <Lock size={13} />
                        </Button>
                      )}
                      <Link to={`/analytics/${ex.id}`} title="Analytics">
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`View analytics for ${ex.title}`}
                        >
                          <BarChart3 size={13} />
                        </Button>
                      </Link>
                      <Button
                        variant="danger"
                        size="icon"
                        className="h-8 w-8"
                        title="Delete exam"
                        aria-label={`Delete exam ${ex.title}`}
                        onClick={() =>
                          contentActionMutation.mutate({
                            method: "delete",
                            url: `/exams/${ex.id}`,
                          })
                        }
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ListState>
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center gap-2 font-bold text-sm text-[var(--color-text)] pb-2 border-b border-[var(--color-border)]">
              <NotebookPen
                size={17}
                className="text-[var(--color-accent-alt)]"
              />
              <span>
                Assignments ({activity.data?.assignments?.length ?? 0})
              </span>
            </div>
            <ListState
              query={{ ...activity, data: activity.data?.assignments }}
              preset="platformAssignments"
              bare
            >
              <div className="divide-y divide-[var(--color-border)]">
                {(activity.data?.assignments || []).map((a) => (
                  <div
                    key={a.id}
                    className="py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/assignments/${a.id}`}
                          className="font-semibold text-sm text-[var(--color-text)] hover:text-[var(--color-primary)] truncate"
                        >
                          {a.title}
                        </Link>
                        <Badge tone="neutral">{a.status}</Badge>
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)] truncate mt-0.5 tabular-nums">
                        {a.total_marks} marks · {a.teacher_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {a.status === "draft" && (
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8"
                          title="Publish assignment"
                          aria-label={`Publish ${a.title}`}
                          onClick={() =>
                            contentActionMutation.mutate({
                              method: "post",
                              url: `/assignments/${a.id}/publish`,
                            })
                          }
                        >
                          <Rocket size={13} />
                        </Button>
                      )}
                      {a.status === "active" && (
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-8 w-8"
                          title="Close assignment"
                          aria-label={`Close ${a.title}`}
                          onClick={() =>
                            contentActionMutation.mutate({
                              method: "post",
                              url: `/assignments/${a.id}/close`,
                            })
                          }
                        >
                          <Lock size={13} />
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size="icon"
                        className="h-8 w-8"
                        title="Delete assignment"
                        aria-label={`Delete assignment ${a.title}`}
                        onClick={() =>
                          contentActionMutation.mutate({
                            method: "delete",
                            url: `/assignments/${a.id}`,
                          })
                        }
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ListState>
          </Card>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
