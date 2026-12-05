import { reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import type { NoteSummary } from "../src/notes";
import { callTool, rpc, save } from "./mcp";

const MISSING_ID = "2wooe3l19-000000";

const each = (field: Exclude<keyof NoteSummary, "tags">, notes: NoteSummary[]) => notes.map((note) => note[field]);

afterEach(() => reset());

describe("tool list", () => {
  it("has the four notes tools, each with a title and a description", async () => {
    const { result } = await rpc("tools/list");
    const tools = result?.tools ?? [];
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "create_note",
      "delete_note",
      "get_note",
      "list_notes",
    ]);
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.description).toBeTruthy();
    }
  });

  it("says what the server is for before any tool is loaded", async () => {
    const { result } = await rpc("server/discover");
    expect(result?.instructions).toContain("create_note");
  });

  it("has no pattern with a Unicode class, which ChatGPT refuses", async () => {
    const { result } = await rpc("tools/list");
    expect(JSON.stringify(result?.tools)).not.toContain("\\p{");
  });

  it("tells the host which tools change data", async () => {
    const { result } = await rpc("tools/list");
    const hints = Object.fromEntries(
      (result?.tools ?? []).map(({ name, annotations }) => [
        name,
        [annotations?.readOnlyHint, annotations?.destructiveHint ?? false],
      ]),
    );
    expect(hints).toEqual({
      list_notes: [true, false],
      get_note: [true, false],
      create_note: [false, false],
      delete_note: [false, true],
    });
  });
});

describe("create_note and get_note", () => {
  it("saves a note that can be read back in full", async () => {
    const text = `Called Ali. ${"He wants a price list on Friday. ".repeat(5)}`.trim();
    const saved = await save("Karachi Foods", text);
    const read = await callTool("get_note", { id: saved.id });
    expect(read.data).toEqual(saved);
    expect(read.data).toMatchObject({ customer: "Karachi Foods", kind: "call", text });
    expect(read.text).toContain(text);
  });

  it("uses the kind 'other' when none is given", async () => {
    const { data } = await callTool("create_note", { customer: "Lahore Textiles", text: "New office." });
    expect(data.kind).toBe("other");
  });

  it("keeps Urdu and emoji", async () => {
    const text = "علی کو جمعہ تک قیمتیں بھیجنی ہیں 👍 ".repeat(10).trim();
    const saved = await save("کراچی فوڈز", text);
    expect((await callTool("get_note", { id: saved.id })).data.text).toBe(text);
    expect((await callTool("list_notes", {})).data.notes[0].customer).toBe("کراچی فوڈز");
  });
});

