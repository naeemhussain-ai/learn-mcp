# One tool, done badly and done well

Both tools delete a note. The bad one is in `bad-delete.ts`, the good one is `delete_note` in `src/server.ts`.

| | Bad: `process_item` | Good: `delete_note` |
| --- | --- | --- |
| Name | Could mean anything | Uses the words a user says |
| Description | None | What it does, when to use it, that it can't be undone, and which tool finds the ID |
| Input | `data`, any text, optional | `id`, required, must look like a note ID |
| Annotations | None | `destructiveHint: true`, so the app can ask the user first |
| Note not found | Says "ok" | Says so, and points to `list_notes` |
| Result | "ok" | The note that was deleted |

## What goes wrong

A user says: "Delete the note about Karachi Foods."

**With the bad tool**, the model has to guess that `process_item` deletes notes. If it does, it has no ID, and nothing says it needs one, so it can send `data: "Karachi Foods"`. No note has that key, so nothing is deleted. The tool still answers "ok", and the user is told the note is gone.

**With the good tool**, the same call is refused before any code runs: "That is not a note ID. Note IDs look like 2wn5d3k8q-4f9a1c and come from list_notes." The model now knows its next step.

`test/comparison.test.ts` runs this exact case against both tools.

## Why the good one gets called correctly more often

The model never sees the code. It picks a tool from the name, the description and the input schema, so a missing description is missing information. Some apps also search the tool names for the user's words before the model sees any of them, and nobody asks to "process an item".

Only the case above is tested. How often a model picks each tool was not measured.
