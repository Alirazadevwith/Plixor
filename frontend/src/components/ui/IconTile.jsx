export const IconTile = ({ icon: Icon, className = "" }) => (
  <div
    className={`w-11 h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-text-secondary)] flex items-center justify-center shrink-0 ${className}`}
  >
    <Icon size={20} strokeWidth={1.75} />
  </div>
);
