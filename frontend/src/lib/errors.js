const GENERIC = "Something went wrong. Please try again.";

const TECHNICAL_PATTERN =
  /\b(exception|traceback|stack|syntaxerror|typeerror|referenceerror|network error|axios|econnrefused|econnaborted|etimedout|enotfound|internal server error|bad gateway|service unavailable|gateway timeout|sql|postgres|prisma|drizzle|constraint|violates|duplicate key|foreign key|syntax|regex|undefined|null|nan|json|parse|cors|jwt|bearer|token|http \d{3}|status code|\d{3}\s+error)\b/i;

const FRIENDLY_PHRASE_MAP = [
  [/invalid email or password/i, "Incorrect email or password."],
  [/current password is incorrect/i, "Current password is incorrect."],
  [/already registered|already exists|duplicate/i, "That email is already in use."],
  [/authentication required|invalid or expired session|unauthorized/i, "Please sign in again to continue."],
  [/account is currently inactive|account not found or inactive/i, "This account isn't active right now."],
  [/do not have permission|access denied|student access required|forbidden/i, "You don't have access to do that."],
  [/no section assigned/i, "No class section is assigned yet."],
  [/fill in all required|required/i, "Please fill in all required fields."],
  [/already submitted|already turned in/i, "This has already been submitted."],
  [/not currently active/i, "This exam isn't open right now."],
  [/add at least one question/i, "Add a question before publishing."],
  [/add a model answer/i, "Add a sample answer first."],
  [/cannot exceed/i, "Score can't exceed the total marks."],
  [/not ready yet/i, "Results aren't ready yet."],
  [/not submitted yet/i, "This hasn't been submitted yet."],
  [/no csv file/i, "Please choose a CSV file first."],
  [/not found/i, "We couldn't find that item."],
];

const sanitizeMessage = (raw) => {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/^(Value error|Assertion failed|Error)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";

  for (const [pattern, friendly] of FRIENDLY_PHRASE_MAP) {
    if (pattern.test(cleaned)) {
      return friendly;
    }
  }

  if (TECHNICAL_PATTERN.test(cleaned)) return "";
  if (cleaned.includes("{") || cleaned.includes("}") || cleaned.includes("\\")) return "";
  if (cleaned.length > 90) return "";

  return cleaned;
};

const statusFallback = (status, fallback) => {
  switch (status) {
    case 400:
    case 422:
      return "Please check your details and try again.";
    case 401:
      return "Please sign in again to continue.";
    case 403:
      return "You don't have access to do that.";
    case 404:
      return "We couldn't find that item.";
    case 409:
      return "That already exists. Please try another.";
    case 413:
      return "File is too large. Choose a smaller one.";
    case 415:
      return "That file type isn't supported.";
    case 429:
      return "Too many attempts. Wait a moment and try again.";
    default:
      return status >= 500
        ? "Something went wrong. Please try again shortly."
        : fallback;
  }
};

export function friendlyError(error, fallback = GENERIC) {
  if (!error) return fallback;

  if (!error.response) {
    if (error.code === "ECONNABORTED") {
      return "Request timed out. Please try again.";
    }
    return "No connection. Check your internet and try again.";
  }

  const { status, data } = error.response;

  if (status >= 500) {
    return "Something went wrong. Please try again shortly.";
  }

  if (typeof data?.detail === "string") {
    const clean = sanitizeMessage(data.detail);
    if (clean) return clean;
  }

  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    const clean = sanitizeMessage(first?.msg);
    if (clean) return clean;
  }

  if (typeof data?.message === "string") {
    const clean = sanitizeMessage(data.message);
    if (clean) return clean;
  }

  if (typeof data?.error === "string") {
    const clean = sanitizeMessage(data.error);
    if (clean) return clean;
  }

  return statusFallback(status, fallback);
}

export default friendlyError;
