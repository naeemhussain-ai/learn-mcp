Live server: https://learn-mcp-step-02.jonathon-site.workers.dev/mcp

# Step 02: Designing Good Tools

A notes server for sales reps. They tell Claude or ChatGPT what happened with a customer, and it keeps the note. It has four tools:

- `list_notes` finds notes, newest first, by customer or kind, one page at a time.
- `get_note` returns the full text of one note.
- `create_note` saves a note.
- `delete_note` deletes one for good.

## Run it

```
npm install
npm run dev        # http://localhost:8787/mcp, with its own local notes
npm test
npm run typecheck
npm run deploy
```

To deploy it to another account, create the store first and put its ID in `wrangler.jsonc`:

```
npx wrangler kv namespace create learn-mcp-step-02-notes
```

## Files

- `src/server.ts`: the four tools, with their descriptions, schemas and error messages.
- `src/notes.ts`: saves, reads, lists and deletes notes in Workers KV.
- `comparison/`: the same tool done badly and done well, and what goes wrong with the bad one.
- `test/`: sends real MCP requests to the Worker.

## Choices

- **Notes are in KV, not in memory.** Cloudflare runs many copies of the Worker and stops them when it likes. A note in one copy's memory would be missing in the next.
- **`list_notes` returns previews.** Full notes would fill the model's context. It asks `get_note` for the one it needs.
- **IDs start with a countdown.** KV can only list keys in alphabetical order, so a newer note gets a smaller ID and comes first.
- **Errors say what to do next.** A wrong ID points to `list_notes`.
- **Reading and deleting are separate tools.** Only `delete_note` has `destructiveHint`, so the app can ask before deleting without asking before every read.
- **The server says what it is for.** Claude loads a connector's tools only when it thinks it needs them, so the server also sends short `instructions`.

## Found on the live server

**KV is slow to agree with itself.** Three seconds after a note was deleted, `list_notes` still showed it, and deleting it again worked a second time. A minute later it was gone. The local tests never show this. So the replies of `create_note` and `delete_note` now say that the list can be a minute behind.

**Claude has its own memory, and it can win.** "Save that for me" went into Claude's memory, not into the notes. A clearer description and the server `instructions` did not change that: the Worker's log shows no tool call for that prompt, so Claude decided without loading the tools. "Log it" worked the first time. After "It belongs in our customer notes", Claude moved the note over (`claude-4.png`).

**A hint is only a hint.** ChatGPT asked before saving and deleting. Claude was in Auto mode and did both without asking. `destructiveHint` does not protect anything by itself, so the real check has to be on the server.

**Dates are in UTC.** A note saved just after midnight in Pakistan got yesterday's date, and Claude noticed. The replies now say UTC after the date.

## Not done yet

There is no login. Anyone who has the URL can read, add and delete notes, so it must not hold real customer data. Sign-in comes in step 4.

## Five prompts to check that the right tool is picked

None of them names a tool.

| Prompt | Tool it should pick | ChatGPT | Claude |
| --- | --- | --- | --- |
| I just called Ali at Karachi Foods. He wants a price list for basmati rice and cooking oil by Friday, delivery to his Korangi warehouse, and he can only pay after 15 days. Save that for me. | `create_note` | Yes, after asking for permission | No, three times out of three. It used its own memory |
| Lahore Textiles ordered 50 rolls of cotton today. Log it. | `create_note` | Yes, after asking for permission | Yes |
| What do we have on Karachi Foods? (in a new chat) | `list_notes` | Yes | Yes. It also searched Gmail and past chats |
| When can Ali pay, and where does he want the delivery? | `get_note` | Yes. The preview was cut off, so it opened the full note | Yes |
| The Lahore Textiles order was cancelled. Remove that note. | `delete_note` | Yes, after asking for permission, and with the right ID | Yes, with the right ID |

Prompts 3 and 4 were sent as one message. Neither app asked before reading.

## Reflection

- What I learned: The AI never sees my code. It picks a tool from its name and description, so those words matter a lot.
- What was hard, and how I got past it: When I said "Save that for me", Claude used its own memory and not my server. Changing the description did not fix it. Saying "our customer notes" did.
- What I will learn next on my own: How to protect notes on the server, because ChatGPT asked before deleting and Claude did not.

Claude Code wrote the code for this step and drafted these three lines. I read them and kept them.
