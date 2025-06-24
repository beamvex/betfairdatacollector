import request from "supertest";
import express from "express";
import * as api from "./apiServer";
import { RunContext } from "./interfaces";
import { create } from "express-handlebars";

jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("./db/database", () => ({
  getRaceData: jest.fn(async (id) => (id === 1 ? { id: 1, html: "<div>Race 1</div>" } : null)),
  getRacesByDay: jest.fn(async (date) =>
    date === "2025-06-09"
      ? [
          {
            race_id: 1,
            race_time: "12:00",
            venue: "Venue",
            race_name: "RaceName",
            race_type: "Type",
          },
        ]
      : [],
  ),
  getRaceDataByRaceId: jest.fn(async (raceId) =>
    raceId === 1 ? [{ data_id: 101, timestamp: Date.now() }] : [],
  ),
}));

const app = express();

const hbs = create({ extname: ".handlebars" });
app.engine("handlebars", hbs.engine);
app.set("view engine", "handlebars");
app.set("views", "./views");
app.use(express.json());
app.get("/state", (req, res, next) => api.getState(req, res, next));
app.get("/race-data/:id", (req, res, next) => api.getRaceDataHandler(req, res, next));
app.get("/races/:date", (req, res, next) => api.getRacesByDayHandler(req, res, next));
app.get("/race/:raceId/data", (req, res, next) => api.getRaceDataListHandler(req, res, next));

describe("apiServer", () => {
  beforeEach(() => {
    api.updateApiState({
      browser: { isConnected: () => true },
      context: {},
      mainPage: { isClosed: () => false },
      openPages: {
        race1: {
          page: { isClosed: () => false },
          raceTime: new Date(),
          lastSaveTime: 123,
        },
      },
      upcomingRaces: [
        {
          text: "16:34 Romford",
          href: "/race1",
          timestamp: new Date().toISOString(),
        },
      ],
    } as unknown as RunContext);
  });

  it("GET /state returns sanitized state", async () => {
    const res = await request(app).get("/state");
    expect(res.status).toBe(200);
    expect(res.body.browserConnected).toBe(true);
    expect(Array.isArray(res.body.openPages)).toBe(true);
    expect(Array.isArray(res.body.upcomingRaces)).toBe(true);
  });

  it("GET /race-data/:id returns race data", async () => {
    const res = await request(app).get("/race-data/1").set("Accept", "application/json");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 1, html: "<div>Race 1</div>" });
  });

  it("GET /race-data/:id returns 404 for missing", async () => {
    const res = await request(app).get("/race-data/999");
    expect(res.status).toBe(404);
  });

  it("GET /races/:date returns races", async () => {
    const res = await request(app).get("/races/2025-06-09").set("Accept", "application/json");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.races)).toBe(true);
  });

  it("GET /race/:raceId/data returns HTML by default", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2025-06-11T20:39:40"));
    const res = await request(app).get("/race/1/data");
    expect(res.status).toBe(200);
    expect(res.text).toMatchSnapshot();
  });

  it("GET /race/:raceId/data returns JSON when requested", async () => {
    const res = await request(app).get("/race/1/data").set("Accept", "application/json");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      race_id: 1,
      entries: [{ data_id: 101, timestamp: expect.any(Number) }],
    });
  });

  it("GET /race/:raceId/data returns 400 for invalid id", async () => {
    const res = await request(app).get("/race/abc/data");
    expect(res.status).toBe(400);
  });
});
