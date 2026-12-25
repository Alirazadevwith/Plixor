import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import {
  CONFIG,
  JWT_SECRET,
  users,
  sections,
  students,
  exams,
  questions,
  mcqOptions,
  rubricCriteria,
  assignments,
  assignmentSubmissions,
  submissions,
  studentAnswers,
  answerAttachments,
  evaluations,
  criterionScores,
  mcqResults,
  cheatingLogs,
  flashcardDecks,
  flashcards,
  uid,
  nowIso,
  hashPassword,
  verifyPassword,
  publicUser,
  studentSummary,
  studentFull,
  getStudentByUserId,
  getQuestionWithRelations,
  getAssignmentWithRelations,
  serializeAttachmentMeta,
  serializeAssignmentDoc,
  serializeSubmission,
  serializeAssignmentSubmission,
  serializeEvaluation,
  csvEscape,
  extractTextFromBuffer,
  evaluateExamSubmission,
  evaluateAssignmentSubmission,
  generateRubricCriteria,
  generateFlashcardsFromText,
} from "./server/store.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === "production";

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: CONFIG.MAX_UPLOAD_BYTES },
});

// --- Auth helpers ---
function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, {
    expiresIn: `${CONFIG.ACCESS_TOKEN_EXPIRE_MINUTES}m`,
  });
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ detail: "Authentication required." });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = users.get(payload.sub);
    if (!user || !user.is_active) {
      return res.status(401).json({ detail: "Account not found or inactive." });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ detail: "Invalid or expired session." });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    authRequired(req, res, () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ detail: "You do not have permission for this action." });
      }
      next();
    });
  };
}

const requireTeacher = requireRole("teacher", "admin");
const requireAdmin = requireRole("admin");

function requireStudent(req, res, next) {
  authRequired(req, res, () => {
    if (req.user.role !== "student") {
      return res.status(403).json({ detail: "Student access required." });
    }
    let st = getStudentByUserId(req.user.id);
    if (!st) {
      // Auto-attach newly registered students to the first available section so they can explore.
      const firstSection = [...sections.values()][0];
      if (!firstSection) {
        return res.status(400).json({ detail: "No section assigned to your account yet." });
      }
      st = {
        id: uid(),
        user_id: req.user.id,
        roll_number: `STU-${Math.floor(100 + Math.random() * 900)}`,
        section_id: firstSection.id,
        department: firstSection.department,
        semester: firstSection.semester,
        temporary_password: null,
      };
      students.set(st.id, st);
    }
    req.student = st;
    next();
  });
}

function sendAttachmentDownload(res, att) {
  res.setHeader("Content-Type", att.content_type || "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${String(att.filename || "download").replace(/"/g, "")}"`
  );
  res.send(att.content || Buffer.alloc(0));
}

function effectiveDeadline(sub, exam) {
  const personal = new Date(sub.started_at).getTime() + exam.duration_minutes * 60_000;
  const end = new Date(exam.end_time).getTime();
  return new Date(Math.min(personal, end)).toISOString();
}

function isAssignmentWindowClosed(a) {
  if (a.status !== "active") return true;
  const deadline = new Date(a.cutoff_at || a.due_at).getTime();
  return Date.now() > deadline;
}

// --- Health ---
app.get("/health", (_req, res) => res.json({ success: true, status: "healthy" }));
app.get("/api/health", (_req, res) => res.json({ success: true, status: "healthy" }));
app.get("/health/ai", requireAdmin, (_req, res) =>
  res.json({
    success: true,
    status: "working",
    configuration: "Local deterministic grading & generation engine (in-memory demo mode)",
  })
);

// --- Auth ---
app.post("/api/auth/register", (req, res) => {
  const { email, password, role, full_name } = req.body || {};
  if (!email || !password || password.length < 6 || !full_name) {
    return res.status(400).json({ detail: "Please fill in all required fields." });
  }
  const normalized = email.trim().toLowerCase();
  if ([...users.values()].some((u) => u.email.toLowerCase() === normalized)) {
    return res.status(400).json({ detail: "That email is already registered." });
  }
  const safeRole = role === "teacher" ? "teacher" : "student";
  const user = {
    id: uid(),
    email: normalized,
    password_hash: hashPassword(password),
    role: safeRole,
    full_name: full_name.trim(),
    is_active: true,
    created_at: nowIso(),
  };
  users.set(user.id, user);
  if (safeRole === "student") {
    const firstSection = [...sections.values()][0];
    if (firstSection) {
      const st = {
        id: uid(),
        user_id: user.id,
        roll_number: `STU-${Math.floor(100 + Math.random() * 900)}`,
        section_id: firstSection.id,
        department: firstSection.department,
        semester: firstSection.semester,
        temporary_password: null,
      };
      students.set(st.id, st);
    }
  }
  res.status(201).json(publicUser(user));
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const normalized = String(email || "").trim().toLowerCase();
  const user = [...users.values()].find((u) => u.email.toLowerCase() === normalized);
  if (!user || !verifyPassword(String(password || ""), user.password_hash)) {
    return res.status(401).json({ detail: "Invalid email or password." });
  }
  if (!user.is_active) {
    return res.status(403).json({ detail: "Your account is currently inactive." });
  }
  res.json({
    access_token: signToken(user.id),
    token_type: "bearer",
    user: publicUser(user),
  });
});

app.get("/api/auth/me", authRequired, (req, res) => res.json(publicUser(req.user)));

app.put("/api/auth/me", authRequired, (req, res) => {
  const { email, full_name, password, current_password } = req.body || {};
  const user = req.user;
  if (email && email.trim().toLowerCase() !== user.email.toLowerCase()) {
    const normalized = email.trim().toLowerCase();
    if ([...users.values()].some((u) => u.email.toLowerCase() === normalized && u.id !== user.id)) {
      return res.status(400).json({ detail: "That email is already registered." });
    }
    user.email = normalized;
  }
  if (full_name) user.full_name = full_name.trim();
  if (password) {
    if (!current_password || !verifyPassword(current_password, user.password_hash)) {
      return res.status(400).json({ detail: "Current password is incorrect." });
    }
    user.password_hash = hashPassword(password);
    const st = getStudentByUserId(user.id);
    if (st) st.temporary_password = null;
  }
  users.set(user.id, user);
  res.json(publicUser(user));
});

// --- Sections ---
app.get("/api/sections", authRequired, (req, res) => {
  let list = [...sections.values()];
  if (req.user.role === "teacher") {
    list = list.filter((s) => s.teacher_id === req.user.id);
  } else if (req.user.role === "student") {
    const st = getStudentByUserId(req.user.id);
    list = st ? list.filter((s) => s.id === st.section_id) : [];
  }
  res.json(list);
});

app.post("/api/sections", requireTeacher, (req, res) => {
  const { name, department, semester } = req.body || {};
  if (!name || !department || !semester) {
    return res.status(400).json({ detail: "Name, department, and semester are required." });
  }
  const sec = {
    id: uid(),
    name: name.trim(),
    department: department.trim(),
    semester: semester.trim(),
    teacher_id: req.user.id,
    created_at: nowIso(),
  };
  sections.set(sec.id, sec);
  res.status(201).json(sec);
});

app.get("/api/sections/:id", authRequired, (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  res.json(sec);
});

app.put("/api/sections/:id", requireTeacher, (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  if (req.user.role !== "admin" && sec.teacher_id !== req.user.id) {
    return res.status(403).json({ detail: "Access denied." });
  }
  sec.name = req.body.name || sec.name;
  sec.department = req.body.department || sec.department;
  sec.semester = req.body.semester || sec.semester;
  res.json(sec);
});

app.delete("/api/sections/:id", requireTeacher, (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  if (req.user.role !== "admin" && sec.teacher_id !== req.user.id) {
    return res.status(403).json({ detail: "Access denied." });
  }
  sections.delete(sec.id);
  res.status(204).send();
});

app.get("/api/sections/:id/students", requireTeacher, (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  const list = [...students.values()]
    .filter((s) => s.section_id === sec.id)
    .map(studentFull);
  res.json(list);
});

