// Turning a failed request into something worth reading.
//
// The server's own messages are already written for the reader, so they are
// shown as-is. What this adds is the cases the server never gets to answer:
// the network was down, the request timed out, the session ended. Those used
// to surface as "Failed to load data" or, worse, advice to check whether a
// backend was running -- which is not a sentence a teacher should ever meet.

const GENERIC = "Something went wrong. Please try again.";

export function friendlyError(error, fallback = GENERIC) {
  if (!error) return fallback;

  // No response at all: the request never reached the server.
  if (!error.response) {
    if (error.code === "ECONNABORTED") {
      return "Request timed out. Check your connection and try again.";
    }
    const apiBaseUrl = error.config?.baseURL;
    if (apiBaseUrl) {
      try {
        const apiOrigin = new URL(apiBaseUrl, window.location.origin).origin;
        return `Could not reach the API server at ${apiOrigin}. Check the backend and CORS settings.`;
      } catch {
        return "Could not reach the API server. Check the backend URL and CORS settings.";
      }
    }
    return "Could not reach the server. Check your connection and try again.";
  }

  const { status, data } = error.response;

  // The server explains itself in plain language; pass it through.
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail;
  }

  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    if (typeof first?.msg === "string" && first.msg.trim()) {
      return first.msg.replace(/^Value error,\s*/i, "");
    }
  }

  switch (status) {
    case 401:
      return "Your session has ended. Please sign in again.";
    case 403:
      return "You do not have permission to do this.";
    case 404:
      return "This item is no longer available.";
    case 413:
      return "File is too large.";
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    default:
      return status >= 500
        ? "Something went wrong. Please try again shortly."
        : fallback;
  }
}

export const isMissingStudentRecord = (error) =>
  error?.response?.headers?.["x-student-record-missing"] === "true";

export default friendlyError;
