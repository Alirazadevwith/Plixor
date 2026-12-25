import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileText, Trash2, UploadCloud } from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";

const DEFAULT_ACCEPT = ".pdf,.docx,.txt,.md,.csv,.json,.ipynb,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.php,.rb,.go,.rs,.swift,.kt,.kts,.scala,.sh,.bat,.ps1,.sql,.yaml,.yml,.toml,.ini,.log";
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

const STATUS_COPY = {
  ok: { tone: "good", text: "Text read successfully — this is what will be graded." },
  low_quality: {
    tone: "warn",
    text: "We could read this file, but not cleanly. It will be graded and flagged for your teacher to check against the original.",
  },
  no_text: {
    tone: "bad",
    text: "We couldn't read any text from this file. If it's a scan or a photo, the words are an image — please upload a version with selectable text.",
  },
  insufficient_text: {
    tone: "bad",
    text: "There isn't enough readable text in this file to grade.",
  },
  encrypted: {
    tone: "bad",
    text: "This document is password protected. Please remove the password and upload it again.",
  },
  unsupported: { tone: "bad", text: "That file type can't be read. Use PDF, Word, text, or a source-code file." },
  too_large: { tone: "bad", text: "That file is larger than the limit." },
  failed: { tone: "bad", text: "We couldn't open that file. It may be damaged — try re-saving it." },
};

const TONES = {
  good: { bg: "#F0FFF4", border: "#C6F6D5", color: "#276749" },
  warn: { bg: "#FFFAF0", border: "#FBD38D", color: "#C05621" },
  bad: { bg: "#FFF5F5", border: "#FED7D7", color: "#C53030" },
  busy: { bg: "#EBF4FF", border: "#BEE3F8", color: "#2C5F8A" },
};

export const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const Notice = ({ tone, children }) => {
  const t = TONES[tone] || TONES.busy;
  return (
    <div
      style={{
        marginTop: 10,
        padding: "10px 12px",
        borderRadius: 6,
        background: t.bg,
        border: `1px solid ${t.border}`,
        color: t.color,
        fontSize: 13,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  );
};

const DocumentUpload = ({
  endpoint,
  accept = DEFAULT_ACCEPT,
  maxBytes = DEFAULT_MAX_BYTES,
  disabled = false,
  document = null,
  title = "Attach your work",
  hint = "PDF, Word, text or source code, up to 10 MB.",
  statusCopyOverrides = {},
  onResult,
  onRemoved,
}) => {
  const fileInputRef = useRef(null);
  const [uploaded, setUploaded] = useState(document);
  const [localError, setLocalError] = useState("");

  const uploadMutation = useMutation({
    mutationFn: async (file) => {
      const form = new FormData();
      form.append("file", file);
      const res = await api.post(endpoint, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data;
    },
    onSuccess: (data) => {
      setUploaded(data);
      setLocalError("");
      onResult?.(data);
    },
    onError: (err) => {
      setLocalError(friendlyError(err, "This file could not be uploaded."));
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
  });

  const removeMutation = useMutation({
    mutationFn: async () => {
      await api.delete(endpoint);
    },
    onSuccess: () => {
      setUploaded(null);
      setLocalError("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      onRemoved?.();
    },
    onError: (err) => {
      setLocalError(friendlyError(err, "This file could not be removed."));
    },
  });

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > maxBytes) {
      setLocalError(
        `That file is ${formatSize(file.size)}. The limit is ${formatSize(maxBytes)}.`
      );
      e.target.value = "";
      return;
    }
    setLocalError("");
    uploadMutation.mutate(file);
  };

  const mergedCopy = { ...STATUS_COPY, ...statusCopyOverrides };
  const statusCopy = uploaded ? mergedCopy[uploaded.extraction_status] : null;

  return (
    <div
      style={{
        marginTop: 16,
        padding: 16,
        border: "1px dashed #CBD5E0",
        borderRadius: 8,
        background: "#FAFBFC",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 13,
          fontWeight: 600,
          color: "#1A202C",
          marginBottom: 4,
        }}
      >
        <UploadCloud size={16} strokeWidth={2} />
        {title}
      </div>
      <div style={{ fontSize: 12, color: "#718096", marginBottom: 12 }}>{hint}</div>

      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        disabled={disabled || uploadMutation.isPending}
        style={{ fontSize: 13, color: "#4A5568" }}
      />

      {uploadMutation.isPending && <Notice tone="busy">Reading your document…</Notice>}

      {uploaded && !uploadMutation.isPending && (
        <>
          <div
            style={{
              marginTop: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "10px 12px",
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <FileText size={18} strokeWidth={2} style={{ flexShrink: 0, color: "#4A90E2" }} />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "#1A202C",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {uploaded.filename}
                </div>
                <div style={{ fontSize: 11, color: "#718096" }}>
                  {formatSize(uploaded.size_bytes)}
                  {uploaded.word_count > 0 &&
                    ` · we read ${uploaded.word_count.toLocaleString()} words from this file`}
                </div>
              </div>
            </div>
            {!disabled && (
              <button
                type="button"
                onClick={() => removeMutation.mutate()}
                disabled={removeMutation.isPending}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  flexShrink: 0,
                  padding: "6px 12px",
                  borderRadius: 6,
                  border: "1px solid #FED7D7",
                  background: "#FFFFFF",
                  color: "#C53030",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: removeMutation.isPending ? "wait" : "pointer",
                }}
              >
                <Trash2 size={13} strokeWidth={2} />
                Remove
              </button>
            )}
          </div>

          {statusCopy && <Notice tone={statusCopy.tone}>{statusCopy.text}</Notice>}
        </>
      )}

      {localError && <Notice tone="bad">{localError}</Notice>}
    </div>
  );
};

export default DocumentUpload;
