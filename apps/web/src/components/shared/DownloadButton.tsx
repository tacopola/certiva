import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

// Downloads the ticked rows, or everything shown if none are ticked (Excel)
export function DownloadButton({
  selectedCount,
  totalCount,
  onDownload,
}: {
  selectedCount: number;
  totalCount: number;
  onDownload: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    try {
      await onDownload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <Button
        type="button"
        variant="outline"
        disabled={pending || (selectedCount === 0 && totalCount === 0)}
        onClick={handleClick}
        title="Download as an Excel report"
      >
        {pending ? <Loader2 className="animate-spin" /> : <Download />}
        {selectedCount > 0
          ? `Download selected (${selectedCount})`
          : `Download all (${totalCount})`}
      </Button>
    </div>
  );
}
