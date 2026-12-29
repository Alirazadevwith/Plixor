import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FileText, Trash2, UploadCloud } from "lucide-react";
import api from "../api/api";
import friendlyError from "../lib/errors";
import { Button } from "./ui";

const DEFAULT_ACCEPT =
  ".pdf,.docx,.pptx,.txt,.md,.csv,.json,.ipynb,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.php,.rb,.go,.rs,.swift,.kt,.kts,.scala,.sh,.bat,.ps1,.sql,.yaml,.yml,.toml,.ini,.log";
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const EMPTY_DOCUMENTS = [];

const STATUS_COPY = {
  ok: { tone: "good", text: "File uploaded and ready to grade." },
  low_quality: {
    tone: "warn",
    text: "Some text was hard to read. Your teacher will double-check it.",
  },
  no_text: {
    tone: "bad",
    text: "No readable text found. Upload a non-scanned file.",
  },
  insufficient_text: {
    tone: "bad",
    text: "Not enough text to grade.",
  },
  encrypted: {
    tone: "bad",
    text: "Remove the file password and upload again.",
  },
  unsupported: {
    tone: "bad",
    text: "Unsupported file type. Try PDF, DOCX, PPTX, a notebook, or text/code.",
  },
  too_large: { tone: "bad", text: "File is too large." },
  failed: {
    tone: "bad",
    text: "Couldn't open that file. Try re-saving it.",
  },
};

const TONE_CLASSES = {
  good: "bg-[var(--color-success-soft)] border-[var(--color-success-border)] text-[var(--color-success)]",
  warn: "bg-[var(--color-warning-soft)] border-[var(--color-warning-border)] text-[var(--color-warning)]",
  bad: "bg-[var(--color-danger-soft)] border-[var(--color-danger-border)] text-[var(--color-danger)]",
  busy: "bg-[var(--color-info-soft)] border-[var(--color-info-border)] text-[var(--color-info)]",
};

export const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const Notice = ({ tone, children }) => (
  <div
    className={`mt-3 px-3.5 py-2.5 rounded-[var(--radius-sm)] border text-[13px] leading-relaxed ${TONE_CLASSES[tone] || TONE_CLASSES.busy}`}
  >
    {children}
  </div>
);

const DocumentUpload = ({
  endpoint,
  accept = DEFAULT_ACCEPT,
  maxBytes = DEFAULT_MAX_BYTES,
  disabled = false,
  document = null,
  documents = null,
  multiple = false,
  removeEndpoint,
  title = "Attach your work",
  hint = "PDF, Word (DOCX), PowerPoint (PPTX), notebook, text or source code, up to 10 MB.",
  statusCopyOverrides = {},
  onResult,
  onRemoved,
}) => {
  const fileInputRef = useRef(null);
  const [uploaded, setUploaded] = useState(
    multiple ? documents || (document ? [document] : EMPTY_DOCUMENTS) : document
  );
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setUploaded(
      multiple ? documents || (document ? [document] : EMPTY_DOCUMENTS) : document
    );
  }, [document, documents, multiple]);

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
      setUploaded((current) =>
        multiple
          ? [...(Array.isArray(current) ? current : []), data]
          : data
      );
      setLocalError("");
      onResult?.(data);
    },
    onError: (err) => {
      setLocalError(friendlyError(err, "We couldn't upload this file. Please try again."));
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (documentId) => {
      await api.delete(multiple ? `${removeEndpoint}/${documentId}` : endpoint);
    },
    onSuccess: (_, documentId) => {
      setUploaded((current) =>
        multiple
          ? (Array.isArray(current) ? current : []).filter(
              (item) => item.id !== documentId
            )
          : null
      );
      setLocalError("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      onRemoved?.();
    },
    onError: (err) => {
      setLocalError(friendlyError(err, "We couldn't remove this file. Please try again."));
    },
  });

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const oversizedFile = files.find((file) => file.size > maxBytes);
    if (oversizedFile) {
      setLocalError(
        `${oversizedFile.name} is ${formatSize(oversizedFile.size)}. The limit is ${formatSize(maxBytes)} per file.`
      );
      e.target.value = "";
      return;
    }

    setLocalError("");
    for (const file of files) {
      try {
        await uploadMutation.mutateAsync(file);
      } catch {
        break;
      }
    }
    e.target.value = "";
  };

  const mergedCopy = { ...STATUS_COPY, ...statusCopyOverrides };
  const uploadedFiles = multiple
    ? Array.isArray(uploaded)
      ? uploaded
      : []
    : uploaded
      ? [uploaded]
      : [];

  return (
    <div className="mt-4 p-4 sm:p-5 border border-dashed border-[var(--color-border-strong)] rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)]">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text)] mb-1">
        <UploadCloud size={17} className="text-[var(--color-primary)] shrink-0" />
        <span>{title}</span>
      </div>
      <div className="text-xs text-[var(--color-text-muted)] mb-3.5">{hint}</div>

      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleFileChange}
        disabled={disabled || uploadMutation.isPending}
        className="block w-full text-xs sm:text-sm text-[var(--color-text-secondary)] file:mr-3 file:px-3.5 file:py-2 file:rounded-[var(--radius-sm)] file:border file:border-[var(--color-border)] file:bg-[var(--color-card)] file:text-[var(--color-text)] file:text-xs file:font-semibold file:cursor-pointer hover:file:bg-[var(--color-primary-soft)] disabled:opacity-60"
      />

      {uploadMutation.isPending && <Notice tone="busy">Reading your document...</Notice>}

      {!uploadMutation.isPending &&
        uploadedFiles.map((file) => {
          const statusCopy = mergedCopy[file.extraction_status];
          return (
            <div key={file.id || file.filename}>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-[var(--color-card)] border border-[var(--color-border)] rounded-[var(--radius-md)]">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--color-text)] truncate">
                      {file.filename}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] tabular-nums">
                      {formatSize(file.size_bytes)}
                      {file.word_count > 0 &&
                        ` · ${file.word_count.toLocaleString()} words read`}
                    </div>
                  </div>
                </div>
                {!disabled && (
                  <Button
                    variant="danger"
                    size="sm"
                    loading={removeMutation.isPending}
                    onClick={() => removeMutation.mutate(file.id)}
                  >
                    <Trash2 size={13} />
                    Remove
                  </Button>
                )}
              </div>

              {statusCopy && (
                <Notice tone={statusCopy.tone}>{statusCopy.text}</Notice>
              )}
            </div>
          );
        })}

      {localError && <Notice tone="bad">{localError}</Notice>}
    </div>
  );
};

export default DocumentUpload;
