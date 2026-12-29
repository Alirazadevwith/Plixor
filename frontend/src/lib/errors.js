const GENERIC = "Something went wrong. Please try again.";

const fieldMessage = (issue) => {
  const message = issue?.msg || "";
  if (/^value error,/i.test(message)) {
    return message.replace(/^value error,\s*/i, "");
  }
  const field = issue?.loc?.[issue.loc.length - 1];
  return typeof field === "string" && field !== "body"
    ? `Please check the ${field.replace(/_/g, " ")} and try again.`
    : "Please check your details and try again.";
};

export function friendlyError(error, fallback = GENERIC) {
  if (!error) return fallback;

  if (!error.response) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return "You're offline. Check your internet connection.";
    }
    if (error.code === "ECONNABORTED") {
      return "This is taking too long. Please try again.";
    }
    return "We couldn't connect. Please try again in a moment.";
  }

  const { status, data } = error.response;

  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail === "Not Found" ? fallback : data.detail;
  }

  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return fieldMessage(data.detail[0]);
  }

  switch (status) {
    case 401:
      return "Your session has ended. Please sign in again.";
    case 403:
      return "You don't have access to this.";
    case 404:
      return "This is no longer available.";
    case 413:
      return "That file is too large.";
    case 429:
      return "Too many attempts. Please wait a moment.";
    default:
      return status >= 500 ? GENERIC : fallback;
  }
}

export const isMissingStudentRecord = (error) =>
  error?.response?.headers?.["x-student-record-missing"] === "true";

export default friendlyError;
