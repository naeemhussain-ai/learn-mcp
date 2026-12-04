export function timeIn(timezone: string, date: Date) {
  try {
    const format = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      dateStyle: "full",
      timeStyle: "short",
    });
    return {
      timezone: format.resolvedOptions().timeZone,
      local: format.format(date),
      utc: date.toISOString(),
    };
  } catch {
    // Intl throws a RangeError for a timezone it doesn't know.
    return null;
  }
}
