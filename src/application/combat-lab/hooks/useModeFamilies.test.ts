import { describe, expect, it, vi } from "vitest";
import searchClient from "@/infrastructure/clients/searchClient";
import { emptyUlid } from "@/common/global/pagination";
import { fetchModes } from "./useModeFamilies";

vi.mock("@/infrastructure/clients/searchClient", () => ({ default: { search: vi.fn() } }));

const rows = Array.from({ length: 217 }, (_, i) => ({ id: String(i + 1).padStart(26, "0") }));

describe("complete Combat Lab mode library", () =>
{
  it("requests every page in ascending id order with the same filter", async () =>
  {
    const read = vi.mocked(searchClient.search).mockResolvedValueOnce(rows.slice(0, 200)).mockResolvedValueOnce(rows.slice(200));
    expect(await fetchModes("stance", "Postawa")).toEqual(rows);
    expect(read).toHaveBeenCalledTimes(2);
    const [first, second] = read.mock.calls.map(([payload]) => payload);
    expect(first).toMatchObject({ entity: "stance", pagination: { cursor: emptyUlid, pageSize: 200 }, sort: [{ id: "asc" }] });
    expect(second).toEqual({ ...first, pagination: { cursor: rows[199]!.id, pageSize: 200 } });
  });

  it("stops a repeated cursor rather than installing incomplete rank families", async () =>
  {
    vi.mocked(searchClient.search).mockResolvedValue(rows.slice(0, 200));
    await expect(fetchModes("state", "")).rejects.toThrow("kolejnej strony");
  });
});
