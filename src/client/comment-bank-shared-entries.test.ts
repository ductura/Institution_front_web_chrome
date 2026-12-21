// ARH-E7: the comment bank's reads ask for entries shared with a course only when the caller wants them, and its writes read why a course was refused.
import { describe, expect, it } from "vitest";
import { createApi } from "./api";

const entryId = "00000000-0000-4000-8000-0000000000a1";
const none = { params: undefined, query: undefined, body: undefined } as const;
const fields = { text: "Provjerite odlomke.", kind: "sugg", label: null } as const;

/** A client whose server always answers the same, and the `prefer` header of each request. */
function answering(status: number, body?: unknown, sharedBankEntries?: boolean) {
  const prefer: (string | null)[] = [];
  const api = createApi({
    baseUrl: "http://127.0.0.1:1",
    ...(sharedBankEntries === undefined ? {} : { sharedBankEntries }),
    fetchImpl: async (url, init) => {
      prefer.push(new Request(url, init).headers.get("prefer"));
      return body === undefined ? new Response(null, { status }) : Response.json(body, { status });
    },
  });
  return { api, prefer };
}

describe("shared entries of the teacher's comment bank through createApi", () => {
  it("asks for shared entries on both reads of the bank when the caller wants them, with that preference alone", async () => {
    const { api, prefer } = answering(200, { entries: [] }, true);
    expect(await api("teacher.comment-bank.get", none)).toMatchObject({ ok: true });
    expect(await api("teacher.comment-bank-usage.get", none)).toMatchObject({ ok: true });
    expect(prefer).toEqual(["include-shared-entries", "include-shared-entries"]);
  });

  it.each([undefined, false])("reads the bank in its old shape when the caller did not ask (%s)", async (wanted) => {
    const { api, prefer } = answering(200, { entries: [] }, wanted);
    expect(await api("teacher.comment-bank.get", none)).toMatchObject({ ok: true });
    expect(await api("teacher.comment-bank-usage.get", none)).toMatchObject({ ok: true });
    expect(prefer).toEqual([null, null]);
  });

  it("sends the preference on no write of the bank and on no other read", async () => {
    const { api, prefer } = answering(204, undefined, true);
    const body = { ...fields, category: null };
    await api("teacher.comment-bank.post", { ...none, body });
    await api("teacher.comment-bank-entry.put", { ...none, params: { entryId }, body });
    await api("teacher.comment-bank.delete", { ...none, params: { entryId } });
    await api("profile.me.get", none);
    expect(prefer).toEqual([null, null, null, null]);
  });

  // Without a category the installed package sends the write; with one the extract does.
  describe.each([["the package", fields], ["the extract", { ...fields, category: "structure" as const }]])("a write sent by %s", (_, body) => {
    const writes = async (status: number, answer: unknown) => {
      const { api } = answering(status, answer);
      return [
        await api("teacher.comment-bank.post", { ...none, body: body as typeof fields & { category: null } }),
        await api("teacher.comment-bank-entry.put", { ...none, params: { entryId }, body: body as typeof fields & { category: null } }),
      ];
    };

    it("names the refused course only for the reason course_not_taught", async () => {
      for (const result of await writes(422, { error: "invalid_input", reason: "course_not_taught" })) {
        expect(result).toEqual({ ok: false, status: 422, code: "invalid_input", reason: "course_not_taught" });
      }
    });

    it.each([
      ["a full bank or an invalid input", 422, { error: "invalid_input" }],
      ["a reason the client does not know", 422, { error: "invalid_input", reason: "other" }],
      ["another status with the same reason", 403, { error: "forbidden", reason: "course_not_taught" }],
    ])("gives no reason for %s", async (_case, status, answer) => {
      for (const result of await writes(status, answer)) {
        expect(result).toMatchObject({ ok: false, status });
        expect(result).not.toHaveProperty("reason");
      }
    });
  });
});
