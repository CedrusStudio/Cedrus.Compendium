import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { runStudy, type DesignerInput } from "@/domain/combat-lab/analysis/designer/study";
import type { ComparisonResponse } from "../../worker/comparison.worker";
import { useComparison } from "./useComparison";

const [subject, opponent] = designerExamples();
const input: DesignerInput = {
  source: "examples", subject, opponent, change: { kind: "damage", delta: 2 },
  count: 1, maxRounds: 1, seedStart: 0, policyA: "balanced", policyB: "balanced",
};

class TestWorker
{
  static instances: TestWorker[] = [];
  constructor() { TestWorker.instances.push(this); }
  terminate = vi.fn();
  postMessage = vi.fn();
  onmessage?: (message: MessageEvent<ComparisonResponse>) => void;
  onerror?: () => void;
}

describe("designer worker lifecycle", () =>
{
  afterEach(() => {
    vi.unstubAllGlobals();
    TestWorker.instances.length = 0;
  });

  it("keeps the previous result on failure, cancellation, stale callbacks and unmount", () =>
  {
    vi.stubGlobal("Worker", TestWorker);
    const { result, unmount } = renderHook(useComparison);
    const completed = { study: runStudy(input), note: "pierwsza" };
    act(() => result.current.start({ input }));
    const first = TestWorker.instances[0];
    act(() => first.onmessage?.(new MessageEvent("message", { data: { completed } })));
    expect(first.terminate).toHaveBeenCalledOnce();
    act(() => result.current.start({ input }));
    act(() => result.current.cancel());
    const stopped = TestWorker.instances[1];
    expect(stopped.terminate).toHaveBeenCalledOnce();
    act(() => result.current.start({ input }));
    act(() => stopped.onmessage?.(new MessageEvent("message", { data: { completed: { ...completed, note: "stare" } } })));
    expect(result.current.running).toBe(true);
    act(() => TestWorker.instances[2].onerror?.());
    expect(result.current.error).toContain("Nie udało");
    expect(result.current.last?.run.note).toBe("pierwsza");
    expect(result.current.running).toBe(false);
    act(() => result.current.start({ input }));
    unmount();
    expect(TestWorker.instances[3].terminate).toHaveBeenCalledOnce();
  });

  it("does not submit a late file read to a cancelled worker", async () =>
  {
    vi.stubGlobal("Worker", TestWorker);
    const { result } = renderHook(useComparison);
    const file = new File(["{}"], "local.json");
    Object.defineProperty(file, "text", { value: () => Promise.resolve("{}") });
    await act(async () => {
      result.current.start({ file });
      result.current.cancel();
    });
    expect(TestWorker.instances[0].postMessage).not.toHaveBeenCalled();
    expect(result.current.running).toBe(false);
  });
});