app.post("/api/sections/:id/students", requireTeacher, (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  const { email, password, full_name, roll_number, department, semester } = req.body || {};
  const normalized = String(email || "").trim().toLowerCase();
  if ([...users.values()].some((u) => u.email.toLowerCase() === normalized)) {
    return res.status(400).json({ detail: "That email is already registered." });
  }
  const user = {
    id: uid(),
    email: normalized,
    password_hash: hashPassword(password || "Temp1234"),
    role: "student",
    full_name: (full_name || "").trim(),
    is_active: true,
    created_at: nowIso(),
  };
  users.set(user.id, user);
  const st = {
    id: uid(),
    user_id: user.id,
    roll_number: (roll_number || "").trim(),
    section_id: sec.id,
    department: (department || sec.department).trim(),
    semester: (semester || sec.semester).trim(),
    temporary_password: password || "Temp1234",
  };
  students.set(st.id, st);
  res.status(201).json(studentFull(st));
});

app.post("/api/sections/:id/import-csv", requireTeacher, upload.single("file"), (req, res) => {
  const sec = sections.get(req.params.id);
  if (!sec) return res.status(404).json({ detail: "Section not found." });
  if (!req.file) return res.status(400).json({ detail: "No CSV file uploaded." });

  const text = req.file.buffer.toString("utf-8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return res.status(201).json({ imported: 0, errors: ["CSV file has no data rows."] });

  const delim = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(delim).map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  let imported = 0;
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map((c) => c.trim().replace(/^"|"$/g, ""));
    const row = {};
    headers.forEach((h, idx) => (row[h] = cols[idx] || ""));
    const email = (row.email || row.email_address || "").toLowerCase();
    const password = row.password || row.pass || "";
    const fullName = row.full_name || row.fullname || row.name || "";
    const roll = row.roll_number || row.roll_no || row.roll || "";
    const dept = row.department || row.dept || sec.department;
    const sem = row.semester || row.sem || sec.semester;

    if (!email || !password || !fullName || !roll) {
      errors.push(`Row ${i + 1}: missing required fields`);
      continue;
    }
    if ([...users.values()].some((u) => u.email.toLowerCase() === email)) {
      errors.push(`Email ${email} is already registered`);
      continue;
    }
    const user = {
      id: uid(),
      email,
      password_hash: hashPassword(password),
      role: "student",
      full_name: fullName,
      is_active: true,
      created_at: nowIso(),
    };
    users.set(user.id, user);
    const st = {
      id: uid(),
      user_id: user.id,
      roll_number: roll,
      section_id: sec.id,
      department: dept,
      semester: sem,
      temporary_password: password,
    };
    students.set(st.id, st);
    imported++;
  }
  res.status(201).json({ imported, errors });
});

app.post("/api/sections/:id/students/:sid/reset-password", requireTeacher, (req, res) => {
  const st = students.get(req.params.sid);
  if (!st || st.section_id !== req.params.id) {
    return res.status(404).json({ detail: "Student not found in section." });
  }
  const temp = `Temp${Math.random().toString(36).slice(2, 10)}`;
  const u = users.get(st.user_id);
  if (u) u.password_hash = hashPassword(temp);
  st.temporary_password = temp;
  res.json({ temporary_password: temp });
});

app.delete("/api/sections/:id/students/:sid", requireTeacher, (req, res) => {
  const st = students.get(req.params.sid);
  if (!st || st.section_id !== req.params.id) {
    return res.status(404).json({ detail: "Student not found in section." });
  }
  students.delete(st.id);
  users.delete(st.user_id);
  res.status(204).send();
});

// --- Exams ---
app.get("/api/exams/student/available", requireStudent, (req, res) => {
  const now = Date.now();
  const taken = new Set(
    [...submissions.values()].filter((s) => s.student_id === req.student.id).map((s) => s.exam_id)
  );
  const list = [...exams.values()].filter(
    (e) =>
      e.section_id === req.student.section_id &&
      e.status === "active" &&
      !e.archived_at &&
      e.exam_type !== "cp" &&
      e.exam_type !== "assignment" &&
      new Date(e.end_time).getTime() >= now &&
      !taken.has(e.id)
  );
  res.json(list);
});

app.get("/api/exams", authRequired, (req, res) => {
  let list = [...exams.values()].filter((e) => e.exam_type !== "cp" && e.exam_type !== "assignment");
  if (req.user.role === "teacher") {
    list = list.filter((e) => e.teacher_id === req.user.id);
  } else if (req.user.role === "student") {
    const st = getStudentByUserId(req.user.id);
    list = st ? list.filter((e) => e.section_id === st.section_id && e.status !== "draft" && !e.archived_at) : [];
  }
  res.json(list);
});

app.post("/api/exams", requireTeacher, (req, res) => {
  const b = req.body || {};
  const exam = {
    id: uid(),
    title: b.title,
    subject: b.subject,
    exam_type: b.exam_type || "quiz",
    section_id: b.section_id,
    teacher_id: req.user.id,
    duration_minutes: Number(b.duration_minutes || 30),
    total_marks: Number(b.total_marks || 10),
    start_time: b.start_time || nowIso(),
    end_time: b.end_time || new Date(Date.now() + 7 * 86400_000).toISOString(),
    status: "draft",
    is_randomized: Boolean(b.is_randomized),
    archived_at: null,
    created_at: nowIso(),
  };
  exams.set(exam.id, exam);
  res.status(201).json(exam);
});

app.get("/api/exams/:id", authRequired, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  res.json(exam);
});

app.put("/api/exams/:id", requireTeacher, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  const b = req.body || {};
  Object.assign(exam, {
    title: b.title ?? exam.title,
    subject: b.subject ?? exam.subject,
    exam_type: b.exam_type ?? exam.exam_type,
    section_id: b.section_id ?? exam.section_id,
    duration_minutes: Number(b.duration_minutes ?? exam.duration_minutes),
    total_marks: Number(b.total_marks ?? exam.total_marks),
    start_time: b.start_time ?? exam.start_time,
    end_time: b.end_time ?? exam.end_time,
    is_randomized: b.is_randomized ?? exam.is_randomized,
  });
  res.json(exam);
});

app.delete("/api/exams/:id", requireTeacher, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  if (!exam.archived_at) {
    exam.archived_at = nowIso();
    if (exam.status === "active") exam.end_time = exam.archived_at;
  }
  res.status(204).send();
});

app.get("/api/exams/:id/questions", authRequired, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  let hideAnswers = req.user.role === "student";
  if (hideAnswers) {
    const st = getStudentByUserId(req.user.id);
    if (st) {
      const sub = [...submissions.values()].find((s) => s.exam_id === exam.id && s.student_id === st.id);
      if (sub && (sub.status === "submitted" || sub.status === "evaluated")) hideAnswers = false;
    }
  }
  const qs = [...questions.values()]
    .filter((q) => q.exam_id === exam.id)
    .sort((a, b) => a.order_index - b.order_index)
    .map((q) => getQuestionWithRelations(q, hideAnswers));
  res.json(qs);
});

app.post("/api/exams/:id/questions", requireTeacher, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  const b = req.body || {};
  const q = {
    id: uid(),
    exam_id: exam.id,
    question_type: b.question_type || "mcq",
    question_text: b.question_text,
    model_answer: b.model_answer || null,
    marks: Number(b.marks || 5),
    difficulty: b.difficulty || "medium",
    bloom_level: b.bloom_level || "understand",
    order_index: Number(b.order_index || 1),
  };
  questions.set(q.id, q);
  if (q.question_type === "mcq" && Array.isArray(b.options)) {
    for (const opt of b.options) {
      const oid = uid();
      mcqOptions.set(oid, {
        id: oid,
        question_id: q.id,
        option_text: opt.option_text,
        is_correct: Boolean(opt.is_correct),
        option_order: Number(opt.option_order || 1),
      });
    }
  }
  if (q.question_type === "subjective" && Array.isArray(b.rubrics)) {
    for (const rub of b.rubrics) {
      const rid = uid();
      rubricCriteria.set(rid, {
        id: rid,
        question_id: q.id,
        assignment_id: null,
        criterion_name: rub.criterion_name,
        description: rub.description,
        keywords: rub.keywords,
        marks: Number(rub.marks),
        weight: Number(rub.weight),
      });
    }
  }
  res.status(201).json(getQuestionWithRelations(q, false));
});

