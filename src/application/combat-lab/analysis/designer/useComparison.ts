import { useEffect, useRef, useState } from "react";
import type { ComparisonResponse } from "../../worker/comparison.worker";
import type { DesignerInput } from "@/domain/combat-lab/analysis/designer/study";
import { maxReceiptBytes, type CompletedStudy } from "@/domain/combat-lab/analysis/designer/receipt";

export function useComparison()
{
  const active = useRef<Worker | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<{ run: CompletedStudy; revision: number; verified: boolean }>();

  function cancel()
  {
    active.current?.terminate();
    active.current = null;
    setRunning(false);
  }

  useEffect(() => () =>
  {
    active.current?.terminate();
    active.current = null;
  }, []);

  function start(request: { input: DesignerInput } | { file: File })
  {
    cancel();
    setError("");
    if ("file" in request && request.file.size > maxReceiptBytes)
    {
      setError("Plik przekracza 8 MiB.");
      return;
    }
    try
    {
      const worker = new Worker(new URL("../../worker/comparison.worker.ts", import.meta.url));
      active.current = worker;
      const fail = () =>
      {
        if (worker !== active.current) return;
        cancel();
        setError("Nie udało się przeliczyć porównania. Sprawdź dane i spróbuj ponownie.");
      };
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }: MessageEvent<ComparisonResponse>) =>
      {
        if (worker !== active.current) return;
        cancel();
        if ("error" in data) setError(data.error);
        else setLast(previous => ({ run: data.completed, revision: (previous?.revision ?? 0) + 1, verified: "file" in request }));
      };
      setRunning(true);
      // File-backed blobs cannot be read inside a blob worker on some WebKit builds.
      if ("file" in request)
      {
        request.file.text().then(receipt => {
          if (worker === active.current) worker.postMessage({ receipt });
        }).catch(fail);
      }
      else worker.postMessage(request);
    }
    catch
    {
      cancel();
      setError("Nie udało się uruchomić obliczeń w przeglądarce.");
    }
  }

  return { start, cancel, running, error, last };
}
