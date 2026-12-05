import { env } from "cloudflare:workers";
import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

// The handler is built once, but every request gets its own server. The notes
// are not kept here: they live in KV, where every copy of the Worker sees them.
const handleMcp = createMcpHandler(() => createServer(env.NOTES, notesChanged));

// Tells the apps that are listening to this copy of the Worker to fetch the
// list of notes again.
function notesChanged() {
  handleMcp.notify.resourcesChanged();
}

export default {
  fetch(request, env, ctx) {
    return handleMcp(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
