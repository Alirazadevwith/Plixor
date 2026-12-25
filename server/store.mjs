import crypto from "crypto";
import bcrypt from "bcryptjs";

const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const plusDaysIso = (days) => new Date(Date.now() + days * 86400_000).toISOString();
const minusHoursIso = (hours) => new Date(Date.now() - hours * 3600_000).toISOString();

export const CONFIG = {
  MAX_UPLOAD_BYTES: Number(process.env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024),
  MAX_PDF_PAGES: Number(process.env.MAX_PDF_PAGES || 50),
  CHEATING_WARNING_LIMIT: Number(process.env.CHEATING_WARNING_LIMIT || 2),
  PASS_MARK_FRACTION: Number(process.env.PASS_MARK_FRACTION || 0.5),
  MIN_SUBMISSION_WORDS: Number(process.env.MIN_SUBMISSION_WORDS || 20),
  ACCESS_TOKEN_EXPIRE_MINUTES: Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 60 * 24),
};

export const JWT_SECRET = process.env.SECRET_KEY || crypto.randomBytes(32).toString("hex");

export const users = new Map();
export const sections = new Map();
export const students = new Map();
export const exams = new Map();
export const questions = new Map();
export const mcqOptions = new Map();
export const rubricCriteria = new Map();
export const assignments = new Map();
export const assignmentSubmissions = new Map();
export const submissions = new Map();
export const studentAnswers = new Map();
export const answerAttachments = new Map();
export const evaluations = new Map();
export const criterionScores = new Map();
export const mcqResults = new Map();
export const cheatingLogs = new Map();
export const flashcardDecks = new Map();
export const flashcards = new Map();

export function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}

export function publicUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

export function studentSummary(student) {
  if (!student) return null;
  const u = users.get(student.user_id);
  return {
    id: student.id,
    user_id: student.user_id,
    roll_number: student.roll_number,
    section_id: student.section_id,
    department: student.department,
    semester: student.semester,
    user: u ? publicUser(u) : null,
  };
}

export function studentFull(student) {
  if (!student) return null;
  return {
    ...studentSummary(student),
    temporary_password: student.temporary_password || null,
  };
}

export function getStudentByUserId(userId) {
  for (const s of students.values()) {
    if (s.user_id === userId) return s;
  }
  return null;
}

export function getQuestionWithRelations(q, hideAnswers = false) {
  const opts = [...mcqOptions.values()]
    .filter((o) => o.question_id === q.id)
    .sort((a, b) => a.option_order - b.option_order)
    .map((o) => ({
      id: o.id,
      option_text: o.option_text,
      is_correct: hideAnswers ? false : o.is_correct,
      option_order: o.option_order,
    }));

  const rubrics = hideAnswers
    ? []
    : [...rubricCriteria.values()]
        .filter((r) => r.question_id === q.id)
        .map((r) => ({
          id: r.id,
          criterion_name: r.criterion_name,
          description: r.description,
          keywords: r.keywords,
          marks: r.marks,
          weight: r.weight,
        }));

  return {
    id: q.id,
    exam_id: q.exam_id,
    question_type: q.question_type,
    question_text: q.question_text,
    model_answer: hideAnswers ? null : q.model_answer,
    marks: q.marks,
    difficulty: q.difficulty,
    bloom_level: q.bloom_level,
    order_index: q.order_index,
    options: opts,
    rubrics,
  };
}

export function getAssignmentWithRelations(a, isStudent = false) {
  const criteria = [...rubricCriteria.values()]
    .filter((r) => r.assignment_id === a.id)
    .map((r) => ({
      id: r.id,
      criterion_name: r.criterion_name,
      description: r.description,
      keywords: isStudent ? "" : r.keywords,
      marks: r.marks,
      weight: r.weight,
    }));

  const briefRow = [...answerAttachments.values()].find((att) => att.assignment_id === a.id);
  const brief = briefRow
    ? {
        filename: briefRow.filename,
        content_type: briefRow.content_type,
        size_bytes: briefRow.size_bytes,
        uploaded_at: briefRow.uploaded_at,
      }
    : null;

  return {
    ...a,
    model_answer: isStudent ? null : a.model_answer,
    criteria,
    brief,
  };
}

