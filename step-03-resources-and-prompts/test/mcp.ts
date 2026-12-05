import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import worker from "../src/index";

type Tool = {
  name: string;
  title?: string;
  description?: string;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
};

type Resource = {
  uri: string;
  name: string;
  title?: string;
  description?: string;
  mimeType?: string;
};

type Prompt = { name: string; title?: string; arguments?: { name: string; required?: boolean }[] };

type Result = {
  isError?: boolean;
  content?: { type: string; text: string }[];
  // The shape depends on the tool, and the tests check it.
  structuredContent?: any;
  tools?: Tool[];
  instructions?: string;
  resources?: Resource[];
  resourceTemplates?: { uriTemplate: string }[];
  contents?: { uri: string; mimeType?: string; text: string }[];
  prompts?: Prompt[];
  messages?: { role: string; content: { type: string; text: string } }[];
};

let nextId = 1;

// The 2026-07-28 spec has no handshake, so every request says which version
// and client it comes from.
export function send(method: string, params: Record<string, unknown> = {}) {
  const headers: Record<string, string> = {
    host: "localhost",
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
    "mcp-method": method,
  };
  const target = params.name ?? params.uri;
  if (typeof target === "string") headers["mcp-name"] = target;

  const request = new Request<unknown, IncomingRequestCfProperties>("http://localhost/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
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
  // Called directly and not through `exports`, because a Worker can't write to
  // a stream that another test request holds open.
  return worker.fetch(request, env, createExecutionContext());
}

export async function rpc(method: string, params?: Record<string, unknown>) {
  const response = await send(method, params);
  const body = await response.text();
  const json = body.startsWith("{") ? body : (body.match(/^data: (.+)$/m)?.[1] ?? "{}");
  const message = JSON.parse(json) as {
    id?: number;
    result?: Result;
    error?: { code: number; message: string; data?: unknown };
  };
  return { status: response.status, ...message };
}

export async function callTool(name: string, args: Record<string, unknown>) {
  const { result } = await rpc("tools/call", { name, arguments: args });
  return {
    isError: result?.isError ?? false,
    text: result?.content?.[0]?.text ?? "",
    data: result?.structuredContent,
  };
}

export async function save(customer: string, text: string, kind = "call") {
  const { data } = await callTool("create_note", { customer, text, kind });
  // Two notes saved in the same millisecond have no fixed order.
  await scheduler.wait(2);
  return data;
}
