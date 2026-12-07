/** Shared client topics. Import these wherever alerts are produced or consumed. */
export const ALERT_EVENTS = Object.freeze({
  ALERT_TRIGGERED: "alert:triggered",
  ALERT_RESOLVED: "alert:resolved"
});

/** Holds active incidents and publishes their state transitions synchronously. */
export class AlertStateModel extends EventTarget {
  /** Start with an empty incident register. */
  constructor() {
    super();
    this.alerts = new Map();
  }

  /**
   * Store the latest incident before notifying observers.
   * @param {string} incidentId Stable identifier for this incident.
   * @param {string} severity Human-readable classification.
   * @param {string} message Description supplied by the caller.
   */
  triggerAlert(incidentId, severity, message) {
    const alert = Object.freeze({
      incidentId, severity, message, timestamp: new Date().toISOString()
    });
    this.alerts.set(incidentId, alert);
    this.dispatchEvent(new CustomEvent(ALERT_EVENTS.ALERT_TRIGGERED, {
      detail: alert, bubbles: true
    }));
  }

  /** Remove an active incident and publish its ID. Repeated resolution is harmless.
   * @param {string} incidentId Identifier previously passed to triggerAlert.
   */
  resolveAlert(incidentId) {
    if (!this.alerts.delete(incidentId)) return;
    this.dispatchEvent(new CustomEvent(ALERT_EVENTS.ALERT_RESOLVED, {
      detail: { incidentId, timestamp: new Date().toISOString() }, bubbles: true
    }));
  }
}