describe("list_notes", () => {
  it("shows the newest first, with a preview instead of the full text", async () => {
    await save("Karachi Foods", "First note");
    await save("Lahore Textiles", "x".repeat(300));
    const { data, text } = await callTool("list_notes", {});
    expect(each("customer", data.notes)).toEqual(["Lahore Textiles", "Karachi Foods"]);
    expect(data.notes[0].preview).toBe("x".repeat(80) + "...");
    expect(data.notes[0].text).toBeUndefined();
    expect(text).toContain(data.notes[0].id);
  });

  it("finds a customer by part of the name, in any case", async () => {
    await save("Karachi Foods", "Wants a price list");
    await save("Lahore Textiles", "Wants samples");
    const { data } = await callTool("list_notes", { customer: "karachi" });
    expect(each("customer", data.notes)).toEqual(["Karachi Foods"]);
  });

  it("filters by kind", async () => {
    await save("Karachi Foods", "Talked about prices", "call");
    await save("Karachi Foods", "200 boxes of rice", "order");
    const { data } = await callTool("list_notes", { customer: "Karachi Foods", kind: "order" });
    expect(each("preview", data.notes)).toEqual(["200 boxes of rice"]);
  });

  it("finds notes by tag, however the tag was typed", async () => {
    await callTool("create_note", { customer: "Karachi Foods", text: "Dates", tags: ["Ramadan "] });
    await save("Karachi Foods", "Rice");
    const { data, text } = await callTool("list_notes", { tag: "RAMADAN" });
    expect(each("preview", data.notes)).toEqual(["Dates"]);
    expect(text).toContain("tags: ramadan");
  });

  it("has room for the longest name, preview and tags in Urdu", async () => {
    const tags = ["ا", "ب", "پ"].map((letter) => letter.repeat(20));
    const { isError } = await callTool("create_note", {
      customer: "ک".repeat(60),
      text: "👍".repeat(200),
      tags,
    });
    expect(isError).toBe(false);
    expect((await callTool("list_notes", { tag: tags[2] })).data.notes).toHaveLength(1);
  });

  it("gives every note exactly once across pages", async () => {
    for (const n of [1, 2, 3, 4, 5]) await save("Karachi Foods", `Note ${n}`);
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const { data } = await callTool("list_notes", { limit: 2, cursor });
      seen.push(...each("preview", data.notes));
      cursor = data.nextCursor;
    } while (cursor);
    expect(seen).toEqual(["Note 5", "Note 4", "Note 3", "Note 2", "Note 1"]);
  });

  it("finds the next page even if the note at the cursor was deleted", async () => {
    for (const n of [1, 2, 3]) await save("Karachi Foods", `Note ${n}`);
    const { data: first } = await callTool("list_notes", { limit: 2 });
    await callTool("delete_note", { id: first.nextCursor });
    const { data: second } = await callTool("list_notes", { limit: 2, cursor: first.nextCursor });
    expect(each("preview", second.notes)).toEqual(["Note 1"]);
  });

  it("looks past the first 1000 notes, which is all KV returns at a time", async () => {
    const oldest = await save("Quetta Traders", "The oldest note");
    const newer = Array.from({ length: 1005 }, (_, i) => `1${String(i).padStart(8, "0")}-000000`);
    await Promise.all(
      newer.map((id) =>
        env.NOTES.put(`note:${id}`, "{}", {
          metadata: { id, customer: "Someone else", kind: "other", tags: [], createdAt: "", preview: "" },
        }),
      ),
    );
    const { data } = await callTool("list_notes", { customer: "Quetta" });
    expect(each("id", data.notes)).toEqual([oldest.id]);
  }, 30_000);

  it("says what to do when nothing matches", async () => {
    expect((await callTool("list_notes", {})).text).toContain("create_note");
    const filtered = await callTool("list_notes", { customer: "Nobody" });
    expect(filtered.isError).toBe(false);
    expect(filtered.text).toContain("without filters");
  });
});

describe("delete_note", () => {
  it("deletes only the note it was given", async () => {
    const keep = await save("Karachi Foods", "Keep me");
    const remove = await save("Karachi Foods", "Remove me");
    const { data, text } = await callTool("delete_note", { id: remove.id });
    expect(data.deleted.text).toBe("Remove me");
    expect(text).toContain("about a minute");
    const { data: left } = await callTool("list_notes", {});
    expect(each("id", left.notes)).toEqual([keep.id]);
  });
});

describe("errors the model can fix", () => {
  it.each(["get_note", "delete_note"])("%s points to list_notes for an unknown ID", async (tool) => {
    const { isError, text } = await callTool(tool, { id: MISSING_ID });
    expect(isError).toBe(true);
    expect(text).toContain(MISSING_ID);
    expect(text).toContain("list_notes");
  });

  it.each([
    ["delete_note", { id: "Karachi Foods" }, "come from list_notes"],
    ["create_note", { customer: " ", text: "Hi" }, "Give the customer's name."],
    ["create_note", { customer: "Karachi Foods", text: " " }, "Write what the note should say."],
    ["create_note", { customer: "Karachi Foods", text: "x".repeat(2001) }, "under 2000 characters"],
    ["create_note", { customer: "Karachi Foods", text: "Hi", kind: "email" }, "meeting"],
    ["create_note", { customer: "Karachi Foods", text: "Hi", tags: ["price list"] }, "price-list"],
    ["list_notes", { limit: 500 }, "<=50"],
  ])("%s refuses %o", async (tool, args, hint) => {
    const { isError, text } = await callTool(tool, args);
    expect(isError).toBe(true);
    expect(text).toContain(hint);
    expect((await env.NOTES.list()).keys).toEqual([]);
  });
});
