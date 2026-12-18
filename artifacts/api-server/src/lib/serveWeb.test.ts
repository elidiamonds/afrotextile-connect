import express from "express";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mountWebApp } from "./serveWeb";

let directory: string;
let server: Server;
let origin: string;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "afrotextile-web-test-"));
  await writeFile(path.join(directory, "index.html"), '<div id="root"></div>');
  await writeFile(path.join(directory, "app.js"), "console.log('app')");
  const app = express();
  app.get("/api/healthz", (_request, response) => { response.json({ status: "ok" }); });
  mountWebApp(app, directory);
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", (error?: Error) => {
      if (error) reject(error);
      else resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No listening address");
  origin = "http://127.0.0.1:" + address.port;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe("public web hosting", () => {
  it("serves client-side routes", async () => {
    const response = await fetch(origin + "/trends", { headers: { Accept: "text/html" } });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('id="root"');
  });

  it("serves built assets and API routes", async () => {
    expect((await fetch(origin + "/app.js")).status).toBe(200);
    expect(await (await fetch(origin + "/api/healthz")).json()).toEqual({ status: "ok" });
  });

  it("keeps missing API routes and assets as 404s", async () => {
    expect((await fetch(origin + "/api/missing")).status).toBe(404);
    expect((await fetch(origin + "/missing.js")).status).toBe(404);
  });
});
