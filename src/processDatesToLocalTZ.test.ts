import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { RaceLink } from "./types";
import { advanceTo, clear } from "jest-date-mock";

jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("processDatesToLocalTZ", () => {
  afterEach(() => {
    clear();
  });

  it("should convert a race later today to today (London time)", () => {
    // Mock current time: 2025-06-06T07:51:16+01:00 (London time)
    advanceTo(new Date("2025-06-06T07:51:16+01:00"));
    const raceLinks: RaceLink[] = [{ text: "16:34 Romford", href: "/race1" }];
    const result = processDatesToLocalTZ(raceLinks);
    expect(result[0].timestamp.startsWith("2025-06-06T15:34")).toBe(true);
  });

  it("should convert a race earlier today to tomorrow (London time)", () => {
    advanceTo(new Date("2025-06-06T20:00:00+01:00"));
    const raceLinks: RaceLink[] = [{ text: "16:34 Romford", href: "/race1" }];
    const result = processDatesToLocalTZ(raceLinks);
    expect(result[0].timestamp.startsWith("2025-06-06")).toBe(true);
  });

  it("should skip links with missing text or href", () => {
    advanceTo(new Date("2025-06-06T07:51:16+01:00"));
    const raceLinks: RaceLink[] = [
      { text: "", href: "/race1" },
      { text: "16:34 Romford", href: "" },
      { text: undefined as unknown as string, href: "/race1" },
      { text: "16:34 Romford", href: undefined as unknown as string },
    ];
    const result = processDatesToLocalTZ(raceLinks);
    expect(result.length).toBe(0);
  });

  it("should skip links with invalid time format", () => {
    advanceTo(new Date("2025-06-06T07:51:16+01:00"));
    const raceLinks: RaceLink[] = [
      { text: "Romford", href: "/race1" },
      { text: "abc Romford", href: "/race2" },
      { text: "99:99 Romford", href: "/race3" },
    ];
    const result = processDatesToLocalTZ(raceLinks);
    expect(result.length).toBe(0);
  });
});
