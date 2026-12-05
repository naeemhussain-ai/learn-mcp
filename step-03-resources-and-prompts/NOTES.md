Live server: https://learn-mcp-step-03.jonathon-site.workers.dev/mcp

# Step 03: Resources and Prompts

The notes server from step 2, with two more ways to reach the same notes:

- **Tools**: `list_notes`, `get_note`, `create_note` and `delete_note`, as before. A note can now also have up to 3 tags.
- **Resources**: every note has an address, `note://{id}`, so a person can attach it to a chat.
- **Prompt**: `summarize_notes` asks for a summary of the last 7 days, for all notes or for one tag.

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
npx wrangler kv namespace create learn-mcp-step-03-notes
```

## Files

- `src/server.ts`: puts the server together from the next three files.
- `src/tools.ts`, `src/resources.ts`, `src/prompts.ts`: one file for each kind.
- `src/notes.ts`: saves, reads, lists and deletes notes in Workers KV.
- `src/tag.ts`: what a tag may look like, used by the tools and the prompt.
- `test/`: sends real MCP requests to the Worker.

## Tool, resource or prompt?

The question is who decides to use it. The model picks tools, the person or the app picks resources, and the person picks prompts.

| Feature | It is a | Why |
| --- | --- | --- |
| `create_note`, `delete_note` | Tool | They change data. Resources and prompts must not |
| `list_notes` | Tool | The model has to choose the customer, kind or tag from what the user said |
| `get_note` | Tool | The model needs the full text in the middle of an answer, without asking the user to attach it |
| `note://{id}` | Resource | A rep already knows which note matters and attaches it before asking |
| `summarize_notes` | Prompt | A manager sends the same request every week and should not have to type it |

Nothing has to move. `get_note` and `note://{id}` return the same text, and I kept both: not every app shows resources, and without `get_note` the model could not open a note by itself.

## Why prompts are rarely used

A prompt only does something if the person knows it is there and picks it from a menu, and not every app has that menu. The model can't pick it. It is also sent as a whole message, so a long one fills the chat each time.

A skill served over MCP (step 10) does the same job differently:

| | Prompt | Skill |
| --- | --- | --- |
| Who picks it | The person | The model, when the task fits its description. The person can ask for it too |
| When it loads | All of it, when it is picked | First only the name and description, the rest when it is needed |
| Across apps | Needs a prompt menu in the app | Is read as a resource, so it needs no menu of its own |

## The list-changed notification

When a note is saved or deleted, the server tells listening apps to fetch the resource list again.

It only reaches an app that has a `subscriptions/listen` stream open on the same copy of the Worker. `notify` keeps its listeners in that copy's memory, and Cloudflare runs many copies. An app on another copy hears nothing and sees the new note the next time it asks for the list. That is fine here, because nothing is lost: the notes are in KV, and the notification only saves a wait. Step 11 covers state that all copies share.

To watch it, run `npm run dev` and use two Git Bash windows. Run this in both first:

```bash
URL=http://localhost:8787/mcp
H=(-H "content-type: application/json" -H "accept: application/json, text/event-stream" -H "mcp-protocol-version: 2026-07-28")
META='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"curl","version":"1"},"io.modelcontextprotocol/clientCapabilities":{}}'
```

Window 1 listens and stays open:

```bash
curl -N $URL "${H[@]}" -H "mcp-method: subscriptions/listen" -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"notifications":{"resourcesListChanged":true},'"$META"'}}'
```

Window 2 saves a note:

```bash
curl $URL "${H[@]}" -H "mcp-method: tools/call" -H "mcp-name: create_note" -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_note","arguments":{"customer":"Karachi Foods","text":"Wants a price list"},'"$META"'}}'
```

Window 1 then shows `notifications/resources/list_changed`.

I also tried it once on the live server, from one PC, and both the save and the delete arrived. That is luck and not a promise: both requests must have reached the same copy.

## How the apps show them (December 2026)

**Claude** (claude.ai) asks for `resources/list` and `prompts/list` as soon as the connector is added, and both show up in the **+** menu under **Plugins**:

- Searching "Karachi" there finds the note as "Karachi Foods (call, …)" (`claude-4.png`). Picking it sends one `resources/read` and attaches the note to the message as a text file. Asked "When can this customer pay, and what did we promise him?", Claude answered from it without calling a tool (`claude-3.png`).
- Searching "Summarize" finds the prompt. Picking it opens a small form for the tag (`claude-2.png`), then sends `prompts/get` and attaches the text as a file called `summarize_notes_text`. Claude called `list_notes` with the tag and `get_note` twice and wrote the summary, with the note IDs and the Quetta deadline first (`claude.png`).

Two things I did not expect. The attached note's card shows the resource's `name`, which is the note ID, and not its title, so a rep sees `2woocjf0g-3f20a5` and not "Karachi Foods". And Claude treats the prompt like any attached file: it first checks "whether the attached file's instructions should be followed".

**ChatGPT** only uses the tools. In the call log of the live Worker it asks for `server/discover`, `tools/list` and `tools/call`, never for `resources/list` or `prompts/list`. Typing `@Karachi Foods` offers no note to attach, and `/summ` offers no prompt. Asking in plain words still works: "Summarize this week's notes that have the tag ramadan, by customer, with what is due soon at the top" made it call `list_notes` with the tag and `get_note` twice, and the summary was right (`chatgpt.png`). This is the reason `get_note` stayed.

**The MCP Inspector** shows everything, so I used it to check the resource and the prompt:

```
npx @modelcontextprotocol/inspector --transport http --server-url https://learn-mcp-step-03.jonathon-site.workers.dev/mcp --protocol-era modern
```

Turn the server on, then open **Resources** and pick a note (`inspector-resource.png`, a `resources/read`), or open **Prompts**, type `ramadan` as the tag and press **Get Prompt** (`inspector-prompt.png`, a `prompts/get`). It needs Node 24.22.1 or later.

## ChatGPT refused the server once

The first deploy of this step could not be added to ChatGPT: "Some app settings were rejected". The cause was the tag check, `/^[\p{L}\p{M}\p{N}-]+$/u`. Zod writes a regex into the tool's JSON Schema as a `pattern`, and ChatGPT does not accept `\p{...}` there, so it refused the whole server, not only `create_note`.

The check is now in a `refine()`, which runs on the server and is not written into the schema. A test makes sure no `\p{` ends up in `tools/list` again.

## Choices

- **The resource list has the 50 newest notes.** The SDK sends that list in one piece, without pages. An older note can still be read by its address, and `list_notes` finds it.
- **A resource starts with the customer, kind and date.** On its own, the text "He can pay after 15 days" does not say who.
- **A tag is one word.** It goes into the prompt's message, so a sentence is refused. Otherwise a tag could smuggle in instructions.
- **A tag is not a kind.** `kind` is always one of four. Tags are the team's own words, for example `ramadan`.

## Not done yet

There is no login. Anyone who has the URL can read, add and delete notes, so it must not hold real customer data. Sign-in comes in step 4.

## Reflection

- What I learned: Tools, resources and prompts are picked by different people. The model picks a tool, but the user picks a resource or a prompt from a menu, and ChatGPT has no such menu yet.
- What was hard, and how I got past it: ChatGPT refused the whole server because of one regex in the tag check. I moved that check into refine() so it stays out of the schema, and then it worked.
- What I will learn next on my own: How to add a login, so that only my own team can read and delete the notes.

Claude Code wrote the code for this step and drafted these three lines. I read them and kept them.
