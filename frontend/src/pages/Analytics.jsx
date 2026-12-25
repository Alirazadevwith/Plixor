import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import api from "../api/api";
import ErrorNotice from "../components/ErrorNotice";
import friendlyError from "../lib/errors";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SkeletonGrid,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui";

const TONE_ICON_STYLES = {
  primary: "bg-[var(--color-primary-soft)] text-[var(--color-primary)]",
  success: "bg-[var(--color-success-soft)] text-[var(--color-success)]",
  danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  info: "bg-[var(--color-accent-alt-soft)] text-[var(--color-accent-alt)]",
};

const TONE_VALUE_STYLES = {
  primary: "text-[var(--color-primary)]",
  success: "text-[var(--color-success)]",
  danger: "text-[var(--color-danger)]",
  info: "text-[var(--color-accent-alt)]",
};

const StatCard = ({ label, value, tone = "primary", icon: Icon }) => (
  <Card className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-xs font-semibold text-[var(--color-text-muted)] mb-1.5">
        {label}
      </div>
      <div
        className={`text-3xl font-bold tracking-tight tabular-nums ${
          TONE_VALUE_STYLES[tone] || "text-[var(--color-text)]"
        }`}
        style={{ fontFamily: "var(--font-display)" }}
      >
        {value}
      </div>
    </div>
    <div
      className={`w-11 h-11 rounded-[var(--radius-md)] flex items-center justify-center shrink-0 ${
        TONE_ICON_STYLES[tone] || TONE_ICON_STYLES.primary
      }`}
    >
      <Icon size={20} strokeWidth={2} />
    </div>
  </Card>
);

const Analytics = () => {
  const { id: examId } = useParams();
  const [selectedStudentLogs, setSelectedStudentLogs] = useState(null);
  const [exportError, setExportError] = useState("");

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["exam-summary", examId],
    queryFn: async () => {
      const res = await api.get(`/analytics/exam/${examId}/summary`);
      return res.data;
    },
  });

  const { data: suspicious = [], isLoading: suspiciousLoading } = useQuery({
    queryKey: ["exam-suspicious", examId],
    queryFn: async () => {
      const res = await api.get(`/analytics/exam/${examId}/suspicious`);
      return res.data;
    },
  });

  const handleExport = async (format) => {
    try {
      const response = await api.get(
        `/analytics/exam/${examId}/export-${format}`,
        { responseType: "blob" }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `exam_${examId}_results.${format === "excel" ? "xlsx" : "csv"}`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setExportError(friendlyError(err, "The results could not be exported."));
    }
  };

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Exam Analytics
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
            Proctoring audit, grade aggregates, and exportable reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => handleExport("csv")}>
            <FileText size={15} />
            Export CSV
          </Button>
          <Button onClick={() => handleExport("excel")}>
            <FileSpreadsheet size={15} />
            Export Excel
          </Button>
        </div>
      </div>

      {exportError && (
        <ErrorNotice
          message={exportError}
          onDismiss={() => setExportError("")}
        />
      )}

      {summaryLoading ? (
        <SkeletonGrid count={4} height={106} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Average Score"
            value={summary?.average_score.toFixed(1)}
            tone="primary"
            icon={TrendingUp}
          />
          <StatCard
            label="Pass Rate"
            value={`${summary?.pass_rate.toFixed(1)}%`}
            tone="success"
            icon={CheckCircle2}
          />
          <StatCard
            label="Suspicious Logs"
            value={summary?.cheating_incidents}
            tone="danger"
            icon={AlertTriangle}
          />
          <StatCard
            label="Total Attempts"
            value={summary?.total_submissions}
            tone="info"
            icon={Users}
          />
        </div>
      )}

      <div className="plixor-analytics-grid">
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-base font-bold text-[var(--color-text)] m-0"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Proctoring Audit Logs
            </h2>
            <Badge tone={suspicious.length > 0 ? "danger" : "success"}>
              {suspicious.length > 0
                ? `${suspicious.length} flagged`
                : "All clear"}
            </Badge>
          </div>
          {suspiciousLoading ? (
            <SkeletonRows count={4} height={46} />
          ) : suspicious.length > 0 ? (
            <Table>
              <TableHead>
                <tr>
                  <TableHeader>Roll No</TableHeader>
                  <TableHeader>Student</TableHeader>
                  <TableHeader>Warnings</TableHeader>
                  <TableHeader align="right" />
                </tr>
              </TableHead>
              <TableBody>
                {suspicious.map((stud) => {
                  const isSelected =
                    selectedStudentLogs?.student_id === stud.student_id;
                  return (
                    <TableRow
                      key={stud.student_id}
                      onClick={() => setSelectedStudentLogs(stud)}
                      className={
                        isSelected ? "bg-[var(--color-primary-soft)]" : ""
                      }
                    >
                      <TableCell
                        className="font-semibold whitespace-nowrap"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {stud.roll_number}
                      </TableCell>
                      <TableCell className="text-[var(--color-text-secondary)]">
                        {stud.full_name}
                      </TableCell>
                      <TableCell numeric>
                        <Badge tone="danger">{stud.warning_count} / 2</Badge>
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudentLogs(stud);
                          }}
                          className="text-[var(--color-primary)]"
                        >
                          View Logs
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title="No suspicious events recorded"
              description="All student sessions completed with clean proctoring status."
            />
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          {selectedStudentLogs ? (
            <>
              <div className="pb-3 border-b border-[var(--color-border)]">
                <h2
                  className="text-base font-bold text-[var(--color-text)] m-0"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {selectedStudentLogs.full_name}
                </h2>
                <p
                  className="text-xs text-[var(--color-text-muted)] mt-1 mb-0"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  Roll: {selectedStudentLogs.roll_number}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 max-h-[52vh] overflow-y-auto pr-1">
                {selectedStudentLogs.events.map((evt, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-[var(--radius-sm)] bg-[var(--color-danger-soft)] border border-[var(--color-danger-border)]"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-[var(--color-danger)] uppercase tracking-wide">
                        {evt.event_type}
                      </span>
                      <Badge tone="danger" className="tabular-nums">
                        #{evt.warning_count}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)] m-0 leading-relaxed">
                      {evt.event_data}
                    </p>
                    <span className="block mt-1.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {new Date(evt.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              icon={AlertTriangle}
              title="Select a student"
              description="Choose a flagged student from the audit log table to inspect their incident timeline."
              className="border-0 bg-transparent py-10 px-4"
            />
          )}
        </Card>
      </div>
    </div>
  );
};

export default Analytics;
