import { reset } from "cloudflare:test";
import { afterEach, describe, expect, it } from "vitest";
import { callTool, rpc, save, send } from "./mcp";

afterEach(() => reset());

describe("resources/list", () => {
  it("lists each note with its address and a name a person can recognize", async () => {
    const note = await save("Karachi Foods", "Wants a price list");
    const { result } = await rpc("resources/list");
    expect(result?.resources).toEqual([
      expect.objectContaining({
        uri: `note://${note.id}`,
        title: expect.stringContaining("Karachi Foods (call, "),
        description: "Wants a price list",
        mimeType: "text/plain",
      }),
    ]);
  });

  it("lists only the 50 newest, and an older note can still be read", async () => {
    const oldest = await save("Quetta Traders", "The oldest note");
    for (let n = 0; n < 50; n++) await save("Karachi Foods", `Note ${n}`);
    const { result } = await rpc("resources/list");
    const uris = result?.resources?.map((resource) => resource.uri) ?? [];
    expect(uris).toHaveLength(50);
    expect(uris).not.toContain(`note://${oldest.id}`);
    const read = await rpc("resources/read", { uri: `note://${oldest.id}` });
    expect(read.result?.contents?.[0]?.text).toContain("The oldest note");
  });

  it("offers the note://{id} template", async () => {
    const { result } = await rpc("resources/templates/list");
    expect(result?.resourceTemplates?.map((t) => t.uriTemplate)).toEqual(["note://{id}"]);
  });
});

describe("resources/read", () => {
  it("returns the whole note, not the preview", async () => {
    const text = "He wants a price list on Friday. ".repeat(10).trim();
    const note = await save("Karachi Foods", text);
    const uri = `note://${note.id}`;
    const { result } = await rpc("resources/read", { uri });
    expect(result?.contents).toEqual([
      { uri, mimeType: "text/plain", text: expect.stringContaining(text) },
    ]);
    expect(result?.contents?.[0]?.text).toContain("Karachi Foods");
  });

  it.each(["note://2wooe3l19-000000", "note://karachi", "note://..%2Fsecret"])(
    "says that %s does not exist",
    async (uri) => {
      const { result, error } = await rpc("resources/read", { uri });
      expect(result).toBeUndefined();
      expect(error).toMatchObject({ code: -32602, data: { uri } });
    },
  );
});

describe("list-changed notification", () => {
  it("reaches a listening app when a note is saved and when it is deleted", async () => {
    const stream = await send("subscriptions/listen", {
      notifications: { resourcesListChanged: true },
    });
    const reader = stream.body!.getReader();
    const decoder = new TextDecoder();
    const next = async () => decoder.decode((await reader.read()).value);
    expect(await next()).toContain("notifications/subscriptions/acknowledged");

    const { data: note } = await callTool("create_note", { customer: "Karachi Foods", text: "Hi" });
    expect(await next()).toContain("notifications/resources/list_changed");
    await callTool("delete_note", { id: note.id });
    expect(await next()).toContain("notifications/resources/list_changed");
    await reader.cancel();
  });
});
