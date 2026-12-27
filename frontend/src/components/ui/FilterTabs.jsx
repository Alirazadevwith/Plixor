export const FilterTabs = ({
  value,
  onChange,
  items,
  className = "",
  label,
}) => (
  <div
    role="tablist"
    aria-label={label}
    className={`inline-flex max-w-full items-center gap-1 p-1 bg-[var(--color-surface-subtle)] border border-[var(--color-border)] rounded-[var(--radius-md)] shadow-[var(--shadow-xs)] overflow-x-auto ${className}`}
  >
    {items.map((item) => {
      const tabValue = typeof item === "string" ? item : item.value;
      const tabLabel = typeof item === "string" ? item : item.label;
      const count = typeof item === "string" ? undefined : item.count;
      const active = value === tabValue;

      return (
        <button
          key={tabValue}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tabValue)}
          className={`h-8 shrink-0 px-3 rounded-[var(--radius-sm)] text-[12.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer border-0 ${
            active
              ? "bg-[var(--color-card)] text-[var(--color-primary)] shadow-[var(--shadow-xs)]"
              : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-card)]"
          }`}
        >
          {tabLabel}
          {count !== undefined && (
            <span className="ml-1.5 tabular-nums text-inherit opacity-80">
              {count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export default FilterTabs;
