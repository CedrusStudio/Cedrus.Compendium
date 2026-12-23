import { runStudy, type DesignerInput } from "@/domain/combat-lab/analysis/designer/study";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { replayStudy, type CompletedStudy } from "@/domain/combat-lab/analysis/designer/receipt";

export type ComparisonRequest = { input: DesignerInput } | { receipt: string };
export type ComparisonResponse = { completed: CompletedStudy } | { error: string };

loadPlugins();
const ctx = self as unknown as Worker;

ctx.addEventListener("message", ({ data }: MessageEvent<ComparisonRequest>) =>
{
  let response: ComparisonResponse;
  try
  {
    if ("receipt" in data) response = { completed: replayStudy(data.receipt) };
    else
    {
      const study = runStudy(data.input);
      response = { completed: { study, note: "", hypotheticalPrice: study.control ? study.control.price + 1 : undefined } };
    }
  }
  catch (error)
  {
    response = { error: error instanceof Error ? error.message : "Sprawdź dane porównania." };
  }
  ctx.postMessage(response);
});
