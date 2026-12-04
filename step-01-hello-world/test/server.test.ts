import { describe, expect, it } from "vitest";
import { timeIn } from "../src/time";
import { callTool, rpc } from "./mcp";

describe("tools", () => {
  it("lists greet and get_time", async () => {
    const { result } = await rpc("tools/list");
    expect(result?.tools?.map((tool) => tool.name).sort()).toEqual(["get_time", "greet"]);
  });

  it("greets by name", async () => {
    const { result } = await callTool("greet", { name: "Ayesha" });
    expect(result?.structuredContent).toEqual({
      greeting: "Hello, Ayesha! Welcome to Stockroom.",
    });
  });

  it("refuses an empty name", async () => {
    const { result } = await callTool("greet", { name: "   " });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("Give the person's name.");
  });

  it("uses UTC when no timezone is given", async () => {
    const { result } = await callTool("get_time", {});
    expect(result?.structuredContent?.timezone).toBe("UTC");
  });

  it("says how to fix an unknown timezone", async () => {
    const { result } = await callTool("get_time", { timezone: "Lahore" });
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain("Asia/Karachi");
  });
});

describe("timeIn", () => {
  it("converts to the local date, not just the hour", () => {
    const lateEvening = new Date("2026-12-04T20:30:00Z");
    expect(timeIn("Asia/Karachi", lateEvening)?.local).toBe("Saturday, 5 December 2026 at 01:30");
  });
});

describe("no shared state", () => {
  it("gives 20 concurrent callers their own greeting", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Customer ${i + 1}`);
    const replies = await Promise.all(names.map((name) => callTool("greet", { name })));

    replies.forEach((reply, i) => {
      expect(reply.id).toBe(reply.sentId);
      expect(reply.result?.structuredContent?.greeting).toBe(
        `Hello, ${names[i]}! Welcome to Stockroom.`,
      );
    });
  });

  it("never hands out a session", async () => {
    const { headers } = await rpc("tools/list");
    expect(headers.get("mcp-session-id")).toBeNull();
  });
});
