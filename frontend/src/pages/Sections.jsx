import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Calendar,
  Eye,
  EyeOff,
  FolderOpen,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Search,
  ArrowLeft,
  Download,
  X,
  UserPlus,
  Copy,
  Check,
  KeyRound,
} from "lucide-react";
import api from "../api/api";
import ErrorNotice from "../components/ErrorNotice";
import { focusFirstInvalid } from "../components/FieldError";
import friendlyError from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  SkeletonGrid,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const Sections = () => {
  const queryClient = useQueryClient();
  const [showStudentsModal, setShowStudentsModal] = useState(null);
  const [studentError, setStudentError] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSection, setNewSection] = useState({
    name: "",
    department: "",
    subject: "",
    semester: "",
  });
  const [newStudent, setNewStudent] = useState({
    email: "",
    password: "",
    fullName: "",
    rollNumber: "",
    department: "",
    semester: "",
  });
  const [csvFile, setCsvFile] = useState(null);
  const [importStatus, setImportStatus] = useState("");
  const [importHasErrors, setImportHasErrors] = useState(false);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState({});
  const [rosterQuery, setRosterQuery] = useState("");
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [copiedPasswordId, setCopiedPasswordId] = useState(null);
  const [sectionError, setSectionError] = useState("");
  const [sectionFieldErrors, setSectionFieldErrors] = useState({});
  const [studentFieldErrors, setStudentFieldErrors] = useState({});

  const sectionRefs = {
    name: useRef(null),
    department: useRef(null),
    subject: useRef(null),
    semester: useRef(null),
  };

  const studentRefs = {
    fullName: useRef(null),
    email: useRef(null),
    password: useRef(null),
    rollNumber: useRef(null),
    department: useRef(null),
    semester: useRef(null),
  };

  const { data: sections = [], isLoading: sectionsLoading } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const res = await api.get("/sections");
      return res.data;
    },
  });

  const { data: students = [], isLoading: studentsLoading } = useQuery({
    queryKey: ["students", showStudentsModal],
    queryFn: async () => {
      const res = await api.get(`/sections/${showStudentsModal}/students`);
      return res.data;
    },
    enabled: !!showStudentsModal,
  });

  const createSectionMutation = useMutation({
    mutationFn: async (sec) => {
      const res = await api.post("/sections", sec);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sections"] });
      setShowCreateModal(false);
      setSectionError("");
      setSectionFieldErrors({});
      setNewSection({ name: "", department: "", subject: "", semester: "" });
    },
    onError: (err) =>
      setSectionError(friendlyError(err, "We couldn't create the section. Please try again.")),
  });

  const updateSectionField = (name, value) => {
    setNewSection((prev) => ({ ...prev, [name]: value }));
    if (sectionFieldErrors[name]) {
      setSectionFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const updateStudentField = (name, value) => {
    setNewStudent((prev) => ({ ...prev, [name]: value }));
    if (studentFieldErrors[name]) {
      setStudentFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const deleteSectionMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/sections/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sections"] });
    },
  });

  const [linkedNotice, setLinkedNotice] = useState(null);

  const addStudentMutation = useMutation({
    mutationFn: async (stud) => {
      const res = await api.post(`/sections/${showStudentsModal}/students`, {
        email: stud.email,
        password: stud.password || null,
        full_name: stud.fullName,
        roll_number: stud.rollNumber,
        department: stud.department,
        semester: stud.semester,
      });
      return res.data;
    },
    onSuccess: (student) => {
      setLinkedNotice(
        student.linked_account
          ? {
              sectionId: showStudentsModal,
              name: student.user?.full_name,
            }
          : null
      );
      queryClient.invalidateQueries({
        queryKey: ["students", showStudentsModal],
      });
      setNewStudent({
        email: "",
        password: "",
        fullName: "",
        rollNumber: "",
        department: "",
        semester: "",
      });
      setStudentError("");
      setStudentFieldErrors({});
      setShowAddStudent(false);
    },
    onError: (error) => {
      const msg = friendlyError(error, "We couldn't add this student. Please try again.");
      if (/email/i.test(msg)) {
        setStudentFieldErrors({ email: msg });
        focusFirstInvalid({ email: msg }, studentRefs);
      } else {
        setStudentError(msg);
      }
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (studentId) => {
      const response = await api.post(
        `/sections/${showStudentsModal}/students/${studentId}/reset-password`
      );
      return response.data;
    },
    onSuccess: (data, studentId) => {
      setRevealedPasswords((current) => ({ ...current, [studentId]: true }));
      queryClient.setQueryData(["students", showStudentsModal], (current = []) =>
        current.map((student) =>
          student.id === studentId
            ? { ...student, temporary_password: data.temporary_password }
            : student
        )
      );
      queryClient.invalidateQueries({
        queryKey: ["students", showStudentsModal],
      });
    },
  });

  const deleteStudentMutation = useMutation({
    mutationFn: async (studentId) => {
      await api.delete(
        `/sections/${showStudentsModal}/students/${studentId}`
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["students", showStudentsModal],
      });
    },
  });

  const importCsvMutation = useMutation({
    mutationFn: async (file) => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post(
        `/sections/${showStudentsModal}/import-csv`,
        formData,
        { skipAuthRedirect: true }
      );
      return res.data;
    },
    onError: (error) => {
      setImportStatus(friendlyError(error, "We couldn't import the file. Please try again."));
      setImportHasErrors(true);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: ["students", showStudentsModal],
      });
      const firstError = data.errors?.[0];
      setImportStatus(
        `Imported ${data.imported} students. Errors: ${data.errors.length}${
          firstError ? ` — ${firstError}` : ""
        }`
      );
      setImportHasErrors(data.errors.length > 0);
      setCsvFile(null);
    },
  });

  const handleCreateSection = (e) => {
    e.preventDefault();
    setSectionError("");
    const nextErrors = {};
    if (!newSection.name.trim()) nextErrors.name = "Enter a section name.";
    if (!newSection.department.trim())
      nextErrors.department = "Enter a department.";
    if (!newSection.subject.trim()) nextErrors.subject = "Enter a subject.";
    if (!newSection.semester.trim()) nextErrors.semester = "Enter a semester.";

    if (Object.keys(nextErrors).length > 0) {
      setSectionFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, sectionRefs);
      return;
    }

    setSectionFieldErrors({});
    createSectionMutation.mutate({
      name: newSection.name.trim(),
      department: newSection.department.trim(),
      subject: newSection.subject.trim(),
      semester: newSection.semester.trim(),
    });
  };

  const handleAddStudent = (e) => {
    e.preventDefault();
    setStudentError("");
    const nextErrors = {};
    if (!newStudent.fullName.trim()) nextErrors.fullName = "Enter full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newStudent.email.trim())) {
      nextErrors.email = "Enter a valid email.";
    }
    if (newStudent.password && newStudent.password.length < 6) {
      nextErrors.password = "Min 6 characters.";
    }
    if (!newStudent.rollNumber.trim()) nextErrors.rollNumber = "Enter roll no.";
    if (!newStudent.department.trim())
      nextErrors.department = "Enter department.";
    if (!newStudent.semester.trim()) nextErrors.semester = "Enter semester.";

    if (Object.keys(nextErrors).length > 0) {
      setStudentFieldErrors(nextErrors);
      focusFirstInvalid(nextErrors, studentRefs);
      return;
    }

    setStudentFieldErrors({});
    addStudentMutation.mutate({
      ...newStudent,
      fullName: newStudent.fullName.trim(),
      email: newStudent.email.trim(),
      rollNumber: newStudent.rollNumber.trim(),
      department: newStudent.department.trim(),
      semester: newStudent.semester.trim(),
    });
  };

  const handleCsvImport = (e) => {
    e.preventDefault();
    if (csvFile) importCsvMutation.mutate(csvFile);
  };

  const selectedSection = sections.find((s) => s.id === showStudentsModal);

  const closeStudentsModal = () => {
    setShowStudentsModal(null);
    setShowAddStudent(false);
    setImportStatus("");
    setImportHasErrors(false);
    setStudentError("");
    setRosterQuery("");
  };

  if (showStudentsModal && selectedSection) {
    const visibleStudents = students.filter((student) => {
      const query = rosterQuery.trim().toLowerCase();
      return !query || [
        student.roll_number,
        student.user?.full_name,
        student.user?.email,
        student.department,
        student.semester,
      ].some((value) => String(value || "").toLowerCase().includes(query));
    });

    const exportRoster = () => {
      const rows = [
        ["Roll No", "Full Name", "Email", "Department", "Semester"],
        ...visibleStudents.map((student) => [
          student.roll_number,
          student.user?.full_name,
          student.user?.email,
          student.department,
          student.semester,
        ]),
      ];
      const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${selectedSection.name.toLowerCase().replace(/\s+/g, "-")}-roster.csv`;
      link.click();
      URL.revokeObjectURL(url);
    };

    const downloadCsvTemplate = () => {
      const csv = 'Full Name,Email,Password,Roll No,Department,Semester\n"Student Name","student@university.edu","Student123","CS-2026-01","Computer Science","Spring 2026"\n';
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "student-import-template.csv";
      link.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="flex flex-col gap-5 animate-fade-in">
        <button
          type="button"
          onClick={closeStudentsModal}
          className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors cursor-pointer"
        >
          <ArrowLeft size={16} />
          Back to sections
        </button>

        <Card padding="md" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1
                className="text-xl sm:text-2xl font-bold text-[var(--color-text)] m-0"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {selectedSection.name} Roster
              </h1>
              <Badge tone="primary">{selectedSection.semester}</Badge>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] mt-1 mb-0 tabular-nums">
              {selectedSection.department} · {visibleStudents.length} students enrolled
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowAllPasswords((visible) => !visible)}
            >
              {showAllPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
              {showAllPasswords ? "Hide passwords" : "Show passwords"}
            </Button>
            <Button size="sm" onClick={() => setShowAddStudent((visible) => !visible)}>
              <UserPlus size={14} />
              Add student
            </Button>
            <label className="inline-flex h-9 items-center gap-1.5 px-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] text-xs font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] cursor-pointer transition-colors">
              <FolderOpen size={14} />
              <span>{csvFile ? csvFile.name : "Import CSV"}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  setCsvFile(event.target.files?.[0] || null);
                  setImportStatus("");
                  setImportHasErrors(false);
                }}
                className="hidden"
              />
            </label>
            {csvFile && (
              <Button
                variant="secondary"
                size="sm"
                loading={importCsvMutation.isPending}
                onClick={handleCsvImport}
              >
                Upload
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={downloadCsvTemplate}>
              <Download size={14} />
              CSV template
            </Button>
            <Button variant="secondary" size="sm" onClick={exportRoster}>
              <Download size={14} />
              Export CSV
            </Button>
            {importStatus && (
              <span className={`text-xs font-medium ${importHasErrors ? "text-[var(--color-danger)]" : "text-[var(--color-success)]"}`}>
                {importStatus}
              </span>
            )}
          </div>
        </Card>

        {showAddStudent && (
          <Card padding="md" className="flex flex-col gap-4">
            {studentError && <ErrorNotice message={studentError} compact onDismiss={() => setStudentError("")} />}
            <form onSubmit={handleAddStudent} noValidate className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <FormField label="Full Name" error={studentFieldErrors.fullName}>
                <Input ref={studentRefs.fullName} value={newStudent.fullName} onChange={(e) => updateStudentField("fullName", e.target.value)} error={Boolean(studentFieldErrors.fullName)} placeholder="Student name" />
              </FormField>
              <FormField label="Email" error={studentFieldErrors.email}>
                <Input ref={studentRefs.email} type="email" value={newStudent.email} onChange={(e) => updateStudentField("email", e.target.value)} error={Boolean(studentFieldErrors.email)} placeholder="student@university.edu" />
              </FormField>
              <FormField label="Password (new accounts only)" error={studentFieldErrors.password}>
                <Input ref={studentRefs.password} type="password" value={newStudent.password} onChange={(e) => updateStudentField("password", e.target.value)} error={Boolean(studentFieldErrors.password)} placeholder="Required for new accounts" />
              </FormField>
              <FormField label="Roll No" error={studentFieldErrors.rollNumber}>
                <Input ref={studentRefs.rollNumber} value={newStudent.rollNumber} onChange={(e) => updateStudentField("rollNumber", e.target.value)} error={Boolean(studentFieldErrors.rollNumber)} placeholder="CS-2026-01" />
              </FormField>
              <FormField label="Department" error={studentFieldErrors.department}>
                <Input ref={studentRefs.department} value={newStudent.department} onChange={(e) => updateStudentField("department", e.target.value)} error={Boolean(studentFieldErrors.department)} placeholder="Computer Science" />
              </FormField>
              <FormField label="Semester" error={studentFieldErrors.semester}>
                <Input ref={studentRefs.semester} value={newStudent.semester} onChange={(e) => updateStudentField("semester", e.target.value)} error={Boolean(studentFieldErrors.semester)} placeholder="Spring 2026" />
              </FormField>
              <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-card)] text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] cursor-pointer transition-colors">
                    <FolderOpen size={14} />
                    <span>{csvFile ? csvFile.name : "Import CSV"}</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(event) => {
                        setCsvFile(event.target.files?.[0] || null);
                        setImportStatus("");
                        setImportHasErrors(false);
                      }}
                      className="hidden"
                    />
                  </label>
                  {csvFile && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={importCsvMutation.isPending}
                      onClick={handleCsvImport}
                    >
                      {importCsvMutation.isPending ? "Uploading..." : "Upload"}
                    </Button>
                  )}
                  {importStatus && (
                    <span className={`text-xs font-medium ${importHasErrors ? "text-[var(--color-danger)]" : "text-[var(--color-success)]"}`}>
                      {importStatus}
                    </span>
                  )}
                </div>
                <div className="flex justify-end gap-2.5">
                  <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddStudent(false)}>Cancel</Button>
                  <Button type="submit" size="sm" loading={addStudentMutation.isPending}>Add Student</Button>
                </div>
              </div>
            </form>
          </Card>
        )}

        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[var(--color-text)] m-0" style={{ fontFamily: "var(--font-display)" }}>
              Enrolled students <span className="text-sm font-normal text-[var(--color-text-muted)]">({visibleStudents.length})</span>
            </h2>
            <div className="relative w-full sm:w-80">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <input
                value={rosterQuery}
                onChange={(event) => setRosterQuery(event.target.value)}
                placeholder="Search roll, name, email, department..."
                className="w-full h-9 pl-9 pr-8 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:bg-[var(--color-card)] focus:border-[var(--color-primary)]"
              />
              {rosterQuery && (
                <button type="button" onClick={() => setRosterQuery("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] cursor-pointer">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {studentsLoading ? (
            <div className="p-5"><SkeletonRows count={4} height={46} /></div>
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>Roll No</TableHeader>
                  <TableHeader>Name</TableHeader>
                  <TableHeader>Email</TableHeader>
                  <TableHeader>Password</TableHeader>
                  <TableHeader>Department</TableHeader>
                  <TableHeader>Semester</TableHeader>
                  <TableHeader align="right">Avg</TableHeader>
                  <TableHeader align="right">Delete</TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {visibleStudents.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="font-semibold whitespace-nowrap" style={{ fontFamily: "var(--font-mono)" }}>{student.roll_number}</TableCell>
                    <TableCell className="font-medium whitespace-nowrap">{student.user?.full_name}</TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">{student.user?.email}</TableCell>
                    <TableCell>
                      {student.temporary_password ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs" style={{ fontFamily: "var(--font-mono)" }}>
                            {showAllPasswords || revealedPasswords[student.id] ? student.temporary_password : "••••••••"}
                          </span>
                          <Button variant="secondary" size="icon" className="h-7 w-7" onClick={() => setRevealedPasswords((current) => ({ ...current, [student.id]: !current[student.id] }))}>
                            {showAllPasswords || revealedPasswords[student.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                          </Button>
                        </div>
                      ) : (
                        <Button variant="secondary" size="icon" className="h-7 w-7" disabled={resetPasswordMutation.isPending} onClick={() => resetPasswordMutation.mutate(student.id)}>
                          <RotateCcw size={13} />
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)] whitespace-nowrap">{student.department}</TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">{student.semester}</TableCell>
                    <TableCell align="right" className="font-bold tabular-nums whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-center min-w-12 px-2 py-1 rounded-[var(--radius-sm)] font-bold tabular-nums ${
                          student.average_score == null
                            ? "bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]"
                            : student.average_score >= 80
                              ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                              : student.average_score >= 65
                                ? "bg-[var(--color-primary-soft)] text-[var(--color-primary)]"
                                : "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                        }`}
                      >
                        {student.average_score == null ? "—" : `${student.average_score}%`}
                      </span>
                    </TableCell>
                    <TableCell align="right">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]" onClick={() => deleteStudentMutation.mutate(student.id)}>
                        <Trash2 size={15} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Sections & roster
          </h1>
          <p className="hidden text-sm text-[var(--color-text-secondary)] mt-1 mb-0 sm:block">
            Manage active classrooms, student credentials, and course cohorts.
          </p>
        </div>
        <Button
          onClick={() => setShowCreateModal(true)}
          size="sm"
          aria-label="New section"
          title="New section"
          className="btn-fx-static -mr-3 h-11 w-11 shrink-0 rounded-l-full rounded-r-none p-0 sm:-mr-6 lg:-mr-8"
        >
          <Plus size={18} />
        </Button>
      </div>

      {sectionsLoading ? (
        <SkeletonGrid count={3} height={192} />
      ) : sections.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
          {sections.map((sec) => (
            <Card
              key={sec.id}
              className="flex flex-col justify-between gap-5 p-5 border-[var(--color-border)] shadow-[var(--shadow-sm)] hover:border-[var(--color-primary-border)] transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <h2
                    className="text-lg font-bold text-[var(--color-text)] m-0"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {sec.name}
                  </h2>
                  <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-mono text-[12px] font-semibold">
                    Section
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 text-sm text-[var(--color-text-secondary)]">
                  <span className="inline-flex items-center gap-2">
                    <Building2
                      size={14}
                      className="text-[var(--color-text-muted)] shrink-0"
                    />
                    {sec.department}
                  </span>
                  {sec.subject && (
                    <span className="inline-flex items-center gap-2">
                      <FolderOpen
                        size={14}
                        className="text-[var(--color-text-muted)] shrink-0"
                      />
                      {sec.subject}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-2">
                    <Calendar
                      size={14}
                      className="text-[var(--color-text-muted)] shrink-0"
                    />
                    {sec.semester}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-3.5 border-t border-[var(--color-border)]">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setShowStudentsModal(sec.id);
                    setImportStatus("");
                    setImportHasErrors(false);
                    setShowAddStudent(false);
                  }}
                >
                  <Users size={14} />
                  View Students
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${sec.name}`}
                  onClick={() => deleteSectionMutation.mutate(sec.id)}
                  className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                >
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          preset="sections"
          onAction={() => setShowCreateModal(true)}
        />
      )}

      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Section"
        subtitle="Add a new classroom cohort to organize your students."
        size="sm"
      >
        <form onSubmit={handleCreateSection} noValidate className="flex flex-col gap-4">
          <FormField
            label="Section Name"
            htmlFor="section-name"
            error={sectionFieldErrors.name}
          >
            <Input
              id="section-name"
              ref={sectionRefs.name}
              type="text"
              value={newSection.name}
              onChange={(e) => updateSectionField("name", e.target.value)}
              error={Boolean(sectionFieldErrors.name)}
              aria-invalid={Boolean(sectionFieldErrors.name)}
              placeholder="BSCS-5A"
            />
          </FormField>
          <FormField
            label="Department"
            htmlFor="section-department"
            error={sectionFieldErrors.department}
          >
            <Input
              id="section-department"
              ref={sectionRefs.department}
              type="text"
              value={newSection.department}
              onChange={(e) => updateSectionField("department", e.target.value)}
              error={Boolean(sectionFieldErrors.department)}
              aria-invalid={Boolean(sectionFieldErrors.department)}
              placeholder="Computer Science"
            />
          </FormField>
          <FormField
            label="Subject"
            htmlFor="section-subject"
            error={sectionFieldErrors.subject}
          >
            <Input
              id="section-subject"
              ref={sectionRefs.subject}
              type="text"
              value={newSection.subject}
              onChange={(e) => updateSectionField("subject", e.target.value)}
              error={Boolean(sectionFieldErrors.subject)}
              aria-invalid={Boolean(sectionFieldErrors.subject)}
              placeholder="Database Systems"
            />
          </FormField>
          <FormField
            label="Semester"
            htmlFor="section-semester"
            error={sectionFieldErrors.semester}
          >
            <Input
              id="section-semester"
              ref={sectionRefs.semester}
              type="text"
              value={newSection.semester}
              onChange={(e) => updateSectionField("semester", e.target.value)}
              error={Boolean(sectionFieldErrors.semester)}
              aria-invalid={Boolean(sectionFieldErrors.semester)}
              placeholder="Spring 2026"
            />
          </FormField>
          {sectionError && (
            <ErrorNotice
              message={sectionError}
              compact
              onDismiss={() => setSectionError("")}
            />
          )}
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={createSectionMutation.isPending}
              className="flex-1"
            >
              {createSectionMutation.isPending ? "Creating..." : "Create"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(showStudentsModal)}
        onClose={closeStudentsModal}
        title={
          selectedSection ? `${selectedSection.name} — Students` : "Students"
        }
        subtitle={`${students.length} enrolled`}
        size="xl"
        headerActions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowAllPasswords((visible) => !visible)}
            >
              {showAllPasswords ? <EyeOff size={14} /> : <Eye size={14} />}
              {showAllPasswords ? "Hide passwords" : "Show passwords"}
            </Button>
            <Button
              size="sm"
              onClick={() => setShowAddStudent((visible) => !visible)}
            >
              <UserPlus size={14} />
              Add student
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          {linkedNotice?.sectionId === showStudentsModal && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] text-xs leading-relaxed"
            >
              {linkedNotice.name} already had an account and has been added.
              Their name and password are unchanged.
            </div>
          )}
          <div className="relative w-full sm:w-80">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              value={rosterQuery}
              onChange={(event) => setRosterQuery(event.target.value)}
              placeholder="Search roll, name, email, department..."
              className="w-full h-9 pl-9 pr-8 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:bg-[var(--color-card)] focus:border-[var(--color-primary)]"
            />
            {rosterQuery && (
              <button
                type="button"
                onClick={() => setRosterQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {showAddStudent && (
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-col gap-4">
              {studentError && (
                <ErrorNotice
                  message={studentError}
                  compact
                  onDismiss={() => setStudentError("")}
                />
              )}
              <form
                onSubmit={handleAddStudent}
                noValidate
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start"
              >
                <FormField
                  label="Full Name"
                  error={studentFieldErrors.fullName}
                >
                  <Input
                    ref={studentRefs.fullName}
                    type="text"
                    value={newStudent.fullName}
                    onChange={(e) =>
                      updateStudentField("fullName", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.fullName)}
                    aria-invalid={Boolean(studentFieldErrors.fullName)}
                    placeholder="Student name"
                  />
                </FormField>
                <FormField label="Email" error={studentFieldErrors.email}>
                  <Input
                    ref={studentRefs.email}
                    type="email"
                    value={newStudent.email}
                    onChange={(e) =>
                      updateStudentField("email", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.email)}
                    aria-invalid={Boolean(studentFieldErrors.email)}
                    placeholder="student@university.edu"
                  />
                </FormField>
                <FormField
                  label="Password (new accounts only)"
                  error={studentFieldErrors.password}
                  hint="Not used if the student already has an account."
                >
                  <Input
                    ref={studentRefs.password}
                    type="password"
                    value={newStudent.password}
                    onChange={(e) =>
                      updateStudentField("password", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.password)}
                    aria-invalid={Boolean(studentFieldErrors.password)}
                    placeholder="Required for new accounts"
                  />
                </FormField>
                <FormField label="Roll No" error={studentFieldErrors.rollNumber}>
                  <Input
                    ref={studentRefs.rollNumber}
                    type="text"
                    value={newStudent.rollNumber}
                    onChange={(e) =>
                      updateStudentField("rollNumber", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.rollNumber)}
                    aria-invalid={Boolean(studentFieldErrors.rollNumber)}
                    placeholder="CS-2026-01"
                  />
                </FormField>
                <FormField
                  label="Department"
                  error={studentFieldErrors.department}
                >
                  <Input
                    ref={studentRefs.department}
                    type="text"
                    value={newStudent.department}
                    onChange={(e) =>
                      updateStudentField("department", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.department)}
                    aria-invalid={Boolean(studentFieldErrors.department)}
                    placeholder="Computer Science"
                  />
                </FormField>
                <FormField
                  label="Semester"
                  error={studentFieldErrors.semester}
                >
                  <Input
                    ref={studentRefs.semester}
                    type="text"
                    value={newStudent.semester}
                    onChange={(e) =>
                      updateStudentField("semester", e.target.value)
                    }
                    error={Boolean(studentFieldErrors.semester)}
                    aria-invalid={Boolean(studentFieldErrors.semester)}
                    placeholder="Spring 2026"
                  />
                </FormField>
                <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-card)] text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] cursor-pointer transition-colors">
                      <FolderOpen size={14} />
                      <span>{csvFile ? csvFile.name : "Import CSV"}</span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => {
                          setCsvFile(e.target.files?.[0] || null);
                          setImportStatus("");
                          setImportHasErrors(false);
                        }}
                        className="hidden"
                      />
                    </label>
                    {csvFile && (
                      <Button
                        type="button"
                        size="sm"
                        loading={importCsvMutation.isPending}
                        onClick={handleCsvImport}
                      >
                        {importCsvMutation.isPending ? "Uploading..." : "Upload"}
                      </Button>
                    )}
                    {importStatus && (
                      <span className={`text-xs font-medium ${importHasErrors ? "text-[var(--color-danger)]" : "text-[var(--color-success)]"}`}>
                        {importStatus}
                      </span>
                    )}
                  </div>
                  <Button
                    type="submit"
                    variant="success"
                    size="sm"
                    loading={addStudentMutation.isPending}
                  >
                    {addStudentMutation.isPending ? "Adding..." : "Add Student"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {studentsLoading ? (
            <SkeletonRows count={4} height={46} />
          ) : students.length > 0 ? (
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>Roll No</TableHeader>
                  <TableHeader>Name</TableHeader>
                  <TableHeader>Email</TableHeader>
                  <TableHeader>Password</TableHeader>
                  <TableHeader>Department</TableHeader>
                  <TableHeader>Semester</TableHeader>
                  <TableHeader align="right">Avg</TableHeader>
                  <TableHeader align="right">Delete</TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {students
                  .filter((student) => {
                    const query = rosterQuery.trim().toLowerCase();
                    return !query || [
                      student.roll_number,
                      student.user?.full_name,
                      student.user?.email,
                      student.department,
                      student.semester,
                    ].some((value) => String(value || "").toLowerCase().includes(query));
                  })
                  .map((student) => (
                  <TableRow key={student.id}>
                    <TableCell
                      className="font-semibold whitespace-nowrap"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {student.roll_number}
                    </TableCell>
                    <TableCell className="font-medium whitespace-nowrap">
                      {student.user?.full_name}
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {student.user?.email}
                    </TableCell>
                    <TableCell>
                      {student.linked_account ? (
                        <span className="text-xs text-[var(--color-text-muted)] whitespace-nowrap">
                          Set by student
                        </span>
                      ) : student.temporary_password ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] whitespace-nowrap">
                          <KeyRound size={12} className="text-[var(--color-text-muted)] shrink-0" />
                          <span
                            className="min-w-[64px] max-w-[112px] truncate text-[12px] text-[var(--color-text)] tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {showAllPasswords || revealedPasswords[student.id]
                              ? student.temporary_password
                              : "••••••••"}
                          </span>
                          <button
                            type="button"
                            aria-label={showAllPasswords || revealedPasswords[student.id] ? "Hide temporary password" : "Show temporary password"}
                            title={showAllPasswords || revealedPasswords[student.id] ? "Hide" : "Reveal"}
                            onClick={() =>
                              setRevealedPasswords((current) => ({
                                ...current,
                                [student.id]: !current[student.id],
                              }))
                            }
                            className="p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                          >
                            {showAllPasswords || revealedPasswords[student.id] ? (
                              <EyeOff size={13} />
                            ) : (
                              <Eye size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label="Copy password"
                            title={copiedPasswordId === student.id ? "Copied" : "Copy password"}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(student.temporary_password);
                                setCopiedPasswordId(student.id);
                                window.setTimeout(() => {
                                  setCopiedPasswordId((current) => current === student.id ? null : current);
                                }, 1600);
                              } catch {
                                // Clipboard access may be unavailable in non-secure contexts.
                              }
                            }}
                            className="p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            {copiedPasswordId === student.id ? (
                              <Check size={13} className="text-[var(--color-success)]" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      ) : (
                        <Button
                          variant="secondary"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          aria-label="Generate temporary password"
                          title="Generate temporary password"
                          disabled={resetPasswordMutation.isPending}
                          onClick={() =>
                            resetPasswordMutation.mutate(student.id)
                          }
                        >
                          <RotateCcw size={13} />
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {student.department}
                    </TableCell>
                    <TableCell className="text-[var(--color-text-secondary)]">
                      {student.semester}
                    </TableCell>
                    <TableCell align="right" className="font-bold tabular-nums whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-center min-w-12 px-2 py-1 rounded-[var(--radius-sm)] font-bold tabular-nums ${
                          student.average_score == null
                            ? "bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]"
                            : student.average_score >= 80
                              ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                              : student.average_score >= 65
                                ? "bg-[var(--color-primary-soft)] text-[var(--color-primary)]"
                                : "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                        }`}
                      >
                        {student.average_score == null ? "—" : `${student.average_score}%`}
                      </span>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-[var(--color-text-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
                        aria-label={`Remove ${student.user?.full_name || "student"}`}
                        onClick={() =>
                          deleteStudentMutation.mutate(student.id)
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              preset="sectionStudents"
              onAction={() => setShowAddStudent(true)}
            />
          )}
        </div>
      </Modal>
    </div>
  );
};

export default Sections;
