
import test from "node:test";
import assert from "node:assert/strict";

import {
  AlertStateModel,
  ALERT_EVENTS
} from "../src/client/AlertStateModel.js";

import { createDocument } from './dom-fixture.js';
import { IncidentWidget } from "../src/client/IncidentWidget.js";

test("triggerAlert dispatches an event with incident details", () => {
  const model = new AlertStateModel();
  let received = null;

  model.addEventListener(ALERT_EVENTS.ALERT_TRIGGERED, (event) => {
    received = event;
  });

  model.triggerAlert(
    "INC-001",
    "CRITICAL",
    "Temperature is too high."
  );

  assert.ok(received instanceof Event);
  assert.equal(received.detail.incidentId, "INC-001");
  assert.equal(received.detail.severity, "CRITICAL");
  assert.equal(
    received.detail.message,
    "Temperature is too high."
  );
  assert.ok(received.detail.timestamp);

  model.alerts.clear();
});

test("resolveAlert dispatches a resolved event", () => {
  const model = new AlertStateModel();
  let received = null;

  model.addEventListener(ALERT_EVENTS.ALERT_RESOLVED, (event) => {
    received = event;
  });

  model.triggerAlert("INC-002", "HIGH", "Sensor warning.");
  model.resolveAlert("INC-002");

  assert.ok(received instanceof Event);
  assert.equal(received.detail.incidentId, "INC-002");
  assert.equal(model.alerts.has("INC-002"), false);
});

test("resolving an unknown incident does not dispatch an event", () => {
  const model = new AlertStateModel();
  let eventCount = 0;

  model.addEventListener(ALERT_EVENTS.ALERT_RESOLVED, () => {
    eventCount++;
  });

  model.resolveAlert("UNKNOWN");

  assert.equal(eventCount, 0);
});

test("destroy removes widget listeners and prevents later handling", (t) => {
  const model = new AlertStateModel();
  const doc = createDocument();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = doc;
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  });
  const container = doc.createElement('div');

  const widget = new IncidentWidget(container, model);

  widget.destroy();

  model.triggerAlert(
    "INC-003",
    "CRITICAL",
    "Test alert."
  );

  assert.equal(container.children.length, 0);
  assert.equal(widget.model, null);
  assert.equal(widget.container, null);

  model.alerts.clear();
});

test("alert model can receive synthetic events", () => {
  const model = new AlertStateModel();
  let eventReceived = false;

  model.addEventListener("test-event", () => {
    eventReceived = true;
  });

  model.dispatchEvent(new Event("test-event"));

  assert.equal(eventReceived, true);
});
