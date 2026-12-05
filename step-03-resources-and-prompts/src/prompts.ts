import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { noteTag } from "./tag";

export function registerPrompts(server: McpServer) {
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize this week's notes",
      description: "A summary of the customer notes from the last 7 days, by customer.",
      argsSchema: z.object({
        // Some apps send an empty string for a box the user left empty.
        tag: z
          .union([z.literal(""), noteTag])
          .optional()
          .describe("Only notes with this tag, for example ramadan. Leave it empty for all notes."),
      }),
    },
    ({ tag }) => ({
      messages: [{ role: "user", content: { type: "text", text: summaryRequest(tag) } }],
    }),
  );
}

function summaryRequest(tag?: string) {
  const which = tag ? `the customer notes with the tag "${tag}"` : "all customer notes";
  const filter = tag ? ` with the tag "${tag}"` : "";
  return `Summarize ${which} from the last 7 days.

1. Find them with list_notes${filter}. It returns the newest first, so ask for the next page until the notes are older than 7 days.
2. When a preview is cut off, read the whole note with get_note. If I attached notes to this chat (note:// resources), you already have their full text.
3. Write the summary by customer: what happened, what we promised, and by when. Put anything that is late or due soon at the top.
4. Give the note ID for each point. If there are no notes, say so.`;
}
