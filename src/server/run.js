import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { TelemetryBroker, TELEMETRY_EVENTS } from "./TelemetryBroker.js";

const broker = new TelemetryBroker();
// An EventEmitter needs an error subscriber before its first invalid packet.
broker.on("error", error => console.error("Telemetry error:", error.message));

if (process.argv.includes("--demo")) {
  for (const topic of Object.values(TELEMETRY_EVENTS)) {
    broker.on(topic, sample => console.log(topic, sample));
  }
  broker.ingestPacket({ sensorId: "TH-01", reading: 42, unit: "°C" });
  broker.ingestPacket({ sensorId: "TH-01", reading: 80, unit: "°C" });
  broker.ingestPacket({ sensorId: "", reading: 42, unit: "°C" });
  broker.shutdown();
} else {
  const server = createServer(serve);
  server.on("close", () => broker.shutdown());
  process.once("SIGINT", () => server.close());
  process.once("SIGTERM", () => server.close());
  server.listen(Number(process.env.PORT ?? 3070), "127.0.0.1", () => {
    console.log(`AegisGrid dashboard: http://127.0.0.1:${server.address().port}`);
  });
}

/** Only these public assets may be read from disk. */
const assets = new Map([
  ["/", ["index.html", "text/html"]], ["/index.html", ["index.html", "text/html"]],
  ["/dashboard.css", ["dashboard.css", "text/css"]],
  ...["dashboard", "AlertStateModel", "IncidentWidget"].map(name =>
    [`/${name}.js`, [`${name}.js`, "text/javascript"]])
]);

/** Send a JSON response with the selected HTTP status. */
function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

/** Read one bounded JSON request and return the broker's classification to its sender. */
async function ingest(request, response) {
  if (request.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    return json(response, 415, { error: "Use application/json for telemetry." });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) return json(response, 413, { error: "Packet exceeds 4096 bytes." });
    chunks.push(chunk);
  }
  let packet;
  try {
    packet = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json(response, 400, { error: "Packet must contain valid JSON." });
  }
  const result = broker.ingestPacket(packet);
  if (result.error) return json(response, 422, { error: result.error.message });
  return json(response, 200, result);
}

/** Serve the dashboard and dispatch telemetry requests without retaining per-request listeners. */
async function serve(request, response) {
  try {
    const path = request.url.split("?")[0];
    if (path === "/api/telemetry" && request.method === "POST") return await ingest(request, response);
    const asset = assets.get(path);
    if (!asset || request.method !== "GET") return json(response, 404, { error: "Route not found." });
    const [name, type] = asset;
    const content = await readFile(new URL(`../client/${name}`, import.meta.url));
    response.writeHead(200, { "Content-Type": type + "; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    response.end(content);
  } catch (error) {
    console.error("Dashboard request failed:", error.message);
    if (!response.destroyed) json(response, 500, { error: "Dashboard request failed." });
  }
}