app.post("/api/exams/:id/questions/generate-ai", requireTeacher, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  const { topic = "General", difficulty = "medium", bloom_level = "understand", num_questions = 2, marks = 5 } =
    req.body || {};
  const existingCount = [...questions.values()].filter((q) => q.exam_id === exam.id).length;
  const created = [];

  for (let i = 0; i < Number(num_questions); i++) {
    const isMcq = i % 2 === 0;
    const q = {
      id: uid(),
      exam_id: exam.id,
      question_type: isMcq ? "mcq" : "subjective",
      question_text: isMcq
        ? `Which statement best characterizes a core principle of ${topic}?`
        : `Explain how ${topic} applies to a practical scenario and identify one key trade-off.`,
      model_answer: isMcq
        ? null
        : `A strong answer defines ${topic}, illustrates its real-world application, and discusses trade-offs such as complexity or performance.`,
      marks: Number(marks),
      difficulty,
      bloom_level,
      order_index: existingCount + i + 1,
    };
    questions.set(q.id, q);
    if (isMcq) {
      [
        [`It structures and optimizes key operations in ${topic}`, true, 1],
        [`It removes all validation rules in ${topic}`, false, 2],
        [`It applies only to static offline archives`, false, 3],
        [`It cannot be measured or evaluated`, false, 4],
      ].forEach(([option_text, is_correct, option_order]) => {
        const oid = uid();
        mcqOptions.set(oid, { id: oid, question_id: q.id, option_text, is_correct, option_order });
      });
    } else {
      for (const crit of generateRubricCriteria(q.question_text, q.model_answer, q.marks)) {
        const rid = uid();
        rubricCriteria.set(rid, { id: rid, question_id: q.id, assignment_id: null, ...crit });
      }
    }
    created.push(getQuestionWithRelations(q, false));
  }
  res.json(created);
});

app.put("/api/exams/:id/questions/:qid", requireTeacher, (req, res) => {
  const q = questions.get(req.params.qid);
  if (!q || q.exam_id !== req.params.id) return res.status(404).json({ detail: "Question not found." });
  const b = req.body || {};
  Object.assign(q, {
    question_type: b.question_type ?? q.question_type,
    question_text: b.question_text ?? q.question_text,
    model_answer: b.model_answer ?? q.model_answer,
    marks: Number(b.marks ?? q.marks),
    difficulty: b.difficulty ?? q.difficulty,
    bloom_level: b.bloom_level ?? q.bloom_level,
    order_index: Number(b.order_index ?? q.order_index),
  });
  for (const [id, o] of mcqOptions.entries()) if (o.question_id === q.id) mcqOptions.delete(id);
  for (const [id, r] of rubricCriteria.entries()) if (r.question_id === q.id) rubricCriteria.delete(id);
  if (q.question_type === "mcq" && Array.isArray(b.options)) {
    for (const opt of b.options) {
      const oid = uid();
      mcqOptions.set(oid, {
        id: oid,
        question_id: q.id,
        option_text: opt.option_text,
        is_correct: Boolean(opt.is_correct),
        option_order: Number(opt.option_order || 1),
      });
    }
  }
  if (q.question_type === "subjective" && Array.isArray(b.rubrics)) {
    for (const rub of b.rubrics) {
      const rid = uid();
      rubricCriteria.set(rid, {
        id: rid,
        question_id: q.id,
        assignment_id: null,
        criterion_name: rub.criterion_name,
        description: rub.description,
        keywords: rub.keywords,
        marks: Number(rub.marks),
        weight: Number(rub.weight),
      });
    }
  }
  res.json(getQuestionWithRelations(q, false));
});

app.delete("/api/exams/:id/questions/:qid", requireTeacher, (req, res) => {
  const q = questions.get(req.params.qid);
  if (!q || q.exam_id !== req.params.id) return res.status(404).json({ detail: "Question not found." });
  questions.delete(q.id);
  for (const [id, o] of mcqOptions.entries()) if (o.question_id === q.id) mcqOptions.delete(id);
  for (const [id, r] of rubricCriteria.entries()) if (r.question_id === q.id) rubricCriteria.delete(id);
  res.status(204).send();
});

app.post("/api/exams/:id/questions/:qid/generate-rubric", requireTeacher, (req, res) => {
  const q = questions.get(req.params.qid);
  if (!q || q.exam_id !== req.params.id) return res.status(404).json({ detail: "Question not found." });
  if (q.question_type !== "subjective" || !q.model_answer) {
    return res.status(400).json({ detail: "Add a model answer to generate a rubric." });
  }
  for (const [id, r] of rubricCriteria.entries()) if (r.question_id === q.id) rubricCriteria.delete(id);
  const saved = generateRubricCriteria(q.question_text, q.model_answer, q.marks).map((c) => {
    const rid = uid();
    const row = { id: rid, question_id: q.id, assignment_id: null, ...c };
    rubricCriteria.set(rid, row);
    return {
      id: row.id,
      criterion_name: row.criterion_name,
      description: row.description,
      keywords: row.keywords,
      marks: row.marks,
      weight: row.weight,
    };
  });
  res.json(saved);
});

app.post("/api/exams/:id/publish", requireTeacher, (req, res) => {
  const exam = exams.get(req.params.id);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  const qs = [...questions.values()].filter((q) => q.exam_id === exam.id);
  if (qs.length === 0) return res.status(400).json({ detail: "Add at least one question before publishing." });

  const problems = [];
  for (const q of qs) {
    if (q.question_type === "mcq") {
      const opts = [...mcqOptions.values()].filter((o) => o.question_id === q.id);
      const correct = opts.filter((o) => o.is_correct).length;
      if (opts.length < 2) problems.push(`Question ${q.order_index} needs at least two options.`);
      if (correct !== 1) problems.push(`Question ${q.order_index} must have exactly one correct option.`);
    } else {
      const crits = [...rubricCriteria.values()].filter((r) => r.question_id === q.id);
      if (crits.length === 0) problems.push(`Question ${q.order_index} needs rubric criteria before publishing.`);
    }
  }
  const sum = qs.reduce((acc, q) => acc + Number(q.marks), 0);
  if (Math.abs(sum - exam.total_marks) > 0.01) {
    problems.push(`Question marks (${sum}) do not equal exam total marks (${exam.total_marks}).`);
  }
  if (problems.length) return res.status(400).json({ detail: problems.join(" ") });

  exam.status = "active";
  res.json(exam);
});

// --- Submissions ---
app.post("/api/submissions/start/:examId", requireStudent, (req, res) => {
  const exam = exams.get(req.params.examId);
  if (!exam) return res.status(404).json({ detail: "Exam not found." });
  if (exam.status !== "active" || exam.archived_at) {
    return res.status(400).json({ detail: "This exam is not currently active." });
  }
  const existing = [...submissions.values()].find(
    (s) => s.exam_id === exam.id && s.student_id === req.student.id
  );
  if (existing) {
    if (existing.status !== "in_progress") {
      return res.status(400).json({ detail: "You have already submitted this exam." });
    }
    return res.json({
      submission_id: existing.id,
      started_at: existing.started_at,
      expires_at: effectiveDeadline(existing, exam),
      status: existing.status,
    });
  }
  const sub = {
    id: uid(),
    exam_id: exam.id,
    student_id: req.student.id,
    started_at: nowIso(),
    submitted_at: null,
    status: "in_progress",
    total_score: null,
    ip_address: req.ip || "127.0.0.1",
    browser_info: null,
    device_info: null,
    warning_count: 0,
  };
  submissions.set(sub.id, sub);
  res.json({
    submission_id: sub.id,
    started_at: sub.started_at,
    expires_at: effectiveDeadline(sub, exam),
    status: sub.status,
  });
});

