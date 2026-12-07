import test from "node:test";
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { AlertStateModel, ALERT_EVENTS } from "../src/client/AlertStateModel.js";
import { IncidentWidget } from "../src/client/IncidentWidget.js";
import { mountDashboard } from "../src/client/dashboard.js";
import { createDocument } from "./dom-fixture.js";

const { ALERT_TRIGGERED, ALERT_RESOLVED } = ALERT_EVENTS;

/** Install a small test document and restore the original global after the test. */
function installDocument(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  const doc = createDocument();
  globalThis.document = doc;
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else delete globalThis.document;
  });
  return doc;
}

/** Create a widget with a sibling node to check that teardown stays within its host. */
function createWidget(t) {
  const doc = installDocument(t);
  const host = doc.createElement("section");
  const sibling = doc.createElement("p");
  host.append(sibling);
  const model = new AlertStateModel();
  const widget = new IncidentWidget(host, model);
  t.after(() => widget.destroy());
  return { doc, host, sibling, model, widget };
}

test("the model is a native EventTarget with standardized immutable topics", () => {
  assert.ok(new AlertStateModel() instanceof EventTarget);
  assert.deepEqual(ALERT_EVENTS, { ALERT_TRIGGERED: "alert:triggered", ALERT_RESOLVED: "alert:resolved" });
  assert.ok(Object.isFrozen(ALERT_EVENTS));
});

test("trigger stores state and synchronously dispatches a bubbling structured CustomEvent", t => {
  const model = new AlertStateModel();
  const spy = t.mock.fn(event => assert.equal(model.alerts.get("INC-1"), event.detail));
  model.addEventListener(ALERT_TRIGGERED, spy);
  model.triggerAlert("INC-1", "Critical", "High reading");
  assert.equal(spy.mock.callCount(), 1);
  const [event] = spy.mock.calls[0].arguments;
  assert.ok(event instanceof CustomEvent);
  assert.equal(event.bubbles, true);
  const timestamp = event.detail.timestamp;
  assert.equal(new Date(timestamp).toISOString(), timestamp);
  assert.deepEqual(event.detail, { incidentId: "INC-1", severity: "Critical", message: "High reading", timestamp });
});

test("resolution removes state before notifying and skips unknown or already-resolved IDs", t => {
  const model = new AlertStateModel();
  const spy = t.mock.fn(event => {
    assert.equal(model.alerts.has(event.detail.incidentId), false);
    assert.equal(event.type, ALERT_RESOLVED);
    assert.equal(event.detail.incidentId, "INC-2");
  });
  model.addEventListener(ALERT_RESOLVED, spy);
  model.resolveAlert("unknown");
  model.triggerAlert("INC-2", "Critical", "Sensor warning");
  model.resolveAlert("INC-2");
  model.resolveAlert("INC-2");
  assert.equal(spy.mock.callCount(), 1);
});

test("synthetic incident event renders IDs and HTML-looking messages as plain text", t => {
  const { model, widget } = createWidget(t);
  const detail = { incidentId: "<b>station</b>", severity: "Critical", message: "<em>Read literally</em>" };
  model.dispatchEvent(new CustomEvent(ALERT_TRIGGERED, { detail }));
  const { card } = widget.cards.get(detail.incidentId);
  assert.equal(card.children[1].textContent, detail.incidentId);
  assert.equal(card.children[2].textContent, detail.message);
  assert.equal(card.children[2].children.length, 0);
  assert.equal(widget.critical.attributes.get("role"), "alert");
  assert.ok(widget.critical.textContent.includes(detail.message));
});

