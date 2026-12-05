import { z } from "zod";

const ONE_WORD = /^[\p{L}\p{M}\p{N}-]+$/u;
const HINT =
  "A tag is one word of up to 20 letters, numbers or hyphens, for example ramadan or price-list.";

// Tags are kept in each key's KV metadata, which can't be bigger than 1024
// bytes, so they are short and few.
// ONE_WORD is checked with refine() and not regex(), so it stays out of the
// schema that apps get: ChatGPT refuses a server that has \p{...} in a pattern.
export const noteTag = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, HINT)
  .max(20, HINT)
  .refine((tag) => ONE_WORD.test(tag), HINT);
