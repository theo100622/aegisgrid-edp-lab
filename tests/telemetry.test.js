import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { TelemetryBroker, TELEMETRY_EVENTS } from "../src/server/TelemetryBroker.js";

const packet = { sensorId: "TH-01", reading: 42, unit: "°C" };
const endpoint = "https://receiver.invalid/telemetry";
const runner = fileURLToPath(new URL("../src/server/run.js", import.meta.url));

/** Release the broker after every test, including failure paths. */
function freshBroker(t) {
  const broker = new TelemetryBroker();
  t.after(() => broker.shutdown());
  return broker;
}

test("broker extends native EventEmitter and rejects non-finite thresholds", t => {
  assert.ok(freshBroker(t) instanceof EventEmitter);
  assert.throws(() => new TelemetryBroker(NaN), TypeError);
});

for (const [reading, expected] of [[-1, "normal"], [79.99, "normal"], [80, "critical"], [92, "critical"]]) {
  test(`reading ${reading} emits only telemetry:${expected}`, t => {
    const broker = freshBroker(t);
    const normal = t.mock.fn();
    const critical = t.mock.fn();
    broker.on(TELEMETRY_EVENTS.NORMAL, normal);
    broker.on(TELEMETRY_EVENTS.CRITICAL, critical);
    const result = broker.ingestPacket({ sensorId: " TH-01 ", reading, unit: " °C " });
    assert.equal(normal.mock.callCount(), Number(expected === "normal"));
    assert.equal(critical.mock.callCount(), Number(expected === "critical"));
    assert.equal(result.topic, "telemetry:" + expected);
    const spy = expected === "normal" ? normal : critical;
    const [telemetry] = spy.mock.calls[0].arguments;
    assert.equal(result.telemetry, telemetry);
    assert.deepEqual(telemetry, { ...packet, reading, timestamp: new Date(telemetry.timestamp).toISOString() });
  });
}

test("invalid packets emit descriptive TypeErrors and never reach telemetry consumers", t => {
  const broker = freshBroker(t);
  const errors = t.mock.fn();
  const classified = t.mock.fn();
  broker.on("error", errors);
  broker.on(TELEMETRY_EVENTS.NORMAL, classified);
  broker.on(TELEMETRY_EVENTS.CRITICAL, classified);
  const cases = [[null, /object/], [[], /object/], [{}, /sensor ID/i]];
  for (const sensorId of ["   ", 4, "x".repeat(81)]) cases.push([{ ...packet, sensorId }, /sensor ID/i]);
  for (const reading of [undefined, null, "42", NaN, Infinity, -Infinity]) cases.push([{ ...packet, reading }, /reading/i]);
  for (const unit of [" ", null, "x".repeat(17)]) cases.push([{ ...packet, unit }, /unit/i]);
  for (const [input, message] of cases) {
    const { error } = broker.ingestPacket(input);
    assert.ok(error instanceof TypeError);
    assert.match(error.message, message);
    assert.equal(errors.mock.calls.at(-1).arguments[0], error);
  }
  assert.equal(errors.mock.callCount(), cases.length);
  assert.equal(classified.mock.callCount(), 0);
  assert.equal(broker.publish(packet).topic, TELEMETRY_EVENTS.NORMAL);
});

test("runner logs an invalid packet safely and exits successfully", async () => {
  const { stdout, stderr } = await promisify(execFile)(process.execPath, [runner, "--demo"]);
  assert.match(stdout, /telemetry:normal/);
  assert.match(stdout, /telemetry:critical/);
  assert.match(stderr, /Telemetry error: Sensor ID/);
});

test("HTTP 200 forwards JSON and returns the receiver response", async t => {
  const broker = freshBroker(t);
  const stub = t.mock.method(globalThis, "fetch", async () => Response.json({ accepted: true }));
  assert.deepEqual(await broker.forwardTelemetry(packet, endpoint), { accepted: true });
  assert.equal(stub.mock.callCount(), 1);
  const [url, options] = stub.mock.calls[0].arguments;
  assert.equal(url, endpoint);
  assert.equal(options.method, "POST");
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(options.body), packet);
});

test("HTTP 500 rejects with status information", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 500 }));
  await assert.rejects(freshBroker(t).forwardTelemetry(packet, endpoint), /HTTP error: 500/);
});

test("rejected fetch retains the original network failure as its cause", async t => {
  const cause = new TypeError("Receiver offline");
  t.mock.method(globalThis, "fetch", async () => { throw cause; });
  await assert.rejects(freshBroker(t).forwardTelemetry(packet, endpoint), error =>
    error.cause === cause && /forwarding request failed/i.test(error.message));
});

test("HTTP 204 accepts an empty success response", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(await freshBroker(t).forwardTelemetry(packet, endpoint), null);
});

test("repeated processing and shutdown leave no accumulated listeners", async t => {
  for (let cycle = 0; cycle < 25; cycle++) {
    const broker = new TelemetryBroker();
    const topics = ["error", ...Object.values(TELEMETRY_EVENTS)];
    for (const topic of topics) broker.on(topic, t.mock.fn());
    for (let index = 0; index < 25; index++) broker.ingestPacket(packet);
    for (const topic of topics) assert.equal(broker.listenerCount(topic), 1);
    broker.shutdown();
    broker.shutdown();
    assert.deepEqual(broker.eventNames(), []);
    assert.throws(() => broker.ingestPacket(packet), /shut down/);
    await assert.rejects(broker.forwardTelemetry(packet, endpoint), /shut down/);
  }
});

test("loopback HTTP service serves assets, isolates concurrent packets and survives invalid input", { timeout: 15000 }, async t => {
  const child = spawn(process.execPath, [runner], { env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "pipe"] });
  const exited = once(child, "exit");
  t.after(async () => { child.kill(); await exited; });
  const lines = createInterface({ input: child.stdout });
  t.after(() => lines.close());
  const [banner] = await Promise.race([once(lines, "line"), exited.then(() => { throw Error("Runner exited before listening"); })]);
  const base = banner.match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const post = (body, type = "application/json") => fetch(base + "/api/telemetry", {
    method: "POST", headers: { "Content-Type": type }, body
  });
  for (const asset of ["/", "/dashboard.css", "/dashboard.js", "/AlertStateModel.js", "/IncidentWidget.js"]) {
    assert.equal((await fetch(base + asset)).status, 200);
  }
  assert.equal((await fetch(base + "/README.md")).status, 404);
  assert.equal((await post("{}","text/plain")).status, 415);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("x".repeat(4097))).status, 413);
  const invalid = await post(JSON.stringify({ ...packet, unit: "" }));
  assert.equal(invalid.status, 422);
  assert.match((await invalid.json()).error, /unit/i);
  const results = await Promise.all([42, 80].map(async reading => {
    const reply = await post(JSON.stringify({ ...packet, reading }));
    assert.equal(reply.status, 200);
    return reply.json();
  }));
  assert.deepEqual(results.map(({ topic, telemetry }) => [topic, telemetry.reading]),
    [["telemetry:normal", 42], ["telemetry:critical", 80]]);
});