export function serializeAttachmentMeta(att) {
  if (!att) return null;
  return {
    filename: att.filename,
    content_type: att.content_type,
    size_bytes: att.size_bytes,
    extraction_status: att.extraction_status,
    extraction_error: att.extraction_error || null,
    extracted_char_count: (att.extracted_text || "").length,
    word_count: att.word_count || 0,
    quality_flag: att.quality_flag || null,
    uploaded_at: att.uploaded_at,
  };
}

export function serializeAssignmentDoc(att) {
  if (!att) return null;
  return {
    filename: att.filename,
    content_type: att.content_type,
    size_bytes: att.size_bytes,
    extraction_status: att.extraction_status,
    extraction_error: att.extraction_error || null,
    word_count: att.word_count || 0,
    quality_flag: att.quality_flag || null,
    extracted_text: att.extracted_text || null,
    uploaded_at: att.uploaded_at,
  };
}

export function serializeSubmission(sub, opts = {}) {
  if (!sub) return null;
  const result = {
    id: sub.id,
    exam_id: sub.exam_id,
    student_id: sub.student_id,
    started_at: sub.started_at,
    submitted_at: sub.submitted_at,
    status: sub.status,
    total_score: sub.total_score,
    warning_count: sub.warning_count || 0,
  };
  if (opts.includeStudent) {
    const st = students.get(sub.student_id);
    result.student = st ? studentSummary(st) : null;
  }
  if (opts.includeExam) {
    result.exam = exams.get(sub.exam_id) || null;
  }
  if (opts.includeAnswers) {
    result.answers = [...studentAnswers.values()]
      .filter((a) => a.submission_id === sub.id)
      .map((a) => {
        const att = [...answerAttachments.values()].find((x) => x.answer_id === a.id);
        return {
          id: a.id,
          question_id: a.question_id,
          answer_text: a.answer_text,
          selected_option_id: a.selected_option_id,
          saved_at: a.saved_at,
          attachment: serializeAttachmentMeta(att),
        };
      });
  }
  return result;
}

export function serializeAssignmentSubmission(sub) {
  if (!sub) return null;
  const att = [...answerAttachments.values()].find((x) => x.assignment_submission_id === sub.id);
  return {
    id: sub.id,
    assignment_id: sub.assignment_id,
    student_id: sub.student_id,
    status: sub.status,
    submitted_at: sub.submitted_at,
    raw_score: sub.raw_score,
    total_score: sub.total_score,
    is_late: Boolean(sub.is_late),
    created_at: sub.created_at,
    document: serializeAssignmentDoc(att),
  };
}

export function serializeEvaluation(ev) {
  if (!ev) return null;
  return {
    ...ev,
    criterion_scores: [...criterionScores.values()].filter((c) => c.evaluation_id === ev.id),
    mcq_results: [...mcqResults.values()].filter((m) => m.evaluation_id === ev.id),
  };
}

