import { useEffect, useRef } from "react";
import { TableCell, TableHead } from "@/components/ui/table";
import type { RowSelection } from "@/lib/useRowSelection";

function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={onChange}
      // Don't expand the row when the checkbox is clicked
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 cursor-pointer rounded-sm border-border align-middle accent-primary"
    />
  );
}

// Header checkbox: select or clear all rows shown
export function SelectAllHead<K extends string | number>({
  selection,
  className = "",
}: {
  selection: RowSelection<K>;
  className?: string;
}) {
  return (
    <TableHead className={`w-10 ${className}`}>
      <Checkbox
        label="Select all rows"
        checked={selection.allVisibleSelected}
        indeterminate={selection.someVisibleSelected && !selection.allVisibleSelected}
        onChange={selection.toggleAllVisible}
      />
    </TableHead>
  );
}

export function SelectRowCell<K extends string | number>({
  selection,
  rowKey,
  label,
  className = "",
}: {
  selection: RowSelection<K>;
  rowKey: K;
  label: string;
  className?: string;
}) {
  return (
    <TableCell className={`w-10 ${className}`}>
      <Checkbox
        label={`Select ${label}`}
        checked={selection.isSelected(rowKey)}
        onChange={() => selection.toggle(rowKey)}
      />
    </TableCell>
  );
}