app.get("/api/submissions/my", requireStudent, (req, res) => {
  const list = [...submissions.values()]
    .filter((s) => s.student_id === req.student.id)
    .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
    .map((s) => serializeSubmission(s, { includeExam: true }));
  res.json(list);
});

app.get("/api/submissions/queue", requireTeacher, (req, res) => {
  const list = [...submissions.values()]
    .filter((s) => s.status === "submitted" || s.status === "grading_failed")
    .filter((s) => {
      const e = exams.get(s.exam_id);
      return req.user.role === "admin" || (e && e.teacher_id === req.user.id);
    })
    .map((s) => serializeSubmission(s, { includeExam: true, includeStudent: true, includeAnswers: true }));
  res.json(list);
});

app.get("/api/submissions/exam/:examId", requireTeacher, (req, res) => {
  const list = [...submissions.values()]
    .filter((s) => s.exam_id === req.params.examId)
    .map((s) => serializeSubmission(s, { includeStudent: true }));
  res.json(list);
});

app.get("/api/submissions/student/exam/:examId", requireStudent, (req, res) => {
  const list = [...submissions.values()]
    .filter((s) => s.exam_id === req.params.examId && s.student_id === req.student.id)
    .map((s) => serializeSubmission(s, { includeExam: true, includeAnswers: true }));
  res.json(list);
});

app.get("/api/submissions/exam/:examId/suspicious", requireTeacher, (req, res) => {
  const subIds = new Set(
    [...submissions.values()].filter((s) => s.exam_id === req.params.examId).map((s) => s.id)
  );
  const logs = [...cheatingLogs.values()]
    .filter((l) => subIds.has(l.submission_id))
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  res.json(logs);
});

app.get("/api/submissions/:id", authRequired, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  res.json(serializeSubmission(sub, { includeExam: true, includeStudent: true, includeAnswers: true }));
});

app.post("/api/submissions/:id/save-answer", authRequired, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  if (sub.status !== "in_progress") return res.status(400).json({ detail: "Submission already turned in." });
  const { question_id, answer_text, selected_option_id } = req.body || {};
  let ans = [...studentAnswers.values()].find(
    (a) => a.submission_id === sub.id && a.question_id === question_id
  );
  if (ans) {
    ans.answer_text = answer_text ?? ans.answer_text;
    ans.selected_option_id = selected_option_id ?? ans.selected_option_id;
    ans.saved_at = nowIso();
  } else {
    ans = {
      id: uid(),
      submission_id: sub.id,
      question_id,
      answer_text: answer_text || null,
      selected_option_id: selected_option_id || null,
      saved_at: nowIso(),
    };
    studentAnswers.set(ans.id, ans);
  }
  const att = [...answerAttachments.values()].find((x) => x.answer_id === ans.id);
  res.json({ ...ans, attachment: serializeAttachmentMeta(att) });
});

app.post("/api/submissions/:id/submit", authRequired, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  if (sub.status !== "in_progress") return res.status(400).json({ detail: "Already submitted." });
  sub.status = "submitted";
  sub.submitted_at = nowIso();
  sub.ip_address = req.body?.ip_address || sub.ip_address;
  sub.browser_info = req.body?.browser_info || null;
  sub.device_info = req.body?.device_info || null;
  evaluateExamSubmission(sub.id);
  res.json(serializeSubmission(sub, { includeExam: true }));
});

app.get("/api/submissions/:id/evaluation", authRequired, (req, res) => {
  const ev = [...evaluations.values()].find((e) => e.submission_id === req.params.id);
  if (!ev) return res.status(404).json({ detail: "Evaluation not ready yet." });
  res.json(serializeEvaluation(ev));
});

app.post("/api/submissions/:id/override", requireTeacher, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  const exam = exams.get(sub.exam_id);
  const { total_score, override_reason } = req.body || {};
  if (Number(total_score) > exam.total_marks) {
    return res.status(400).json({ detail: "Score cannot exceed exam total marks." });
  }
  let ev = [...evaluations.values()].find((e) => e.submission_id === sub.id);
  if (!ev) {
    ev = {
      id: uid(),
      submission_id: sub.id,
      assignment_submission_id: null,
      evaluated_at: nowIso(),
      total_score: Number(total_score),
      needs_review: false,
      review_reason: null,
      is_overridden: true,
      override_by: req.user.id,
      override_reason: override_reason || "",
      ragas_metrics: null,
    };
    evaluations.set(ev.id, ev);
  } else {
    ev.total_score = Number(total_score);
    ev.is_overridden = true;
    ev.override_by = req.user.id;
    ev.override_reason = override_reason || "";
    ev.needs_review = false;
    ev.review_reason = null;
  }
  sub.total_score = Number(total_score);
  sub.status = "evaluated";
  res.json(serializeEvaluation(ev));
});

app.post("/api/submissions/:id/cheating-log", authRequired, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  sub.warning_count = (sub.warning_count || 0) + 1;
  const log = {
    id: uid(),
    submission_id: sub.id,
    event_type: req.body?.event_type || "warning",
    event_data: req.body?.event_data || "Activity detected",
    timestamp: nowIso(),
    warning_count: sub.warning_count,
  };
  cheatingLogs.set(log.id, log);
  let auto_submitted = false;
  if (sub.warning_count >= CONFIG.CHEATING_WARNING_LIMIT && sub.status === "in_progress") {
    sub.status = "submitted";
    sub.submitted_at = nowIso();
    auto_submitted = true;
    evaluateExamSubmission(sub.id);
  }
  res.json({ warning_count: sub.warning_count, auto_submitted });
});

app.post("/api/submissions/:id/regrade", requireTeacher, (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  if (sub.status === "in_progress") return res.status(400).json({ detail: "Not submitted yet." });
  evaluateExamSubmission(sub.id);
  res.json(serializeSubmission(sub, { includeExam: true }));
});

app.post("/api/submissions/:id/answers/:qid/attachment", authRequired, upload.single("file"), (req, res) => {
  const sub = submissions.get(req.params.id);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  if (!req.file) return res.status(400).json({ detail: "No file uploaded." });
  let ans = [...studentAnswers.values()].find(
    (a) => a.submission_id === sub.id && a.question_id === req.params.qid
  );
  if (!ans) {
    ans = {
      id: uid(),
      submission_id: sub.id,
      question_id: req.params.qid,
      answer_text: null,
      selected_option_id: null,
      saved_at: nowIso(),
    };
    studentAnswers.set(ans.id, ans);
  }
  for (const [id, x] of answerAttachments.entries()) {
    if (x.answer_id === ans.id) answerAttachments.delete(id);
  }
  const extracted = extractTextFromBuffer(req.file.originalname, req.file.buffer);
  const att = {
    id: uid(),
    answer_id: ans.id,
    assignment_submission_id: null,
    assignment_id: null,
    filename: req.file.originalname,
    content_type: extracted.detected_type,
    size_bytes: req.file.size,
    content: req.file.buffer,
    extracted_text: extracted.text,
    extraction_status: extracted.status,
    extraction_error: extracted.error,
    word_count: extracted.word_count,
    quality_flag: extracted.quality_flag,
    uploaded_at: nowIso(),
  };
  answerAttachments.set(att.id, att);
  res.status(201).json(serializeAttachmentMeta(att));
});

app.get("/api/submissions/:id/answers/:qid/attachment", authRequired, (req, res) => {
  const ans = [...studentAnswers.values()].find(
    (a) => a.submission_id === req.params.id && a.question_id === req.params.qid
  );
  const att = ans ? [...answerAttachments.values()].find((x) => x.answer_id === ans.id) : null;
  if (!att) return res.status(404).json({ detail: "No attachment found." });
  sendAttachmentDownload(res, att);
});

app.delete("/api/submissions/:id/answers/:qid/attachment", authRequired, (req, res) => {
  const ans = [...studentAnswers.values()].find(
    (a) => a.submission_id === req.params.id && a.question_id === req.params.qid
  );
  if (ans) {
    for (const [id, x] of answerAttachments.entries()) {
      if (x.answer_id === ans.id) answerAttachments.delete(id);
    }
  }
  res.status(204).send();
});