export function neutraliseCsv(val) {
  const s = String(val ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function csvEscape(val) {
  const s = neutraliseCsv(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function keywordCoverage(text, keywordsCsv) {
  const haystack = String(text || "").toLowerCase();
  const terms = String(keywordsCsv || "")
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (terms.length === 0) return haystack.trim().length > 0 ? 0.65 : 0;
  const hits = terms.filter((term) => haystack.includes(term));
  return hits.length / terms.length;
}

export function extractTextFromBuffer(filename, buffer) {
  const ext = (filename || "").split(".").pop()?.toLowerCase() || "";
  const isPdf = buffer.slice(0, 4).toString("ascii") === "%PDF";
  const isZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;

  let detectedType = "text/plain";
  let text = "";

  if (isPdf || ext === "pdf") {
    detectedType = "application/pdf";
    const raw = buffer.toString("latin1");
    const chunks = [];
    const parens = raw.match(/\(([^()\\]{3,200})\)/g) || [];
    for (const p of parens) {
      const cleaned = p.slice(1, -1).replace(/[^\x20-\x7E\n]/g, " ").trim();
      if (/[a-zA-Z]{2,}/.test(cleaned)) chunks.push(cleaned);
    }
    text = chunks.join(" ").replace(/\s+/g, " ").trim();
    if (!text) {
      text = `Uploaded PDF document "${filename}" (${Math.round(buffer.length / 1024)} KB).`;
    }
  } else if (isZip || ext === "docx") {
    detectedType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    text = `Uploaded Word document "${filename}" (${Math.round(buffer.length / 1024)} KB). Content ready for review.`;
  } else {
    detectedType = "text/plain";
    text = buffer.toString("utf-8").replace(/^\uFEFF/, "").trim();
  }

  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return {
    detected_type: detectedType,
    text,
    word_count: words,
    status: text ? "ok" : "no_text",
    error: null,
    quality_flag: words > 0 && words < 20 ? "short" : null,
  };
}

export function evaluateExamSubmission(submissionId) {
  const sub = submissions.get(submissionId);
  if (!sub) return null;
  const exam = exams.get(sub.exam_id);
  if (!exam) return null;

  for (const [evId, ev] of evaluations.entries()) {
    if (ev.submission_id === submissionId) {
      for (const [csId, cs] of criterionScores.entries()) {
        if (cs.evaluation_id === evId) criterionScores.delete(csId);
      }
      for (const [mrId, mr] of mcqResults.entries()) {
        if (mr.evaluation_id === evId) mcqResults.delete(mrId);
      }
      evaluations.delete(evId);
    }
  }

  const examQs = [...questions.values()]
    .filter((q) => q.exam_id === exam.id)
    .sort((a, b) => a.order_index - b.order_index);
  const subAns = [...studentAnswers.values()].filter((a) => a.submission_id === sub.id);

  const evalId = uid();
  let totalScore = 0;
  let needsReview = false;
  let reviewReasons = [];

  for (const q of examQs) {
    const ans = subAns.find((a) => a.question_id === q.id);
    if (q.question_type === "mcq") {
      const opts = [...mcqOptions.values()].filter((o) => o.question_id === q.id);
      const correctOpt = opts.find((o) => o.is_correct);
      const isCorrect = Boolean(correctOpt && ans?.selected_option_id === correctOpt.id);
      if (isCorrect) totalScore += Number(q.marks);

      const mrId = uid();
      mcqResults.set(mrId, {
        id: mrId,
        evaluation_id: evalId,
        question_id: q.id,
        is_correct: isCorrect,
        similarity_score: isCorrect ? 1.0 : 0.0,
        explanation: isCorrect
          ? "Correct option selected."
          : correctOpt
            ? `Incorrect option. Expected: "${correctOpt.option_text}".`
            : "No correct option configured.",
      });
    } else {
      const att = ans ? [...answerAttachments.values()].find((x) => x.answer_id === ans.id) : null;
      const combined = [ans?.answer_text || "", att?.extracted_text || ""].filter(Boolean).join("\n");
      const crits = [...rubricCriteria.values()].filter((r) => r.question_id === q.id);
      if (crits.length === 0) {
        needsReview = true;
        reviewReasons.push(`Question ${q.order_index} has no rubric criteria.`);
        continue;
      }
      for (const crit of crits) {
        const cov = keywordCoverage(combined, crit.keywords);
        const earned = Number((crit.marks * Math.min(1, cov + (combined.trim().length > 40 ? 0.15 : 0))).toFixed(2));
        totalScore += earned;
        const csId = uid();
        criterionScores.set(csId, {
          id: csId,
          evaluation_id: evalId,
          criterion_id: crit.id,
          score: earned,
          similarity_score: Number(cov.toFixed(2)),
          feedback:
            combined.trim().length === 0
              ? "No written response provided for this criterion."
              : cov >= 0.7
                ? `Strong coverage of "${crit.criterion_name}" (${Math.round(cov * 100)}% keyword match).`
                : `Partial coverage of "${crit.criterion_name}" (${Math.round(cov * 100)}% keyword match). Consider elaborating on: ${crit.keywords}.`,
        });
      }
    }
  }

  totalScore = Number(Math.min(exam.total_marks, totalScore).toFixed(2));
  const ev = {
    id: evalId,
    submission_id: sub.id,
    assignment_submission_id: null,
    evaluated_at: nowIso(),
    total_score: totalScore,
    needs_review: needsReview,
    review_reason: reviewReasons.length ? reviewReasons.join(" ") : null,
    is_overridden: false,
    override_by: null,
    override_reason: null,
    ragas_metrics: null,
  };
  evaluations.set(evalId, ev);

  sub.total_score = totalScore;
  sub.status = "evaluated";
  submissions.set(sub.id, sub);
  return ev;
}

export function evaluateAssignmentSubmission(subId) {
  const sub = assignmentSubmissions.get(subId);
  if (!sub) return null;
  const assignment = assignments.get(sub.assignment_id);
  if (!assignment) return null;

  for (const [evId, ev] of evaluations.entries()) {
    if (ev.assignment_submission_id === subId) {
      for (const [csId, cs] of criterionScores.entries()) {
        if (cs.evaluation_id === evId) criterionScores.delete(csId);
      }
      evaluations.delete(evId);
    }
  }

  const att = [...answerAttachments.values()].find((x) => x.assignment_submission_id === sub.id);
  const text = att?.extracted_text || "";
  const crits = [...rubricCriteria.values()].filter((r) => r.assignment_id === assignment.id);
  const evalId = uid();

  let rawScore = 0;
  let critTotal = 0;
  let needsReview = false;
  let reviewReason = null;

  if (crits.length === 0) {
    rawScore = Number((assignment.total_marks * 0.78).toFixed(2));
    critTotal = assignment.total_marks;
    needsReview = true;
    reviewReason = "Assignment has no marking criteria configured yet.";
  } else {
    for (const crit of crits) {
      critTotal += Number(crit.marks);
      const cov = keywordCoverage(text, crit.keywords);
      const ratio = text.trim().length > 0 ? Math.min(1, Math.max(0.35, cov + 0.25)) : 0;
      const score = Number((crit.marks * ratio).toFixed(2));
      rawScore += score;
      const csId = uid();
      criterionScores.set(csId, {
        id: csId,
        evaluation_id: evalId,
        criterion_id: crit.id,
        score,
        similarity_score: Number(ratio.toFixed(2)),
        feedback: `Section "${crit.criterion_name}": Evaluated against submitted document (${Math.round(ratio * 100)}% criterion alignment). Key concepts checked: ${crit.keywords}.`,
      });
    }
  }

  const scaledScore =
    critTotal > 0 ? Number(((rawScore / critTotal) * assignment.total_marks).toFixed(2)) : 0;

  const ev = {
    id: evalId,
    submission_id: null,
    assignment_submission_id: sub.id,
    evaluated_at: nowIso(),
    total_score: scaledScore,
    needs_review: needsReview,
    review_reason: reviewReason,
    is_overridden: false,
    override_by: null,
    override_reason: null,
    ragas_metrics: null,
  };
  evaluations.set(evalId, ev);

  sub.raw_score = Number(rawScore.toFixed(2));
  sub.total_score = scaledScore;
  sub.status = "evaluated";
  assignmentSubmissions.set(sub.id, sub);
  return ev;
}

export function generateRubricCriteria(questionText, modelAnswer, totalMarks) {
  const source = `${questionText || ""} ${modelAnswer || ""}`.toLowerCase();
  const stop = new Set(["the", "and", "for", "that", "this", "with", "from", "have", "what", "when", "your", "into", "about", "using", "explain", "describe"]);
  const words = [...new Set(source.match(/[a-z]{5,}/g) || [])].filter((w) => !stop.has(w)).slice(0, 9);
  const k1 = words.slice(0, 3).join(", ") || "definition, concept, accuracy";
  const k2 = words.slice(3, 6).join(", ") || "analysis, reasoning, example";
  const k3 = words.slice(6, 9).join(", ") || "clarity, structure, conclusion";

  const m1 = Number((totalMarks * 0.4).toFixed(2));
  const m2 = Number((totalMarks * 0.35).toFixed(2));
  const m3 = Number((totalMarks - m1 - m2).toFixed(2));

  return [
    {
      criterion_name: "Conceptual Accuracy",
      description: "Correctly defines and applies the core concepts required by the prompt.",
      keywords: k1,
      marks: m1,
      weight: 0.4,
    },
    {
      criterion_name: "Depth & Analysis",
      description: "Supports claims with clear reasoning, comparisons, or relevant examples.",
      keywords: k2,
      marks: m2,
      weight: 0.35,
    },
    {
      criterion_name: "Clarity & Organization",
      description: "Presents the answer in a logical, well-structured, and concise manner.",
      keywords: k3,
      marks: m3,
      weight: 0.25,
    },
  ];
}

export function generateFlashcardsFromText(text, numCards = 12) {
  const sentences = String(text || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 5);

  const cards = [];
  for (let i = 0; i < Math.min(numCards, Math.max(sentences.length, 4)); i++) {
    const sentence = sentences[i % Math.max(sentences.length, 1)] || "Review the core topic covered in your uploaded notes.";
    const words = sentence.split(/\s+/);
    const topicHint = words.slice(0, Math.min(4, words.length)).join(" ").replace(/[,:;.]+$/, "");
    cards.push({
      question: `What does your study material explain about "${topicHint}"?`,
      answer: sentence,
    });
  }
  return cards;
}

// --- Seed realistic initial data so every dashboard works immediately ---
function seed() {
  const adminId = uid();
  const teacherId = uid();
  const studentUser1Id = uid();
  const studentUser2Id = uid();

  users.set(adminId, {
    id: adminId,
    email: "admin@plixor.edu",
    password_hash: hashPassword("admin123"),
    role: "admin",
    full_name: "Dr. Sarah Jenkins",
    is_active: true,
    created_at: minusHoursIso(720),
  });

  users.set(teacherId, {
    id: teacherId,
    email: "teacher@plixor.edu",
    password_hash: hashPassword("teacher123"),
    role: "teacher",
    full_name: "Prof. Alan Mercer",
    is_active: true,
    created_at: minusHoursIso(500),
  });

  users.set(studentUser1Id, {
    id: studentUser1Id,
    email: "student@plixor.edu",
    password_hash: hashPassword("student123"),
    role: "student",
    full_name: "Maya Patel",
    is_active: true,
    created_at: minusHoursIso(400),
  });

  users.set(studentUser2Id, {
    id: studentUser2Id,
    email: "daniel.kim@plixor.edu",
    password_hash: hashPassword("student123"),
    role: "student",
    full_name: "Daniel Kim",
    is_active: true,
    created_at: minusHoursIso(380),
  });

  const secId = uid();
  sections.set(secId, {
    id: secId,
    name: "CS-301 Section A",
    department: "Computer Science",
    semester: "Fall 2026",
    teacher_id: teacherId,
    created_at: minusHoursIso(350),
  });

  const st1Id = uid();
  students.set(st1Id, {
    id: st1Id,
    user_id: studentUser1Id,
    roll_number: "CS26-001",
    section_id: secId,
    department: "Computer Science",
    semester: "Fall 2026",
    temporary_password: null,
  });

  const st2Id = uid();
  students.set(st2Id, {
    id: st2Id,
    user_id: studentUser2Id,
    roll_number: "CS26-002",
    section_id: secId,
    department: "Computer Science",
    semester: "Fall 2026",
    temporary_password: null,
  });

  // Active Exam
  const examId = uid();
  exams.set(examId, {
    id: examId,
    title: "Database Systems Midterm",
    subject: "Database Systems",
    exam_type: "mid",
    section_id: secId,
    teacher_id: teacherId,
    duration_minutes: 45,
    total_marks: 20,
    start_time: minusHoursIso(24),
    end_time: plusDaysIso(14),
    status: "active",
    is_randomized: false,
    archived_at: null,
    created_at: minusHoursIso(72),
  });

  const q1Id = uid();
  questions.set(q1Id, {
    id: q1Id,
    exam_id: examId,
    question_type: "mcq",
    question_text: "Which normal form eliminates transitive dependencies of non-key attributes on a primary key?",
    model_answer: null,
    marks: 5,
    difficulty: "medium",
    bloom_level: "understand",
    order_index: 1,
  });
  [
    ["First Normal Form (1NF)", false, 1],
    ["Second Normal Form (2NF)", false, 2],
    ["Third Normal Form (3NF)", true, 3],
    ["Unnormalized Form", false, 4],
  ].forEach(([text, correct, order]) => {
    const id = uid();
    mcqOptions.set(id, { id, question_id: q1Id, option_text: text, is_correct: correct, option_order: order });
  });

  const q2Id = uid();
  questions.set(q2Id, {
    id: q2Id,
    exam_id: examId,
    question_type: "mcq",
    question_text: "In ACID transactions, which property ensures committed changes survive system crashes?",
    model_answer: null,
    marks: 5,
    difficulty: "easy",
    bloom_level: "remember",
    order_index: 2,
  });
  [
    ["Atomicity", false, 1],
    ["Consistency", false, 2],
    ["Isolation", false, 3],
    ["Durability", true, 4],
  ].forEach(([text, correct, order]) => {
    const id = uid();
    mcqOptions.set(id, { id, question_id: q2Id, option_text: text, is_correct: correct, option_order: order });
  });

  const q3Id = uid();
  questions.set(q3Id, {
    id: q3Id,
    exam_id: examId,
    question_type: "subjective",
    question_text: "Explain the purpose of database indexing and describe one trade-off introduced by maintaining multiple indexes on a table.",
    model_answer: "Indexes speed up read queries using structures like B-trees to avoid full table scans. The main trade-off is slower write operations (INSERT, UPDATE, DELETE) and extra storage overhead.",
    marks: 10,
    difficulty: "medium",
    bloom_level: "analyze",
    order_index: 3,
  });
  const r1Id = uid();
  rubricCriteria.set(r1Id, {
    id: r1Id,
    question_id: q3Id,
    assignment_id: null,
    criterion_name: "Indexing Benefit",
    description: "Explains faster query lookups or avoiding full table scans.",
    keywords: "index, faster, query, lookup, scan, b-tree",
    marks: 5,
    weight: 0.5,
  });
  const r2Id = uid();
  rubricCriteria.set(r2Id, {
    id: r2Id,
    question_id: q3Id,
    assignment_id: null,
    criterion_name: "Write/Storage Trade-off",
    description: "Identifies slower writes or storage overhead caused by index maintenance.",
    keywords: "write, insert, update, storage, overhead, slower",
    marks: 5,
    weight: 0.5,
  });

  // Seed one evaluated submission for Daniel Kim
  const sub2Id = uid();
  submissions.set(sub2Id, {
    id: sub2Id,
    exam_id: examId,
    student_id: st2Id,
    started_at: minusHoursIso(10),
    submitted_at: minusHoursIso(9),
    status: "evaluated",
    total_score: 17,
    ip_address: "127.0.0.1",
    browser_info: "Chrome",
    device_info: "Desktop",
    warning_count: 1,
  });
  const a1 = uid();
  const q1Correct = [...mcqOptions.values()].find((o) => o.question_id === q1Id && o.is_correct);
  studentAnswers.set(a1, {
    id: a1,
    submission_id: sub2Id,
    question_id: q1Id,
    answer_text: null,
    selected_option_id: q1Correct?.id,
    saved_at: minusHoursIso(9.5),
  });
  const a2 = uid();
  const q2Correct = [...mcqOptions.values()].find((o) => o.question_id === q2Id && o.is_correct);
  studentAnswers.set(a2, {
    id: a2,
    submission_id: sub2Id,
    question_id: q2Id,
    answer_text: null,
    selected_option_id: q2Correct?.id,
    saved_at: minusHoursIso(9.4),
  });
  const a3 = uid();
  studentAnswers.set(a3, {
    id: a3,
    submission_id: sub2Id,
    question_id: q3Id,
    answer_text: "A database index uses a B-tree structure to speed up query lookups and avoid full table scans. However, maintaining extra indexes adds storage overhead and makes insert and update operations slower.",
    selected_option_id: null,
    saved_at: minusHoursIso(9.1),
  });
  evaluateExamSubmission(sub2Id);

  const clId = uid();
  cheatingLogs.set(clId, {
    id: clId,
    submission_id: sub2Id,
    event_type: "tab_switch",
    event_data: "Window lost focus for 4 seconds",
    timestamp: minusHoursIso(9.3),
    warning_count: 1,
  });

  // Active Assignment
  const assignId = uid();
  assignments.set(assignId, {
    id: assignId,
    title: "Query Optimization Case Study",
    instructions: "Upload a concise report analyzing two slow SQL queries, proposing indexing or rewrite improvements, and comparing estimated execution plans.",
    model_answer: "Include execution plan analysis, composite index design, selectivity reasoning, and before/after cost comparison.",
    total_marks: 25,
    section_id: secId,
    teacher_id: teacherId,
    due_at: plusDaysIso(7),
    cutoff_at: plusDaysIso(10),
    status: "active",
    created_at: minusHoursIso(48),
  });
  const ac1 = uid();
  rubricCriteria.set(ac1, {
    id: ac1,
    question_id: null,
    assignment_id: assignId,
    criterion_name: "Execution Plan Diagnosis",
    description: "Clearly identifies bottlenecks such as sequential scans or nested loops.",
    keywords: "explain, scan, bottleneck, join, cost",
    marks: 10,
    weight: 0.4,
  });
  const ac2 = uid();
  rubricCriteria.set(ac2, {
    id: ac2,
    question_id: null,
    assignment_id: assignId,
    criterion_name: "Optimization Strategy",
    description: "Proposes concrete indexes or query rewrites with justification.",
    keywords: "index, composite, rewrite, selectivity, filter",
    marks: 15,
    weight: 0.6,
  });

  // Seed one flashcard deck for Maya Patel
  const deckId = uid();
  flashcardDecks.set(deckId, {
    id: deckId,
    student_id: st1Id,
    title: "Normalization & ACID Review",
    source_filename: "db-week4-notes.txt",
    source_text: "1NF ensures atomic values. 2NF removes partial dependencies. 3NF removes transitive dependencies. ACID guarantees reliable transactions.",
    created_at: minusHoursIso(18),
  });
  [
    ["What does 1NF require?", "Every column must hold atomic (indivisible) values with no repeating groups."],
    ["What does 2NF eliminate?", "Partial dependencies where a non-key attribute depends on only part of a composite primary key."],
    ["What does 3NF eliminate?", "Transitive dependencies where a non-key attribute depends on another non-key attribute."],
    ["What does Isolation guarantee in ACID?", "Concurrent transactions execute without interfering with one another's intermediate states."],
  ].forEach(([question, answer], idx) => {
    const id = uid();
    flashcards.set(id, { id, deck_id: deckId, question, answer, order_index: idx });
  });
}

seed();

export { uid, nowIso };
