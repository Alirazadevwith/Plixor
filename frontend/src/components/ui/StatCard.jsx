import { Card } from "./Card";

export const StatCard = ({ label, value, sub, icon: Icon, loading }) => (
  <Card padding="sm" className="flex flex-col gap-3">
    <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
      <Icon size={16} strokeWidth={1.75} className="shrink-0" />
      <span className="text-xs font-semibold truncate">{label}</span>
    </div>
    <div
      className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] tabular-nums leading-none"
      style={{ fontFamily: "var(--font-display)" }}
    >
      {loading ? (
        <div className="h-7 w-12 rounded-[var(--radius-xs)] skeleton" />
      ) : (
        value
      )}
    </div>
    {sub && (
      <div className="text-[11px] text-[var(--color-text-muted)] leading-snug">
        {sub}
      </div>
    )}
  </Card>
);
