
import { ALERT_EVENTS } from "./AlertStateModel.js";

/**
 * Displays incident alerts and resolved notices.
 */
export class IncidentWidget {
  /**
   * @param {HTMLElement} container - Element where alerts will appear.
   * @param {EventTarget} model - Alert state model.
   */
  constructor(container, model) {
    this.container = container;
    this.model = model;

    // Keep references to handlers so they can be removed later.
    this.handleTriggered = this.handleTriggered.bind(this);
    this.handleResolved = this.handleResolved.bind(this);

    this.model.addEventListener(
      ALERT_EVENTS.ALERT_TRIGGERED,
      this.handleTriggered
    );

    this.model.addEventListener(
      ALERT_EVENTS.ALERT_RESOLVED,
      this.handleResolved
    );
  }

  /**
   * Displays a new alert.
   * @param {CustomEvent} event - Alert event.
   */
  handleTriggered(event) {
    const { incidentId, severity, message } = event.detail;

    const alertElement = document.createElement("div");
    alertElement.className = "incident-alert";
    alertElement.dataset.incidentId = incidentId;
    alertElement.setAttribute("role", "alert");

    const messageElement = document.createElement("p");
    messageElement.textContent = `${severity}: ${message}`;

    const dismissButton = document.createElement("button");
    dismissButton.type = "button";
    dismissButton.textContent = "Dismiss";
    dismissButton.setAttribute(
      "aria-label",
      `Dismiss incident ${incidentId}`
    );

    // The dismiss listener runs only once.
    dismissButton.addEventListener(
      "click",
      () => alertElement.remove(),
      { once: true }
    );

    alertElement.append(messageElement, dismissButton);
    this.container.appendChild(alertElement);
  }

  /**
   * Removes a resolved incident from the display.
   * @param {CustomEvent} event - Resolved event.
   */
  handleResolved(event) {
    const { incidentId } = event.detail;

    const alertElement = Array.from(
      this.container.children
    ).find(
      (element) => element.dataset.incidentId === incidentId
    );

    if (alertElement) {
      alertElement.remove();
    }

    const notice = document.createElement("p");
    notice.textContent = `Incident ${incidentId} has been resolved.`;
    notice.setAttribute("role", "status");

    this.container.appendChild(notice);
  }

  /**
   * Removes event listeners and clears the widget.
   */
  destroy() {
    this.model.removeEventListener(
      ALERT_EVENTS.ALERT_TRIGGERED,
      this.handleTriggered
    );

    this.model.removeEventListener(
      ALERT_EVENTS.ALERT_RESOLVED,
      this.handleResolved
    );

    this.container.replaceChildren();

    this.model = null;
    this.container = null;
  }
}