// --- Assignments ---
app.get("/api/assignments/student/available", requireStudent, (req, res) => {
  const list = [...assignments.values()]
    .filter((a) => a.section_id === req.student.section_id && a.status !== "draft")
    .sort((a, b) => new Date(a.due_at) - new Date(b.due_at))
    .map((a) => {
      const sub = [...assignmentSubmissions.values()].find(
        (s) => s.assignment_id === a.id && s.student_id === req.student.id
      );
      const att = sub ? [...answerAttachments.values()].find((x) => x.assignment_submission_id === sub.id) : null;
      let state = !sub ? "not_started" : sub.status === "in_progress" ? (att ? "draft" : "not_started") : sub.status;
      if ((state === "not_started" || state === "draft") && isAssignmentWindowClosed(a)) state = "closed";
      return {
        id: a.id,
        title: a.title,
        total_marks: a.total_marks,
        due_at: a.due_at,
        cutoff_at: a.cutoff_at,
        status: a.status,
        state,
        is_late: Boolean(sub?.is_late),
        total_score: sub?.total_score ?? null,
      };
    });
  res.json(list);
});

app.get("/api/assignments/student/results", requireStudent, (req, res) => {
  const list = [...assignmentSubmissions.values()]
    .filter((s) => s.student_id === req.student.id && s.status !== "in_progress")
    .sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0))
    .map((s) => {
      const a = assignments.get(s.assignment_id);
      return {
        id: s.id,
        assignment_id: s.assignment_id,
        status: s.status,
        submitted_at: s.submitted_at,
        total_score: s.total_score,
        assignment: { title: a?.title || "Assignment", total_marks: a?.total_marks || 0 },
      };
    });
  res.json(list);
});

app.get("/api/assignments", requireTeacher, (req, res) => {
  let list = [...assignments.values()];
  if (req.user.role !== "admin") list = list.filter((a) => a.teacher_id === req.user.id);
  list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(list.map((a) => getAssignmentWithRelations(a, false)));
});

app.post("/api/assignments", requireTeacher, (req, res) => {
  const b = req.body || {};
  const a = {
    id: uid(),
    title: b.title,
    instructions: b.instructions || "",
    model_answer: b.model_answer || null,
    total_marks: Number(b.total_marks || 20),
    section_id: b.section_id,
    teacher_id: req.user.id,
    due_at: b.due_at || new Date(Date.now() + 7 * 86400_000).toISOString(),
    cutoff_at: b.cutoff_at || null,
    status: "active",
    created_at: nowIso(),
  };
  if (isAssignmentWindowClosed(a)) a.status = "closed";
  assignments.set(a.id, a);
  res.status(201).json(getAssignmentWithRelations(a, false));
});

app.get("/api/assignments/submissions/:sid", authRequired, (req, res) => {
  const sub = assignmentSubmissions.get(req.params.sid);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  res.json(serializeAssignmentSubmission(sub));
});

app.get("/api/assignments/submissions/:sid/evaluation", authRequired, (req, res) => {
  const ev = [...evaluations.values()].find((e) => e.assignment_submission_id === req.params.sid);
  if (!ev) return res.status(404).json({ detail: "Evaluation not ready yet." });
  res.json(serializeEvaluation(ev));
});

app.get("/api/assignments/submissions/:sid/document", authRequired, (req, res) => {
  const att = [...answerAttachments.values()].find((x) => x.assignment_submission_id === req.params.sid);
  if (!att) return res.status(404).json({ detail: "No document uploaded." });
  sendAttachmentDownload(res, att);
});

app.post("/api/assignments/submissions/:sid/override", requireTeacher, (req, res) => {
  const sub = assignmentSubmissions.get(req.params.sid);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  const ev = [...evaluations.values()].find((e) => e.assignment_submission_id === sub.id);
  if (!ev) return res.status(404).json({ detail: "Evaluation not found." });
  ev.total_score = Number(req.body.total_score);
  ev.is_overridden = true;
  ev.override_by = req.user.id;
  ev.override_reason = req.body.override_reason || "";
  sub.total_score = Number(req.body.total_score);
  sub.status = "evaluated";
  res.json(serializeAssignmentSubmission(sub));
});

app.post("/api/assignments/submissions/:sid/regrade", requireTeacher, (req, res) => {
  const sub = assignmentSubmissions.get(req.params.sid);
  if (!sub) return res.status(404).json({ detail: "Submission not found." });
  evaluateAssignmentSubmission(sub.id);
  res.json(serializeAssignmentSubmission(sub));
});

app.get("/api/assignments/:id", authRequired, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  res.json(getAssignmentWithRelations(a, req.user.role === "student"));
});

app.put("/api/assignments/:id", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  const b = req.body || {};
  a.title = b.title ?? a.title;
  a.model_answer = b.model_answer ?? a.model_answer;
  a.due_at = b.due_at ?? a.due_at;
  a.cutoff_at = b.cutoff_at ?? a.cutoff_at;
  if (a.status === "draft") {
    a.instructions = b.instructions ?? a.instructions;
    a.total_marks = Number(b.total_marks ?? a.total_marks);
    a.section_id = b.section_id ?? a.section_id;
  }
  res.json(getAssignmentWithRelations(a, false));
});

app.delete("/api/assignments/:id", requireTeacher, (req, res) => {
  assignments.delete(req.params.id);
  res.status(204).send();
});

app.put("/api/assignments/:id/criteria", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  for (const [id, r] of rubricCriteria.entries()) if (r.assignment_id === a.id) rubricCriteria.delete(id);
  for (const item of req.body?.criteria || []) {
    const rid = uid();
    rubricCriteria.set(rid, {
      id: rid,
      question_id: null,
      assignment_id: a.id,
      criterion_name: item.criterion_name,
      description: item.description,
      keywords: item.keywords,
      marks: Number(item.marks),
      weight: Number(item.weight),
    });
  }
  res.json(getAssignmentWithRelations(a, false));
});

app.patch("/api/assignments/:id/criteria", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  for (const edit of req.body?.edits || []) {
    const r = rubricCriteria.get(edit.id);
    if (r && r.assignment_id === a.id) {
      if (edit.criterion_name) r.criterion_name = edit.criterion_name;
      if (edit.description) r.description = edit.description;
    }
  }
  res.json(getAssignmentWithRelations(a, false));
});

app.post("/api/assignments/:id/generate-rubric", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  for (const [id, r] of rubricCriteria.entries()) if (r.assignment_id === a.id) rubricCriteria.delete(id);
  const generated = generateRubricCriteria(a.instructions, a.model_answer || a.instructions, a.total_marks);
  for (const item of generated) {
    const rid = uid();
    rubricCriteria.set(rid, { id: rid, question_id: null, assignment_id: a.id, ...item });
  }
  res.json(getAssignmentWithRelations(a, false));
});

app.post("/api/assignments/:id/publish", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  const crits = [...rubricCriteria.values()].filter((r) => r.assignment_id === a.id);
  if (crits.length === 0) return res.status(400).json({ detail: "Add at least one marking criterion first." });
  a.status = isAssignmentWindowClosed(a) ? "closed" : "active";
  res.json({ id: a.id, status: a.status, warnings: [] });
});

app.post("/api/assignments/:id/close", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  a.status = "closed";
  res.json(getAssignmentWithRelations(a, false));
});

app.post("/api/assignments/:id/regrade-all", requireTeacher, (req, res) => {
  const targets = [...assignmentSubmissions.values()].filter(
    (s) => s.assignment_id === req.params.id && (s.status === "submitted" || s.status === "grading_failed")
  );
  for (const s of targets) evaluateAssignmentSubmission(s.id);
  res.json({ scheduled: targets.length });
});

