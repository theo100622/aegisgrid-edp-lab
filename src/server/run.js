
import {
  TelemetryBroker,
  TELEMETRY_EVENTS
} from "./TelemetryBroker.js";

/**
 * Starts the telemetry broker demonstration.
 */
const broker = new TelemetryBroker(80);

// Always attach an error listener to safely handle invalid readings.
broker.on("error", (error) => {
  console.error("Telemetry error:", error.message);
});

broker.on(TELEMETRY_EVENTS.NORMAL, (data) => {
  console.log("NORMAL READING:", data);
});

broker.on(TELEMETRY_EVENTS.CRITICAL, (data) => {
  console.log("CRITICAL ALERT:", data);
});

console.log("AegisGrid Telemetry Broker is running.");

// Sample normal reading.
broker.publish({
  sensorId: "SENSOR-001",
  reading: 45,
  unit: "°C"
});

// Sample critical reading.
broker.publish({
  sensorId: "SENSOR-002",
  reading: 95,
  unit: "°C"
});

// Sample invalid reading to demonstrate error handling.
broker.publish({
  sensorId: "",
  reading: 100,
  unit: "°C"
});

// Shut down the broker after processing the examples.
broker.shutdown();
console.log("Telemetry Broker shut down.");
