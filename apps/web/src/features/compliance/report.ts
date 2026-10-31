import { statusLabel } from "@/components/shared/StatusBadge";
import { downloadReport, sheet } from "@/lib/report";
import type { ComplianceItem } from "./api";
import { DEPARTMENT_LABELS, KIND_LABELS } from "./labels";

// Excel export for Renewals and All certificates
export function downloadComplianceItems(
  name: string,
  items: ComplianceItem[],
  { includeSite = true } = {}
) {
  return downloadReport(name, [
    sheet(
      name.replace(/^./, (c) => c.toUpperCase()),
      items,
      [
        { header: "Item", value: (i) => i.title, width: 28 },
        { header: "Holder", value: (i) => i.holder, width: 22 },
        { header: "Type", value: (i) => KIND_LABELS[i.kind], width: 28 },
        { header: "Department", value: (i) => DEPARTMENT_LABELS[i.department], width: 16 },
        ...(includeSite
          ? [{ header: "Site", value: (i: ComplianceItem) => i.projectName, width: 22 }]
          : []),
        { header: "Expires / due", value: (i) => i.expiryDate, width: 14 },
        { header: "Days left", value: (i) => i.daysLeft },
        { header: "Status", value: (i) => statusLabel(i.status) },
      ]
    ),
  ]);
}