app.post("/api/assignments/:id/brief", requireTeacher, upload.single("file"), (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  if (!req.file) return res.status(400).json({ detail: "No file uploaded." });
  for (const [id, x] of answerAttachments.entries()) if (x.assignment_id === a.id) answerAttachments.delete(id);
  const extracted = extractTextFromBuffer(req.file.originalname, req.file.buffer);
  const att = {
    id: uid(),
    answer_id: null,
    assignment_submission_id: null,
    assignment_id: a.id,
    filename: req.file.originalname,
    content_type: extracted.detected_type,
    size_bytes: req.file.size,
    content: req.file.buffer,
    extracted_text: extracted.text,
    extraction_status: extracted.status,
    extraction_error: null,
    word_count: extracted.word_count,
    quality_flag: null,
    uploaded_at: nowIso(),
  };
  answerAttachments.set(att.id, att);
  res.status(201).json({
    filename: att.filename,
    content_type: att.content_type,
    size_bytes: att.size_bytes,
    uploaded_at: att.uploaded_at,
  });
});

app.get("/api/assignments/:id/brief", authRequired, (req, res) => {
  const att = [...answerAttachments.values()].find((x) => x.assignment_id === req.params.id);
  if (!att) return res.status(404).json({ detail: "No assignment brief uploaded." });
  sendAttachmentDownload(res, att);
});

app.delete("/api/assignments/:id/brief", requireTeacher, (req, res) => {
  for (const [id, x] of answerAttachments.entries()) if (x.assignment_id === req.params.id) answerAttachments.delete(id);
  res.status(204).send();
});

app.post("/api/assignments/:id/document", requireStudent, upload.single("file"), (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  if (!req.file) return res.status(400).json({ detail: "No file uploaded." });
  let sub = [...assignmentSubmissions.values()].find(
    (s) => s.assignment_id === a.id && s.student_id === req.student.id
  );
  if (!sub) {
    sub = {
      id: uid(),
      assignment_id: a.id,
      student_id: req.student.id,
      status: "in_progress",
      submitted_at: null,
      raw_score: null,
      total_score: null,
      is_late: false,
      created_at: nowIso(),
    };
    assignmentSubmissions.set(sub.id, sub);
  }
  for (const [id, x] of answerAttachments.entries()) {
    if (x.assignment_submission_id === sub.id) answerAttachments.delete(id);
  }
  const extracted = extractTextFromBuffer(req.file.originalname, req.file.buffer);
  const att = {
    id: uid(),
    answer_id: null,
    assignment_submission_id: sub.id,
    assignment_id: null,
    filename: req.file.originalname,
    content_type: extracted.detected_type,
    size_bytes: req.file.size,
    content: req.file.buffer,
    extracted_text: extracted.text,
    extraction_status: extracted.status,
    extraction_error: extracted.error,
    word_count: extracted.word_count,
    quality_flag: extracted.quality_flag,
    uploaded_at: nowIso(),
  };
  answerAttachments.set(att.id, att);
  res.status(201).json(serializeAssignmentDoc(att));
});

app.delete("/api/assignments/:id/document", requireStudent, (req, res) => {
  const sub = [...assignmentSubmissions.values()].find(
    (s) => s.assignment_id === req.params.id && s.student_id === req.student.id
  );
  if (sub && sub.status === "in_progress") {
    for (const [id, x] of answerAttachments.entries()) {
      if (x.assignment_submission_id === sub.id) answerAttachments.delete(id);
    }
  }
  res.status(204).send();
});

app.post("/api/assignments/:id/turn-in", requireStudent, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  const sub = [...assignmentSubmissions.values()].find(
    (s) => s.assignment_id === a.id && s.student_id === req.student.id
  );
  if (!sub) return res.status(400).json({ detail: "Upload a document before turning in." });
  sub.status = "submitted";
  sub.submitted_at = nowIso();
  sub.is_late = Date.now() > new Date(a.due_at).getTime();
  evaluateAssignmentSubmission(sub.id);
  res.json(serializeAssignmentSubmission(sub));
});

app.get("/api/assignments/:id/my-submission", requireStudent, (req, res) => {
  const sub = [...assignmentSubmissions.values()].find(
    (s) => s.assignment_id === req.params.id && s.student_id === req.student.id
  );
  if (!sub) return res.status(404).json({ detail: "No submission yet." });
  res.json(serializeAssignmentSubmission(sub));
});

app.get("/api/assignments/:id/submissions", requireTeacher, (req, res) => {
  const a = assignments.get(req.params.id);
  if (!a) return res.status(404).json({ detail: "Assignment not found." });
  const roster = [...students.values()]
    .filter((st) => st.section_id === a.section_id)
    .sort((x, y) => x.roll_number.localeCompare(y.roll_number))
    .map((st) => {
      const u = users.get(st.user_id);
      const sub = [...assignmentSubmissions.values()].find(
        (s) => s.assignment_id === a.id && s.student_id === st.id
      );
      const att = sub ? [...answerAttachments.values()].find((x) => x.assignment_submission_id === sub.id) : null;
      const ev = sub ? [...evaluations.values()].find((e) => e.assignment_submission_id === sub.id) : null;
      return {
        student_id: st.id,
        roll_number: st.roll_number,
        full_name: u?.full_name || "Student",
        state: !sub ? "not_started" : sub.status === "in_progress" ? (att ? "draft" : "not_started") : sub.status,
        is_late: Boolean(sub?.is_late),
        raw_score: sub?.raw_score ?? null,
        total_score: sub?.total_score ?? null,
        word_count: att?.word_count ?? null,
        needs_review: Boolean(ev?.needs_review),
        submission_id: sub?.id ?? null,
      };
    });
  res.json(roster);
});

// --- Flashcards ---
app.get("/api/flashcards/decks", requireStudent, (req, res) => {
  const decks = [...flashcardDecks.values()]
    .filter((d) => d.student_id === req.student.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map((d) => ({
      id: d.id,
      title: d.title,
      source_filename: d.source_filename,
      card_count: [...flashcards.values()].filter((c) => c.deck_id === d.id).length,
      created_at: d.created_at,
    }));
  res.json(decks);
});

app.post("/api/flashcards/generate", requireStudent, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ detail: "Upload a study document first." });
  const extracted = extractTextFromBuffer(req.file.originalname, req.file.buffer);
  const title = req.file.originalname.replace(/\.[^.]+$/, "") || "Study flashcards";
  const deck = {
    id: uid(),
    student_id: req.student.id,
    title,
    source_filename: req.file.originalname,
    source_text: extracted.text,
    created_at: nowIso(),
  };
  flashcardDecks.set(deck.id, deck);
  const generated = generateFlashcardsFromText(extracted.text, 12);
  generated.forEach((c, idx) => {
    const cid = uid();
    flashcards.set(cid, { id: cid, deck_id: deck.id, question: c.question, answer: c.answer, order_index: idx });
  });
  res.json({
    id: deck.id,
    title: deck.title,
    source_filename: deck.source_filename,
    card_count: generated.length,
    created_at: deck.created_at,
  });
});

app.get("/api/flashcards/decks/:deckId", requireStudent, (req, res) => {
  const deck = flashcardDecks.get(req.params.deckId);
  if (!deck || deck.student_id !== req.student.id) {
    return res.status(404).json({ detail: "Flashcard deck not found." });
  }
  const cards = [...flashcards.values()]
    .filter((c) => c.deck_id === deck.id)
    .sort((a, b) => a.order_index - b.order_index)
    .map((c) => ({ id: c.id, question: c.question, answer: c.answer }));
  res.json({
    id: deck.id,
    title: deck.title,
    source_filename: deck.source_filename,
    created_at: deck.created_at,
    cards,
  });
});

app.delete("/api/flashcards/decks/:deckId", requireStudent, (req, res) => {
  flashcardDecks.delete(req.params.deckId);
  for (const [id, c] of flashcards.entries()) if (c.deck_id === req.params.deckId) flashcards.delete(id);
  res.json({ deleted: true });
});

