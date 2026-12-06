
import { EventEmitter } from "node:events";

/**
 * Event names used by the telemetry broker.
 */
export const TELEMETRY_EVENTS = {
  NORMAL: "telemetry:normal",
  CRITICAL: "telemetry:critical"
};

/**
 * Receives, validates, and distributes sensor readings.
 */
export class TelemetryBroker extends EventEmitter {
  /**
   * @param {number} criticalThreshold - Reading at or above this value is critical.
   */
  constructor(criticalThreshold = 80) {
    super();

    this.criticalThreshold = criticalThreshold;
    this.isShutdown = false;
  }

  /**
   * Processes a sensor reading and emits the appropriate event.
   * @param {{sensorId: string, reading: number, unit: string}} data
   */
  publish(data) {
    if (this.isShutdown) {
      throw new Error("TelemetryBroker has been shut down.");
    }

    try {
      if (
        !data ||
        typeof data.sensorId !== "string" ||
        data.sensorId.trim() === "" ||
        typeof data.reading !== "number" ||
        !Number.isFinite(data.reading) ||
        typeof data.unit !== "string" ||
        data.unit.trim() === ""
      ) {
        throw new TypeError("Invalid sensor telemetry data.");
      }

      const telemetry = {
        sensorId: data.sensorId,
        reading: data.reading,
        unit: data.unit,
        timestamp: new Date().toISOString()
      };

      if (telemetry.reading >= this.criticalThreshold) {
        this.emit(TELEMETRY_EVENTS.CRITICAL, telemetry);
      } else {
        this.emit(TELEMETRY_EVENTS.NORMAL, telemetry);
      }
    } catch (error) {
      this.emit("error", error);
    }
  }


  /**
   * Forwards telemetry data to an HTTP endpoint.
   * @param {object} data - Telemetry payload.
   * @param {string} endpoint - Destination URL.
   * @returns {Promise<object>} Server response payload.
   */
  async forwardTelemetry(data, endpoint) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    return await response.json();
  }


  /**
   * Removes listeners and shuts down the broker.
   */
  shutdown() {
    this.isShutdown = true;
    this.removeAllListeners();
  }
}
