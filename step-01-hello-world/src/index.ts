import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

// Built once when the Worker starts. It calls createServer again for every
// request, so nothing about one user's call can reach another's.
const handleMcp = createMcpHandler(createServer);

export default {
  fetch(request, env, ctx) {
    return handleMcp(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