// --- Analytics ---
app.get("/api/analytics/overview", requireTeacher, (req, res) => {
  const rows = [];
  for (const e of exams.values()) {
    if (req.user.role !== "admin" && e.teacher_id !== req.user.id) continue;
    const subs = [...submissions.values()].filter((s) => s.exam_id === e.id);
    const evs = subs.filter((s) => s.status === "evaluated" && s.total_score !== null);
    const scores = evs.map((s) => s.total_score);
    const passed = scores.filter((sc) => sc >= e.total_marks * CONFIG.PASS_MARK_FRACTION).length;
    rows.push({
      exam_id: e.id,
      title: e.title,
      subject: e.subject,
      status: e.status,
      total_marks: e.total_marks,
      section_id: e.section_id,
      total_submissions: subs.length,
      evaluated_submissions: evs.length,
      average_score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      highest_score: scores.length ? Math.max(...scores) : 0,
      lowest_score: scores.length ? Math.min(...scores) : 0,
      pass_rate: scores.length ? (passed / scores.length) * 100 : 0,
      assessment_type: "exam",
    });
  }
  for (const a of assignments.values()) {
    if (req.user.role !== "admin" && a.teacher_id !== req.user.id) continue;
    const subs = [...assignmentSubmissions.values()].filter((s) => s.assignment_id === a.id);
    const evs = subs.filter((s) => s.status === "evaluated" && s.total_score !== null);
    const scores = evs.map((s) => s.total_score);
    const passed = scores.filter((sc) => sc >= a.total_marks * CONFIG.PASS_MARK_FRACTION).length;
    rows.push({
      exam_id: a.id,
      title: a.title,
      subject: "Assignment",
      status: a.status,
      total_marks: a.total_marks,
      section_id: a.section_id,
      total_submissions: subs.length,
      evaluated_submissions: evs.length,
      average_score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
      highest_score: scores.length ? Math.max(...scores) : 0,
      lowest_score: scores.length ? Math.min(...scores) : 0,
      pass_rate: scores.length ? (passed / scores.length) * 100 : 0,
      assessment_type: "assignment",
    });
  }
  res.json(rows);
});

app.get("/api/analytics/exam/:id/summary", requireTeacher, (req, res) => {
  const e = exams.get(req.params.id);
  if (!e) return res.status(404).json({ detail: "Exam not found." });
  const subs = [...submissions.values()].filter((s) => s.exam_id === e.id && s.status === "evaluated");
  const scores = subs.map((s) => s.total_score).filter((x) => x !== null);
  const subIds = new Set([...submissions.values()].filter((s) => s.exam_id === e.id).map((s) => s.id));
  const cheating_incidents = [...cheatingLogs.values()].filter((l) => subIds.has(l.submission_id)).length;
  res.json({
    total_submissions: subs.length,
    average_score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
    highest_score: scores.length ? Math.max(...scores) : 0,
    lowest_score: scores.length ? Math.min(...scores) : 0,
    cheating_incidents,
    pass_rate: scores.length
      ? (scores.filter((sc) => sc >= e.total_marks * CONFIG.PASS_MARK_FRACTION).length / scores.length) * 100
      : 0,
  });
});

app.get("/api/analytics/section/:id/performance", requireTeacher, (req, res) => {
  const list = [...exams.values()]
    .filter((e) => e.section_id === req.params.id)
    .map((e) => {
      const subs = [...submissions.values()].filter((s) => s.exam_id === e.id && s.status === "evaluated");
      const scores = subs.map((s) => s.total_score).filter((x) => x !== null);
      return {
        exam_id: e.id,
        title: e.title,
        subject: e.subject,
        total_submissions: subs.length,
        average_score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
        highest_score: scores.length ? Math.max(...scores) : 0,
        lowest_score: scores.length ? Math.min(...scores) : 0,
      };
    });
  res.json(list);
});

app.get("/api/analytics/exam/:id/suspicious", requireTeacher, (req, res) => {
  const subs = [...submissions.values()].filter((s) => s.exam_id === req.params.id);
  const out = [];
  for (const s of subs) {
    const logs = [...cheatingLogs.values()]
      .filter((l) => l.submission_id === s.id)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    if (logs.length >= 1) {
      const st = students.get(s.student_id);
      const u = st ? users.get(st.user_id) : null;
      out.push({
        student_id: st?.id,
        roll_number: st?.roll_number,
        full_name: u?.full_name || "Student",
        email: u?.email || "",
        submission_id: s.id,
        warning_count: logs.length,
        events: logs,
      });
    }
  }
  out.sort((a, b) => b.warning_count - a.warning_count);
  res.json(out);
});

