import express, { type Express } from "express";
import { existsSync } from "node:fs";
import path from "node:path";

export function mountWebApp(app: Express, directory: string): void {
  const root = path.resolve(directory);
  const index = path.join(root, "index.html");
  if (!existsSync(index)) {
    throw new Error("Web build missing at " + index + ". Run pnpm run build:public first.");
  }

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "API route not found." });
  });
  app.use(express.static(root));
  app.use((request, response, next) => {
    if (request.method !== "GET" || path.extname(request.path) || !request.accepts("html")) {
      next();
      return;
    }
    response.sendFile(index);
  });
}
