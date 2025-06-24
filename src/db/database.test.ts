import { Pool, QueryResult } from "pg";
import { ProcessedRaceLink } from "../types";
import {
  saveProcessedRaceLinks,
  insertRace,
  insertRaceData,
  findRace,
  getRaceData,
  getRaceDataByRaceId,
  getRacesByDay,
} from "./database";

// Mock sleep utility
jest.mock("../utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

// Mock pg Pool
jest.mock("pg", () => {
  const mockPool = {
    query: jest.fn() as jest.Mock<Promise<QueryResult<Record<string, unknown>>>, unknown[]>,
    end: jest.fn(),
  };
  return { Pool: jest.fn(() => mockPool) };
});

// Helper function to create mock query result
function createMockQueryResult<T extends Record<string, unknown>>(rows: T[]): QueryResult<T> {
  return {
    rows,
    command: "",
    rowCount: rows.length,
    oid: 0,
    fields: [],
  };
}

// Mock environment variables
process.env.POSTGRES_USER = "testuser";
process.env.POSTGRES_HOST = "localhost";
process.env.POSTGRES_DB = "testdb";
process.env.POSTGRES_PASSWORD = "testpass";
process.env.POSTGRES_PORT = "5432";

describe("Database Operations", () => {
  let pool: Pool & { query: jest.Mock<Promise<QueryResult<Record<string, unknown>>>, unknown[]> };

  beforeEach(() => {
    jest.clearAllMocks();
    pool = new Pool() as Pool & { query: jest.Mock };
  });

  describe("saveProcessedRaceLinks", () => {
    it("saves processed race links successfully", async () => {
      const mockLinks: ProcessedRaceLink[] = [
        { href: "/race/123", text: "Race 1", timestamp: "2025-06-13T10:00:00Z" },
        { href: "/race/456", text: "Race 2", timestamp: "2025-06-13T11:00:00Z" },
      ];

      pool.query.mockResolvedValue(createMockQueryResult([{ race_id: 1 }]));

      await saveProcessedRaceLinks(mockLinks);

      expect(pool.query).toHaveBeenCalledTimes(mockLinks.length);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO races"),
        expect.arrayContaining(["betfair"]),
      );
    });

    it("handles errors when saving race links", async () => {
      const mockLinks: ProcessedRaceLink[] = [
        { href: "/race/123", text: "Race 1", timestamp: "2025-06-13T10:00:00Z" },
      ];

      const error = new Error("Database error");
      pool.query.mockRejectedValue(error);

      await expect(saveProcessedRaceLinks(mockLinks)).rejects.toThrow("Database error");
    });
  });

  describe("insertRace", () => {
    it("inserts a race successfully", async () => {
      const mockRace = {
        venue: "betfair",
        race_date: new Date("2025-06-13T10:00:00Z"),
        race_time: "10:00:00",
        race_day: "2025-06-13",
        race_name: "Test Race",
        race_type: "greyhound",
      };

      pool.query.mockResolvedValue(createMockQueryResult([{ race_id: 1 }]));

      const result = await insertRace(mockRace);

      expect(result).toBe(1);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO races"),
        expect.arrayContaining([mockRace.venue]),
      );
    });

    it("handles duplicate race entries", async () => {
      const mockRace = {
        venue: "betfair",
        race_date: new Date("2025-06-13T10:00:00Z"),
        race_time: "10:00:00",
        race_day: "2025-06-13",
        race_name: "Test Race",
        race_type: "greyhound",
      };

      pool.query.mockResolvedValue(createMockQueryResult([{ race_id: 1 }]));

      const result = await insertRace(mockRace);

      expect(result).toBe(1);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("ON CONFLICT"),
        expect.any(Array),
      );
    });
  });

  describe("insertRaceData", () => {
    it("inserts race data successfully", async () => {
      const mockRaceData = {
        race_id: 1,
        raw_data: "<html>test data</html>",
      };

      pool.query.mockResolvedValue(createMockQueryResult([{ data_id: 1 }]));

      const result = await insertRaceData(mockRaceData);

      expect(result).toBe(1);
      expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO race_data"), [
        mockRaceData.race_id,
        mockRaceData.raw_data,
      ]);
    });
  });

  describe("findRace", () => {
    it("finds an existing race", async () => {
      pool.query.mockResolvedValue(createMockQueryResult([{ race_id: 1 }]));

      const result = await findRace("betfair", "10:00:00", "2025-06-13");

      expect(result).toBe(1);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("SELECT race_id FROM races"),
        ["betfair", "10:00:00", "2025-06-13"],
      );
    });

    it("returns null for non-existent race", async () => {
      pool.query.mockResolvedValue(createMockQueryResult([]));

      const result = await findRace("betfair", "10:00:00", "2025-06-13");

      expect(result).toBeNull();
    });
  });

  describe("getRaceData", () => {
    it("retrieves race data successfully", async () => {
      const mockData = {
        html: "<html>test data</html>",
        timestamp: new Date(),
      };

      pool.query.mockResolvedValue(createMockQueryResult([mockData]));

      const result = await getRaceData(1);

      expect(result).toEqual(mockData);
      expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("SELECT raw_data as html"), [
        1,
      ]);
    });

    it("returns null for non-existent race data", async () => {
      pool.query.mockResolvedValue(createMockQueryResult([]));

      const result = await getRaceData(1);

      expect(result).toBeNull();
    });
  });

  describe("getRaceDataByRaceId", () => {
    it("retrieves all race data for a race", async () => {
      const mockData = [
        { data_id: 1, timestamp: new Date(), race_id: 1 },
        { data_id: 2, timestamp: new Date(), race_id: 1 },
      ];

      pool.query.mockResolvedValue(createMockQueryResult(mockData));

      const result = await getRaceDataByRaceId(1);

      expect(result).toEqual(mockData);
      expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("SELECT data_id"), [1]);
    });
  });

  describe("getRacesByDay", () => {
    it("retrieves races for a specific day", async () => {
      const mockRaces = [
        {
          venue: "betfair",
          race_date: new Date(),
          race_day: "2025-06-13",
          race_time: "10:00:00",
          race_name: "Race 1",
          race_type: "greyhound",
          race_id: 1,
        },
      ];

      pool.query.mockResolvedValue(createMockQueryResult(mockRaces));

      const result = await getRacesByDay("2025-06-13");

      expect(result).toEqual(mockRaces);
      expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("SELECT venue"), [
        "2025-06-13",
      ]);
    });
  });

  describe("Pool cleanup", () => {
    it("ends pool on SIGTERM", () => {
      process.emit("SIGTERM");
      expect(pool.end).toHaveBeenCalled();
    });

    it("ends pool on SIGINT", () => {
      process.emit("SIGINT");
      expect(pool.end).toHaveBeenCalled();
    });
  });
});
