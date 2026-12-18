const base = process.argv[2] || process.env.PUBLIC_URL || "http://localhost:3000";
const origin = new URL(base);
const failures = [];

for (const route of ["/", "/trends"]) {
  try {
    const response = await fetch(new URL(route, origin), { headers: { Accept: "text/html" } });
    const html = await response.text();
    if (!response.ok || !html.includes('id="root"')) {
      failures.push(route + " did not return the web app (" + response.status + ")");
    }
  } catch (error) {
    failures.push(route + ": " + String(error));
  }
}

try {
  const response = await fetch(new URL("/api/healthz", origin));
  const body = await response.json();
  if (!response.ok || body.status !== "ok") failures.push("API health check failed.");
} catch (error) {
  failures.push("API health check: " + String(error));
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Web routes and API health check passed.");
}
