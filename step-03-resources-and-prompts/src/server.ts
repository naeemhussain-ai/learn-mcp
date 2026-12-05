import { McpServer } from "@modelcontextprotocol/server";
import { registerPrompts } from "./prompts";
import { registerResources } from "./resources";
import { registerTools } from "./tools";

export function createServer(kv: KVNamespace, notesChanged: () => void) {
  const server = new McpServer(
    { name: "learn-mcp-step-03", version: "1.0.0" },
    {
      instructions:
        "Shared customer notes for a sales team: calls, meetings, orders and promises. When the user tells you something about a customer and wants it kept, save it here with create_note. When they ask about a customer, look here with list_notes.",
    },
  );
  registerTools(server, kv, notesChanged);
  registerResources(server, kv);
  registerPrompts(server);
  return server;
}
