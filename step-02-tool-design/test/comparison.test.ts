import { createExecutionContext, reset } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { createMcpHandler } from "agents/mcp/server";
import { afterEach, expect, it } from "vitest";
import { createBadServer } from "../comparison/bad-delete";
import { callTool } from "./mcp";

const badHandler = createMcpHandler(() => createBadServer(env.NOTES));
const toBadServer = (request: Request) => badHandler(request, env, createExecutionContext());

afterEach(() => reset());

// "Delete the note about Karachi Foods": a model with no ID at hand may well
// send the name.
it("the bad tool says ok and deletes nothing, the good one says what is missing", async () => {
  await callTool("create_note", { customer: "Karachi Foods", text: "Wants a price list" });

  const bad = await callTool("process_item", { data: "Karachi Foods" }, toBadServer);
  expect(bad).toMatchObject({ isError: false, text: "ok" });
  expect((await env.NOTES.list()).keys).toHaveLength(1);

  const good = await callTool("delete_note", { id: "Karachi Foods" });
  expect(good.isError).toBe(true);
  expect(good.text).toContain("list_notes");
});
