export const Table = ({ children, className = "" }) => (
  <div className={`w-full overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-card)] ${className}`}>
    <table className="w-full border-collapse text-sm">{children}</table>
  </div>
);

export const TableHead = ({ children, className = "" }) => (
  <thead className={`bg-[var(--color-surface-subtle)] ${className}`}>{children}</thead>
);

export const TableBody = ({ children, className = "" }) => (
  <tbody className={`divide-y divide-[var(--color-border)] ${className}`}>{children}</tbody>
);

export const TableRow = ({ children, onClick, className = "", ...props }) => (
  <tr
    onClick={onClick}
    className={`transition-colors duration-150 hover:bg-[var(--color-surface-subtle)] ${onClick ? "cursor-pointer" : ""} ${className}`}
    {...props}
  >
    {children}
  </tr>
);

export const TableHeader = ({ children, align = "left", className = "", ...props }) => (
  <th
    className={`px-4 py-3 text-xs font-semibold text-[var(--color-text-muted)] border-b border-[var(--color-border)] whitespace-nowrap ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"} ${className}`}
    {...props}
  >
    {children}
  </th>
);

export const TableCell = ({ children, align = "left", numeric = false, className = "", ...props }) => (
  <td
    className={`px-4 py-3.5 text-sm text-[var(--color-text)] align-middle ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"} ${numeric ? "tabular-nums" : ""} ${className}`}
    {...props}
  >
    {children}
  </td>
);

export default Table;
