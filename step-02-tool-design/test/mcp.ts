import { exports } from "cloudflare:workers";

type Tool = {
  name: string;
  title?: string;
  description?: string;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
};

type Result = {
  isError?: boolean;
  content?: { type: string; text: string }[];
  // The shape depends on the tool, and the tests check it.
  structuredContent?: any;
  tools?: Tool[];
  instructions?: string;
};

type Send = (request: Request) => Promise<Response>;

const toWorker: Send = (request) => exports.default.fetch(request);

let nextId = 1;

// The 2026-07-28 spec has no handshake, so every request says which version
// and client it comes from.
export async function rpc(
  method: string,
  params: Record<string, unknown> = {},
  send: Send = toWorker,
) {
  const id = nextId++;
  const headers: Record<string, string> = {
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": method,
  };
  if (typeof params.name === "string") headers["mcp-name"] = params.name;

  const request = new Request("http://localhost/mcp", {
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
  const response = await send(request);

  const body = await response.text();
  const json = body.startsWith("{") ? body : (body.match(/^data: (.+)$/m)?.[1] ?? "{}");
  const message = JSON.parse(json) as { id?: number; result?: Result; error?: { message: string } };
  return { status: response.status, ...message };
}

export async function callTool(name: string, args: Record<string, unknown>, send?: Send) {
  const { result } = await rpc("tools/call", { name, arguments: args }, send);
  return {
    isError: result?.isError ?? false,
    text: result?.content?.[0]?.text ?? "",
    data: result?.structuredContent,
  };
}
