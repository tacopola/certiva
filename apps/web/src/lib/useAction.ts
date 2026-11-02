import { useState, useTransition } from "react";
import { errorMessage } from "@certiva/ui/api";
import { useRefresh, type Changed } from "./useRefresh";

// Runs a change (save, delete, ...), shows its error, then reloads the
// affected data. onDone only runs if the change worked.
// It reloads even after an error, because part of a batch may have saved.
//
//   const { run, isPending, error } = useAction("employees");
//   run(() => createEmployee(form), () => setForm(emptyForm));
export function useAction(changed: Changed) {
  const refresh = useRefresh();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<unknown>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        onDone?.();
      } catch (err) {
        setError(errorMessage(err));
      }
      await refresh(changed);
    });
  }

  return { run, isPending, error, setError };
}
