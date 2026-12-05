import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { initDatabase, resetTestStore } from "../src/db/store.js";

const app = createApp();

describe("SpendWise API Integration", () => {
  let token = "";

  beforeEach(async () => {
    await initDatabase();
    await resetTestStore();
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "demo@spendwise.app", password: "Demo@1234" });
    token = res.body.token;
  });

  it("returns health check status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("registers a new user and protects private endpoints", async () => {
    const unauth = await request(app).get("/transactions");
    expect(unauth.status).toBe(401);

    const reg = await request(app)
      .post("/auth/register")
      .send({ email: "newstudent@iit.ac.in", password: "Password123", name: "Riya", currency: "INR" });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user.email).toBe("newstudent@iit.ac.in");
  });

  it("creates transaction with multi-currency FX conversion and auto-categorization", async () => {
    const res = await request(app)
      .post("/transactions")
      .set("Authorization", `Bearer ${token}`)
      .send({
        amount: 10,
        currency: "USD",
        type: "EXPENSE",
        description: "Uber Airport Ride",
        date: new Date().toISOString(),
      });

    expect(res.status).toBe(201);
    expect(res.body.amountBase).toBeGreaterThan(800);
    expect(res.body.category?.name).toBe("Transport");
  });

  it("imports CSV with duplicate protection and parses receipt OCR", async () => {
    const csvText = `date,description,amount,currency,type\n2026-12-03,Zomato Lunch Bowl,-350,INR,EXPENSE`;
    const first = await request(app)
      .post("/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .send({ csvText });
    expect(first.status).toBe(200);
    expect(first.body.imported).toBe(1);

    const second = await request(app)
      .post("/import/csv")
      .set("Authorization", `Bearer ${token}`)
      .send({ csvText });
    expect(second.body.imported).toBe(0);
    expect(second.body.skippedDuplicates).toBe(1);

    const ocr = await request(app)
      .post("/import/ocr")
      .set("Authorization", `Bearer ${token}`)
      .field("preset", "cafe");
    expect(ocr.status).toBe(200);
    expect(ocr.body.total).toBe(472.5);
    expect(ocr.body.suggestedCategory.categoryName).toBe("Food & Dining");
  });

  it("computes budgets, reports summary, and runs due recurring rules", async () => {
    const summary = await request(app)
      .get("/reports/summary")
      .set("Authorization", `Bearer ${token}`);
    expect(summary.status).toBe(200);
    expect(summary.body.monthIncome).toBeGreaterThan(0);

    const budgets = await request(app)
      .get("/budgets")
      .set("Authorization", `Bearer ${token}`);
    expect(budgets.status).toBe(200);
    expect(budgets.body.length).toBeGreaterThan(0);

    const due = await request(app)
      .post("/recurring/run-due")
      .set("Authorization", `Bearer ${token}`);
    expect(due.status).toBe(200);
    expect(due.body.processed).toBeGreaterThanOrEqual(1);
  });
});
