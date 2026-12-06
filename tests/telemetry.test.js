
import test from "node:test";
import assert from "node:assert/strict";

import {
  TelemetryBroker,
  TELEMETRY_EVENTS
} from "../src/server/TelemetryBroker.js";

test("valid normal reading emits a normal event", () => {
  const broker = new TelemetryBroker(80);
  let received = null;

  broker.on(TELEMETRY_EVENTS.NORMAL, (data) => {
    received = data;
  });

  broker.publish({
    sensorId: "SENSOR-001",
    reading: 45,
    unit: "°C"
  });

  assert.equal(received.sensorId, "SENSOR-001");
  assert.equal(received.reading, 45);
  assert.equal(received.unit, "°C");
  assert.ok(received.timestamp);

  broker.shutdown();
});

test("critical reading emits a critical event", () => {
  const broker = new TelemetryBroker(80);
  let received = null;

  broker.on(TELEMETRY_EVENTS.CRITICAL, (data) => {
    received = data;
  });

  broker.publish({
    sensorId: "SENSOR-002",
    reading: 95,
    unit: "°C"
  });

  assert.equal(received.reading, 95);

  broker.shutdown();
});

test("reading at the threshold is critical", () => {
  const broker = new TelemetryBroker(80);
  let received = false;

  broker.on(TELEMETRY_EVENTS.CRITICAL, () => {
    received = true;
  });

  broker.publish({
    sensorId: "SENSOR-003",
    reading: 80,
    unit: "°C"
  });

  assert.equal(received, true);

  broker.shutdown();
});

test("invalid data emits a TypeError", () => {
  const broker = new TelemetryBroker();
  let receivedError = null;

  broker.on("error", (error) => {
    receivedError = error;
  });

  broker.publish({
    sensorId: "",
    reading: 50,
    unit: "°C"
  });

  assert.ok(receivedError instanceof TypeError);

  broker.shutdown();
});

test("shutdown removes listeners and prevents publishing", () => {
  const broker = new TelemetryBroker();
  broker.on("error", () => {});

  broker.shutdown();

  assert.equal(broker.listenerCount("error"), 0);
  assert.throws(
    () => broker.publish({
      sensorId: "SENSOR-004",
      reading: 50,
      unit: "°C"
    }),
    /shut down/
  );
});
