import { EventEmitter } from "node:events";

/** Both the HTTP adapter and the CLI consume these broker topics. */
export const TELEMETRY_EVENTS = Object.freeze({
  NORMAL: "telemetry:normal",
  CRITICAL: "telemetry:critical"
});
export const CRITICAL_THRESHOLD = 80;

/** Return a field-specific explanation, or an empty string for an accepted packet. */
function validationMessage(packet) {
  if (!packet || typeof packet !== "object" || Array.isArray(packet)) {
    return "Send a telemetry packet as a JSON object.";
  }
  if (typeof packet.sensorId !== "string" || !packet.sensorId.trim() || packet.sensorId.trim().length > 80) {
    return "Sensor ID must contain 1 to 80 characters after trimming.";
  }
  if (!Number.isFinite(packet.reading)) return "Reading must be a finite number.";
  if (typeof packet.unit !== "string" || !packet.unit.trim() || packet.unit.trim().length > 16) {
    return "Unit must contain 1 to 16 characters after trimming.";
  }
  return "";
}

/** Validates simulated readings and publishes classified packets synchronously. */
export class TelemetryBroker extends EventEmitter {
  /** @param {number} criticalThreshold Inclusive upper alarm boundary. */
  constructor(criticalThreshold = CRITICAL_THRESHOLD) {
    super();
    if (!Number.isFinite(criticalThreshold)) throw new TypeError("Threshold must be finite.");
    this.criticalThreshold = criticalThreshold;
    this.isShutdown = false;
  }

  /** @param {{sensorId: string, reading: number, unit: string}} packet Raw sensor sample.
   * @returns {{topic: string, telemetry: object}|{error: TypeError}} Result for request-scoped consumers.
   */
  ingestPacket(packet) {
    if (this.isShutdown) throw new Error("TelemetryBroker has been shut down.");
    const reason = validationMessage(packet);
    if (reason) {
      const error = new TypeError(reason);
      this.emit("error", error);
      return { error };
    }
    const telemetry = Object.freeze({
      sensorId: packet.sensorId.trim(), reading: packet.reading,
      unit: packet.unit.trim(), timestamp: new Date().toISOString()
    });
    const topic = telemetry.reading >= this.criticalThreshold
      ? TELEMETRY_EVENTS.CRITICAL : TELEMETRY_EVENTS.NORMAL;
    this.emit(topic, telemetry);
    return { topic, telemetry };
  }

  /** Accept calls from the original lab runner using its publish method. */
  publish(packet) {
    return this.ingestPacket(packet);
  }

  /** POST JSON to a caller-selected receiver. Reject on transport, HTTP or JSON errors.
   * @param {object} data Payload for the receiver.
   * @param {string} endpoint Receiver URL from the calling application.
   * @returns {Promise<unknown>} Parsed JSON or null for an empty success.
   */
  async forwardTelemetry(data, endpoint) {
    if (this.isShutdown) throw new Error("TelemetryBroker has been shut down.");
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
    } catch (cause) {
      throw new Error("Telemetry forwarding request failed.", { cause });
    }
    if (!response.ok) throw new Error(`HTTP error: ${response.status}`);
    if (response.status === 204) return null;
    return response.json();
  }

  /** Release subscriber references and close this broker to new work. */
  shutdown() {
    this.isShutdown = true;
    this.removeAllListeners();
  }
}
