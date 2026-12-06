
/**
 * Event names for incident alerts.
 */
export const ALERT_EVENTS = {
  TRIGGERED: "alert-triggered",
  RESOLVED: "alert-resolved"
};

/**
 * Manages incident alerts and dispatches events.
 */
export class AlertStateModel extends EventTarget {
  constructor() {
    super();
    this.alerts = new Map();
  }

  /**
   * Creates and dispatches an incident alert.
   * @param {string} incidentId
   * @param {string} severity
   * @param {string} message
   */
  triggerAlert(incidentId, severity, message) {
    const alert = {
      incidentId,
      severity,
      message,
      timestamp: new Date().toISOString()
    };

    this.alerts.set(incidentId, alert);

    this.dispatchEvent(
      new CustomEvent(ALERT_EVENTS.TRIGGERED, {
        detail: alert,
        bubbles: true
      })
    );
  }

  /**
   * Resolves an existing incident.
   * @param {string} incidentId
   */
  resolveAlert(incidentId) {
    if (!this.alerts.has(incidentId)) {
      return;
    }

    this.alerts.delete(incidentId);

    this.dispatchEvent(
      new CustomEvent(ALERT_EVENTS.RESOLVED, {
        detail: {
          incidentId,
          timestamp: new Date().toISOString()
        },
        bubbles: true
      })
    );
  }
}
