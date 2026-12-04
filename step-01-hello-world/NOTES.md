Live server: https://learn-mcp-step-01.jonathon-site.workers.dev/mcp

# Step 01: Hello World

A remote MCP server with two tools, running on Cloudflare Workers:

- `greet` takes a name and returns a greeting.
- `get_time` takes an optional IANA timezone (UTC if none is given) and returns the current date and time there.

## Run it

```
npm install
npm run dev        # http://localhost:8787/mcp
npm test
npm run typecheck
npm run deploy
```

To try it by hand: `npx @modelcontextprotocol/inspector`, then connect to the `/mcp` URL over Streamable HTTP.

## Files

- `src/index.ts`: the Worker. Passes every request to the MCP handler.
- `src/server.ts`: the two tools.
- `src/time.ts`: turns a timezone into a readable date and time.
- `test/`: sends real MCP requests to the Worker.

## Choices

- **A new server for every request.** The handler is created once, but it calls `createServer` each time, so no call can see another one's data.
- **A wrong timezone returns an error that says what to send instead.** People say "Lahore", but the code needs `Asia/Karachi`. With that hint the model can fix the call itself.
- **No login yet.** The tools hold no private data. Sign-in comes in step 4.

## What happens with one shared server

The 20-call test passes even if one server is shared by everyone, because these tools answer at once and the calls never overlap. With a tool that waits up to 30 ms, 19 of the 20 calls failed with "Internal server error" on a shared server, and none failed with a new server per request. So the test alone doesn't prove the design is safe. The factory in `src/index.ts` is what keeps calls apart.

## Reflection

Claude Code wrote the code for this step and drafted these three lines. I read them and kept them.

- **What I learned:** ChatGPT and Claude do not talk to each other. Both of them talk to my server. I have one server and it works in both.
- **What was hard, and how I got past it:** I could not find where to add a custom connector in Claude. I checked the Connectors page again, added my server link there, and it connected.
- **What I will learn next on my own:** How a server saves data. I will read about Workers KV in the Cloudflare docs before step 2.
