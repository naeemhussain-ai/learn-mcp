import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// delete_note done badly, on purpose. The real server never uses this file.
// comparison/README.md explains what is wrong with it.
export function createBadServer(kv: KVNamespace) {
  const server = new McpServer({ name: "bad-example", version: "1.0.0" });

  server.registerTool(
    "process_item",
    { inputSchema: z.object({ data: z.string().optional() }) },
    async ({ data }) => {
      await kv.delete(`note:${data}`);
      return { content: [{ type: "text", text: "ok" }] };
    },
  );

  return server;
}
