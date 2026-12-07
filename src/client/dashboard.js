import { AlertStateModel, ALERT_EVENTS } from "./AlertStateModel.js";
import { IncidentWidget } from "./IncidentWidget.js";

/** Connect the form, broker HTTP endpoint and incident view for one browser session. */
export function mountDashboard(doc) {
  const byId = id => doc.getElementById(id);
  const model = new AlertStateModel();
  const widget = new IncidentWidget(byId("queue"), model);
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const form = byId("packet-form");
  const sensor = byId("sensor");
  const reading = byId("reading");
  const unit = byId("unit");
  const error = byId("form-error");
  const feedback = byId("feedback");
  const clock = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
  let total = 0;
  let critical = 0;
  let resolved = 0;
  let pending = false;

  /** Return focus to the field that needs correction and announce the reason. */
  function invalid(field, reason) {
    error.textContent = reason;
    field.setAttribute("aria-invalid", "true");
    field.setAttribute("aria-describedby", "form-error");
    field.focus();
  }

  /** Insert a text-only row and bound the visible history for long sessions. */
  function record(telemetry, isCritical) {
    const rows = byId("feed-rows");
    const row = doc.createElement("tr");
    const values = [clock.format(new Date(telemetry.timestamp)), telemetry.sensorId,
      `${telemetry.reading} ${telemetry.unit}`];
    for (const value of values) {
      const cell = doc.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    const cell = doc.createElement("td");
    const tag = doc.createElement("span");
    tag.className = isCritical ? "tag critical" : "tag normal";
    tag.textContent = isCritical ? "Critical" : "Normal";
    cell.append(tag);
    row.append(cell);
    rows.prepend(row);
    if (rows.children.length > 20) rows.lastElementChild.remove();
    byId("feed-empty").hidden = true;
    byId("packet-table").hidden = false;
  }

  /** Cancel browser navigation before awaiting the broker, then apply its classification. */
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    feedback.textContent = error.textContent = "";
    for (const field of [sensor, reading, unit]) {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
    const packet = { sensorId: sensor.value.trim(), reading: reading.valueAsNumber, unit: unit.value.trim() };
    if (!packet.sensorId || packet.sensorId.length > 80) return invalid(sensor, "Enter a sensor ID of 1 to 80 characters.");
    if (!Number.isFinite(packet.reading)) return invalid(reading, "Enter a finite numeric reading.");
    if (!packet.unit || packet.unit.length > 16) return invalid(unit, "Enter a unit of 1 to 16 characters.");

    pending = true;
    form.setAttribute("aria-busy", "true");
    try {
      const response = await fetch("/api/telemetry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(packet), signal: lifetime.signal
      });
      if (!response.ok) {
        const problem = await response.json();
        throw new Error(problem.error || `Broker returned HTTP ${response.status}.`);
      }
      const { topic, telemetry } = await response.json();
      if (lifetime.signal.aborted) return;
      const isCritical = topic === "telemetry:critical";
      record(telemetry, isCritical);
      byId("total").textContent = String(++total);
      if (isCritical) {
        byId("critical-count").textContent = String(++critical);
        const id = `INC-${String(critical).padStart(3, "0")}`;
        model.triggerAlert(id, "Critical", `${telemetry.sensorId} reported ${telemetry.reading} ${telemetry.unit}.`);
        byId("active-count").textContent = String(model.alerts.size);
      } else {
        feedback.textContent = `Packet ${total} accepted. ${telemetry.sensorId} reported a normal reading.`;
      }
    } catch (failure) {
      if (!lifetime.signal.aborted) error.textContent = `Packet failed. ${failure.message} Check the local broker and retry.`;
    } finally {
      pending = false;
      form.removeAttribute("aria-busy");
    }
  }

  /** Submit a sample using the same validation and HTTP path as a typed reading. */
  function sample(value) {
    if (pending) return;
    reading.value = value;
    form.requestSubmit();
  }

  /** Detach controls and cancel pending requests when leaving the dashboard. */
  function destroy() {
    lifetime.abort();
    widget.destroy();
    model.alerts.clear();
  }
  form.addEventListener("submit", submit, options);
  byId("normal").addEventListener("click", () => sample("42"), options);
  byId("critical").addEventListener("click", () => sample("92"), options);
  model.addEventListener(ALERT_EVENTS.ALERT_RESOLVED, () => {
    byId("active-count").textContent = String(model.alerts.size);
    byId("resolved-count").textContent = String(++resolved);
  }, options);
  doc.defaultView.addEventListener("pagehide", event => {
    if (!event.persisted) destroy();
  }, options);
  return destroy;
}