app.get("/api/analytics/exam/:id/export-:format", requireTeacher, (req, res) => {
  const e = exams.get(req.params.id);
  if (!e) return res.status(404).json({ detail: "Exam not found." });
  const subs = [...submissions.values()].filter((s) => s.exam_id === e.id);
  const header = ["Roll Number", "Student Name", "Email", "Status", "Score", "Total Marks", "Warnings"];
  const rows = subs.map((s) => {
    const st = students.get(s.student_id);
    const u = st ? users.get(st.user_id) : null;
    return [st?.roll_number, u?.full_name, u?.email, s.status, s.total_score ?? "", e.total_marks, s.warning_count || 0]
      .map(csvEscape)
      .join(",");
  });
  const csv = [header.join(","), ...rows].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="exam_${e.id}_results.csv"`);
  res.send(csv);
});

// --- Admin ---
function computeAdminAnalytics() {
  const rows = [];
  for (const e of exams.values()) {
    const t = users.get(e.teacher_id);
    const subs = [...submissions.values()].filter((s) => s.exam_id === e.id);
    const evs = subs.filter((s) => s.status === "evaluated" && s.total_score !== null);
    const avg = evs.length ? Number((evs.reduce((a, s) => a + s.total_score, 0) / evs.length).toFixed(2)) : null;
    rows.push({
      id: e.id,
      kind: "exam",
      title: e.title,
      teacher_name: t?.full_name || "Teacher",
      status: e.status,
      total_marks: e.total_marks,
      submission_count: subs.length,
      evaluated_count: evs.length,
      avg_score: avg,
      avg_percent: avg !== null && e.total_marks > 0 ? Number(((avg / e.total_marks) * 100).toFixed(1)) : null,
      pass_rate_percent: evs.length
        ? Number(((evs.filter((s) => s.total_score >= e.total_marks * CONFIG.PASS_MARK_FRACTION).length / evs.length) * 100).toFixed(1))
        : null,
    });
  }
  for (const a of assignments.values()) {
    const t = users.get(a.teacher_id);
    const subs = [...assignmentSubmissions.values()].filter((s) => s.assignment_id === a.id);
    const evs = subs.filter((s) => s.status === "evaluated" && s.total_score !== null);
    const avg = evs.length ? Number((evs.reduce((acc, s) => acc + s.total_score, 0) / evs.length).toFixed(2)) : null;
    rows.push({
      id: a.id,
      kind: "assignment",
      title: a.title,
      teacher_name: t?.full_name || "Teacher",
      status: a.status,
      total_marks: a.total_marks,
      submission_count: subs.length,
      evaluated_count: evs.length,
      avg_score: avg,
      avg_percent: avg !== null && a.total_marks > 0 ? Number(((avg / a.total_marks) * 100).toFixed(1)) : null,
      pass_rate_percent: evs.length
        ? Number(((evs.filter((s) => s.total_score >= a.total_marks * CONFIG.PASS_MARK_FRACTION).length / evs.length) * 100).toFixed(1))
        : null,
    });
  }
  return rows;
}

app.get("/api/admin/overview", requireAdmin, (_req, res) => {
  const allUsers = [...users.values()];
  const examSubs = [...submissions.values()];
  const assignSubs = [...assignmentSubmissions.values()];
  const needsReview = [...evaluations.values()].filter((e) => e.needs_review).length;
  res.json({
    users: {
      total: allUsers.length,
      admins: allUsers.filter((u) => u.role === "admin").length,
      teachers: allUsers.filter((u) => u.role === "teacher").length,
      students: allUsers.filter((u) => u.role === "student").length,
      active: allUsers.filter((u) => u.is_active).length,
      inactive: allUsers.filter((u) => !u.is_active).length,
    },
    academic: {
      sections: sections.size,
      exams: exams.size,
      active_exams: [...exams.values()].filter((e) => e.status === "active").length,
      assignments: assignments.size,
      active_assignments: [...assignments.values()].filter((a) => a.status === "active").length,
    },
    submissions: {
      total: examSubs.length + assignSubs.length,
      exam_submissions: examSubs.length,
      assignment_submissions: assignSubs.length,
      evaluated:
        examSubs.filter((s) => s.status === "evaluated").length +
        assignSubs.filter((s) => s.status === "evaluated").length,
      grading_failed:
        examSubs.filter((s) => s.status === "grading_failed").length +
        assignSubs.filter((s) => s.status === "grading_failed").length,
      needs_review: needsReview,
      pending:
        examSubs.filter((s) => s.status === "submitted").length +
        assignSubs.filter((s) => s.status === "submitted").length,
    },
    proctoring_violations: cheatingLogs.size,
    ai_provider: "In-Memory Engine (Demo Mode)",
    system_health: {
      database: "in-memory",
      max_upload_mb: Math.round((CONFIG.MAX_UPLOAD_BYTES / (1024 * 1024)) * 10) / 10,
      max_pdf_pages: CONFIG.MAX_PDF_PAGES,
      cheating_warning_limit: CONFIG.CHEATING_WARNING_LIMIT,
      pass_mark_percent: Math.round(CONFIG.PASS_MARK_FRACTION * 100),
      min_submission_words: CONFIG.MIN_SUBMISSION_WORDS,
    },
  });
});

app.get("/api/admin/users", requireAdmin, (req, res) => {
  const { role, search } = req.query;
  let list = [...users.values()];
  if (role) list = list.filter((u) => u.role === role);
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }
  list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(list.map(publicUser));
});

app.post("/api/admin/users", requireAdmin, (req, res) => {
  const { email, password, full_name, role } = req.body || {};
  const normalized = String(email || "").trim().toLowerCase();
  if ([...users.values()].some((u) => u.email.toLowerCase() === normalized)) {
    return res.status(400).json({ detail: "That email is already registered." });
  }
  const user = {
    id: uid(),
    email: normalized,
    password_hash: hashPassword(password || "Temp1234"),
    full_name: (full_name || "").trim(),
    role: role || "teacher",
    is_active: true,
    created_at: nowIso(),
  };
  users.set(user.id, user);
  res.status(201).json(publicUser(user));
});

app.patch("/api/admin/users/:id", requireAdmin, (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ detail: "User not found." });
  if (req.body.full_name) user.full_name = req.body.full_name.trim();
  if (req.body.role) user.role = req.body.role;
  if (typeof req.body.is_active === "boolean") user.is_active = req.body.is_active;
  res.json(publicUser(user));
});

app.post("/api/admin/users/:id/reset-password", requireAdmin, (req, res) => {
  const user = users.get(req.params.id);
  if (!user) return res.status(404).json({ detail: "User not found." });
  user.password_hash = hashPassword(req.body.new_password);
  res.status(204).send();
});

app.delete("/api/admin/users/:id", requireAdmin, (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ detail: "You cannot delete your own account." });
  }
  users.delete(req.params.id);
  res.status(204).send();
});

app.get("/api/admin/grading-issues", requireAdmin, (_req, res) => {
  const issues = [];
  for (const s of submissions.values()) {
    const ev = [...evaluations.values()].find((e) => e.submission_id === s.id);
    if (s.status === "grading_failed" || ev?.needs_review) {
      const e = exams.get(s.exam_id);
      const st = students.get(s.student_id);
      const u = st ? users.get(st.user_id) : null;
      issues.push({
        id: s.id,
        kind: "exam",
        target_id: e?.id,
        title: e?.title || "Exam",
        student_name: u?.full_name || "Student",
        student_email: u?.email || "",
        status: s.status,
        needs_review: Boolean(ev?.needs_review),
        review_reason: ev?.review_reason || null,
        submitted_at: s.submitted_at,
      });
    }
  }
  res.json(issues);
});

app.post("/api/admin/regrade-failed", requireAdmin, (_req, res) => {
  res.json({ scheduled_exams: 0, scheduled_assignments: 0, total_scheduled: 0 });
});

app.post("/api/admin/grading-issues/:kind/:id/retry", requireAdmin, (req, res) => {
  if (req.params.kind === "exam") evaluateExamSubmission(req.params.id);
  else evaluateAssignmentSubmission(req.params.id);
  res.json({ scheduled: 1 });
});

app.get("/api/admin/proctoring-logs", requireAdmin, (_req, res) => {
  const rows = [...cheatingLogs.values()]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .map((l) => {
      const s = submissions.get(l.submission_id);
      const e = s ? exams.get(s.exam_id) : null;
      const st = s ? students.get(s.student_id) : null;
      const u = st ? users.get(st.user_id) : null;
      return {
        id: l.id,
        submission_id: l.submission_id,
        exam_id: e?.id,
        exam_title: e?.title || "Exam",
        student_name: u?.full_name || "Student",
        student_email: u?.email || "",
        event_type: l.event_type,
        event_data: l.event_data,
        warning_count: l.warning_count,
        submission_status: s?.status || "submitted",
        timestamp: l.timestamp,
      };
    });
  res.json(rows);
});

app.get("/api/admin/analytics", requireAdmin, (_req, res) => res.json(computeAdminAnalytics()));

app.get("/api/admin/analytics/export", requireAdmin, (_req, res) => {
  const header = ["Type", "Title", "Teacher", "Status", "Total Marks", "Submissions", "Evaluated", "Avg Score", "Avg %", "Pass Rate %"];
  const rows = computeAdminAnalytics().map((r) =>
    [r.kind, r.title, r.teacher_name, r.status, r.total_marks, r.submission_count, r.evaluated_count, r.avg_score ?? "", r.avg_percent ?? "", r.pass_rate_percent ?? ""]
      .map(csvEscape)
      .join(",")
  );
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="plixor-platform-report.csv"');
  res.send([header.join(","), ...rows].join("\n"));
});

app.post("/api/admin/exams/:id/close", requireAdmin, (req, res) => {
  const e = exams.get(req.params.id);
  if (!e) return res.status(404).json({ detail: "Exam not found." });
  e.status = "completed";
  res.json({ id: e.id, status: e.status });
});

app.get("/api/admin/activity", requireAdmin, (_req, res) => {
  res.json({
    sections: [...sections.values()].map((s) => ({
      id: s.id,
      name: s.name,
      department: s.department,
      semester: s.semester,
      teacher_name: users.get(s.teacher_id)?.full_name || "Teacher",
    })),
    exams: [...exams.values()].map((e) => ({
      id: e.id,
      title: e.title,
      subject: e.subject,
      status: e.status,
      total_marks: e.total_marks,
      teacher_name: users.get(e.teacher_id)?.full_name || "Teacher",
    })),
    assignments: [...assignments.values()].map((a) => ({
      id: a.id,
      title: a.title,
      status: a.status,
      total_marks: a.total_marks,
      teacher_name: users.get(a.teacher_id)?.full_name || "Teacher",
    })),
  });
});

// --- Frontend Serving (Vite middleware in dev, static dist in prod) ---
async function startServer() {
  const frontendRoot = path.join(__dirname, "frontend");
  const distDir = path.join(frontendRoot, "dist");

  if (IS_PROD && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) return res.status(404).json({ detail: "Not found." });
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { pathToFileURL } = await import("url");
    const viteEntry = pathToFileURL(path.join(frontendRoot, "node_modules/vite/dist/node/index.js")).href;
    const { createServer: createViteServer } = await import(viteEntry);
    const vite = await createViteServer({
      root: frontendRoot,
      configFile: path.join(frontendRoot, "vite.config.js"),
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PLIXOR running on http://0.0.0.0:${PORT} (${IS_PROD ? "production" : "development"})`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start PLIXOR server:", err);
  process.exit(1);
});
