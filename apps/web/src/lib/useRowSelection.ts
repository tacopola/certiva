import { useState } from "react";

// Checkbox selection for a table. visibleKeys are the rows shown now
export function useRowSelection<K extends string | number>(visibleKeys: K[]) {
  const [selected, setSelected] = useState<Set<K>>(() => new Set());

  const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selected.has(k));
  const someVisibleSelected = visibleKeys.some((k) => selected.has(k));

  return {
    isSelected: (key: K) => selected.has(key),
    toggle(key: K) {
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    },
    toggleAllVisible() {
      setSelected((prev) => {
        const next = new Set(prev);
        for (const k of visibleKeys) {
          if (allVisibleSelected) next.delete(k);
          else next.add(k);
        }
        return next;
      });
    },
    clear: () => setSelected(new Set()),
    // How many rows are ticked
    size: selected.size,
    allVisibleSelected,
    someVisibleSelected,
    // Rows to download: the ticked ones (even if filtered out), or everything shown
    rowsToExport<T>(all: T[], visible: T[], keyOf: (row: T) => K): T[] {
      const picked = all.filter((row) => selected.has(keyOf(row)));
      return picked.length > 0 ? picked : visible;
    },
    selectedCount<T>(all: T[], keyOf: (row: T) => K): number {
      return all.filter((row) => selected.has(keyOf(row))).length;
    },
  };
}

export type RowSelection<K extends string | number> = ReturnType<typeof useRowSelection<K>>;