test("acknowledge and dismiss are one-shot controls with different domain effects", t => {
  const ackSpy = t.mock.method(IncidentWidget.prototype, "handleAcknowledge");
  const dismissSpy = t.mock.method(IncidentWidget.prototype, "handleDismiss");
  const { model, widget, doc } = createWidget(t);
  model.triggerAlert("INC-7", "Critical", "High reading");
  const { acknowledge, dismiss } = widget.cards.get("INC-7");
  acknowledge.dispatchEvent(new Event("click"));
  acknowledge.dispatchEvent(new Event("click"));
  assert.equal(ackSpy.mock.callCount(), 1);
  assert.ok(acknowledge.disabled);
  assert.equal(model.alerts.size, 1);
  assert.equal(doc.activeElement, dismiss);
  dismiss.dispatchEvent(new Event("click"));
  dismiss.dispatchEvent(new Event("click"));
  assert.equal(dismissSpy.mock.callCount(), 1);
  assert.equal(model.alerts.size, 0);
  assert.equal(widget.status.attributes.get("role"), "status");
  assert.match(widget.status.textContent, /INC-7 resolved/);
  assert.equal(doc.activeElement, widget.root);
});

test("updating an active ID replaces its card and detaches the old controls", t => {
  const { model, widget } = createWidget(t);
  model.triggerAlert("INC-1", "Critical", "First message");
  const old = widget.cards.get("INC-1");
  model.triggerAlert("INC-1", "Critical", "Second message");
  old.dismiss.dispatchEvent(new Event("click"));
  assert.equal(widget.list.children.length, 1);
  assert.equal(model.alerts.get("INC-1").message, "Second message");
});

test("destroy removes listeners by identity, preserves siblings and prevents later execution", t => {
  const triggerSpy = t.mock.method(IncidentWidget.prototype, "handleTriggered");
  const resolveSpy = t.mock.method(IncidentWidget.prototype, "handleResolved");
  const { host, sibling, model, widget } = createWidget(t);
  model.triggerAlert("INC-1", "Critical", "Watch");
  const { acknowledge, dismiss } = widget.cards.get("INC-1");
  assert.deepEqual(getEventListeners(model, ALERT_TRIGGERED), [widget.handleTriggered]);
  assert.deepEqual(getEventListeners(model, ALERT_RESOLVED), [widget.handleResolved]);
  widget.destroy();
  widget.destroy();
  assert.deepEqual(host.children, [sibling]);
  assert.ok(Object.values(widget).every(value => value === null));
  assert.deepEqual(getEventListeners(model, ALERT_TRIGGERED), []);
  assert.deepEqual(getEventListeners(model, ALERT_RESOLVED), []);
  for (const button of [acknowledge, dismiss]) {
    assert.deepEqual(getEventListeners(button, "click"), []);
    button.dispatchEvent(new Event("click"));
  }
  assert.ok(model.alerts.has("INC-1"));
  model.triggerAlert("INC-2", "Critical", "After teardown");
  model.resolveAlert("INC-2");
  assert.equal(triggerSpy.mock.callCount(), 1);
  assert.equal(resolveSpy.mock.callCount(), 0);
});

test("synthetic form submission calls preventDefault, focuses invalid input and skips fetch", t => {
  const doc = installDocument(t);
  const nodes = new Map();
  doc.getElementById = id => {
    if (!nodes.has(id)) nodes.set(id, doc.createElement("div"));
    return nodes.get(id);
  };
  doc.defaultView = new EventTarget();
  const destroy = mountDashboard(doc);
  t.after(destroy);
  const field = doc.getElementById("sensor");
  field.value = " ";
  doc.getElementById("unit").value = "°C";
  const network = t.mock.method(globalThis, "fetch", async () => { throw Error("Unexpected request"); });
  const submit = new Event("submit", { cancelable: true });
  const cancel = t.mock.method(submit, "preventDefault");
  assert.equal(doc.getElementById("packet-form").dispatchEvent(submit), false);
  assert.equal(cancel.mock.callCount(), 1);
  assert.equal(submit.defaultPrevented, true);
  assert.equal(field.attributes.get("aria-invalid"), "true");
  assert.equal(doc.activeElement, field);
  assert.equal(network.mock.callCount(), 0);
});
