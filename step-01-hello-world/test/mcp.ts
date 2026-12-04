import { exports } from "cloudflare:workers";

type Result = {
  isError?: boolean;
  content?: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
  tools?: { name: string; inputSchema: { required?: string[] } }[];
};

let nextId = 1;

// The 2026-07-28 spec has no handshake, so every request says which version
// and client it comes from.
export async function rpc(method: string, params: Record<string, unknown> = {}) {
  const id = nextId++;
  const headers: Record<string, string> = {
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": method,
  };
  if (typeof params.name === "string") headers["mcp-name"] = params.name;

  const response = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "tests", version: "1.0.0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });

  const body = await response.text();
  const json = body.startsWith("{") ? body : (body.match(/^data: (.+)$/m)?.[1] ?? "{}");
  const message = JSON.parse(json) as { id?: number; result?: Result; error?: { message: string } };
  return { status: response.status, headers: response.headers, sentId: id, ...message };
}

export const callTool = (name: string, args: Record<string, unknown>) =>
  rpc("tools/call", { name, arguments: args });
