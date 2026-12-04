import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { timeIn } from "./time";

export function createServer() {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      description:
        "Greet a person by name. Use it when the user asks to greet, welcome or say hello to someone.",
      inputSchema: z.object({
        name: z
          .string()
          .trim()
          .min(1, "Give the person's name.")
          .max(80, "Keep the name under 80 characters.")
          .describe("The person's name, for example Ayesha"),
      }),
      outputSchema: z.object({ greeting: z.string() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting },
      };
    },
  );

  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Get the current date and time in a timezone. Use it when the user asks what time or date it is, here or in another city.",
      inputSchema: z.object({
        timezone: z
          .string()
          .trim()
          .max(60)
          .default("UTC")
          .describe("IANA timezone name, for example Asia/Karachi for Lahore. Defaults to UTC."),
      }),
      outputSchema: z.object({
        timezone: z.string(),
        local: z.string().describe("Date and time in that timezone, for reading"),
        utc: z.string().describe("The same moment in UTC, ISO 8601"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone }) => {
      const now = timeIn(timezone, new Date());
      if (!now) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `"${timezone}" is not a timezone I know. Use an IANA name such as Asia/Karachi or Europe/London, then try again.`,
            },
          ],
        };
      }
      return {
        content: [{ type: "text", text: `${now.local} (${now.timezone})` }],
        structuredContent: now,
      };
    },
  );

  return server;
}
