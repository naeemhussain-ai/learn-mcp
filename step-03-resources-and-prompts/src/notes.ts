export const KINDS = ["call", "meeting", "order", "other"] as const;

export type Kind = (typeof KINDS)[number];

export type Note = {
  id: string;
  customer: string;
  kind: Kind;
  tags: string[];
  text: string;
  createdAt: string;
};

export type NoteSummary = Omit<Note, "text"> & { preview: string };

type ListOptions = {
  customer?: string;
  kind?: Kind;
  tag?: string;
  limit: number;
  cursor?: string;
};

export const NOTE_ID = /^[0-9a-z]{9}-[0-9a-f]{6}$/;

const PREFIX = "note:";
const PREVIEW_LENGTH = 80;

// KV lists keys in alphabetical order. An ID starts with a countdown from this
// number, so a newer note gets a smaller ID and is listed first.
const FAR_FUTURE = 9_999_999_999_999;

function newId(now: Date) {
  const countdown = (FAR_FUTURE - now.getTime()).toString(36);
  return `${countdown}-${crypto.randomUUID().slice(0, 6)}`;
}

function preview(text: string) {
  const letters = Array.from(text.replace(/\s+/g, " "));
  if (letters.length <= PREVIEW_LENGTH) return letters.join("");
  return letters.slice(0, PREVIEW_LENGTH).join("") + "...";
}

export function about(note: Omit<Note, "text">) {
  const details = [note.kind, `${note.createdAt.slice(0, 10)} UTC`];
  if (note.tags.length > 0) details.push(`tags: ${note.tags.join(" ")}`);
  return `${note.customer} (${details.join(", ")})`;
}

export async function createNote(
  kv: KVNamespace,
  input: Pick<Note, "customer" | "kind" | "tags" | "text">,
): Promise<Note> {
  const now = new Date();
  const note: Note = { id: newId(now), ...input, createdAt: now.toISOString() };
  const { text, ...rest } = note;

  // The summary goes in the key's metadata, so listing doesn't have to open
  // every note.
  const metadata: NoteSummary = { ...rest, preview: preview(text) };
  await kv.put(PREFIX + note.id, JSON.stringify(note), { metadata });
  return note;
}

export function getNote(kv: KVNamespace, id: string) {
  return kv.get<Note>(PREFIX + id, "json");
}

export async function deleteNote(kv: KVNamespace, id: string) {
  const note = await getNote(kv, id);
  if (note) await kv.delete(PREFIX + id);
  return note;
}

export async function listNotes(kv: KVNamespace, options: ListOptions) {
  const { kind, tag, limit, cursor } = options;
  const customer = options.customer?.toLowerCase();
  const found: NoteSummary[] = [];
  let kvCursor: string | undefined;

  // Look for one note more than asked, to know whether there is a next page.
  do {
    const page = await kv.list<NoteSummary>({ prefix: PREFIX, cursor: kvCursor });
    for (const { metadata: note } of page.keys) {
      if (!note) continue;
      if (cursor && note.id <= cursor) continue;
      if (kind && note.kind !== kind) continue;
      if (tag && !note.tags.includes(tag)) continue;
      if (customer && !note.customer.toLowerCase().includes(customer)) continue;
      found.push(note);
      if (found.length > limit) break;
    }
    kvCursor = page.list_complete ? undefined : page.cursor;
  } while (kvCursor && found.length <= limit);

  const notes = found.slice(0, limit);
  return { notes, nextCursor: found.length > limit ? notes.at(-1)?.id : undefined };
}
