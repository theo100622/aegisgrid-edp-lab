import { ALERT_EVENTS } from "./AlertStateModel.js";

/** Create a DOM element and insert any supplied content as plain text. */
function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Render active incidents and release every subscription when the view is removed. */
export class IncidentWidget {
  /** @param {HTMLElement} container Host for this widget's owned subtree.
   * @param {import("./AlertStateModel.js").AlertStateModel} model Incident publisher.
   */
  constructor(container, model) {
    this.container = container;
    this.model = model;
    this.cards = new Map();
    this.root = element("div", "incident-widget");
    this.root.tabIndex = -1;
    this.root.setAttribute("role", "group");
    this.root.setAttribute("aria-label", "Incident queue");
    this.empty = element("div", "empty");
    this.empty.append(element("strong", "", "No active incidents"),
      element("p", "", "Critical packets appear here for review."));
    this.list = element("div", "cards");
    this.critical = element("div", "sr-only");
    this.critical.setAttribute("role", "alert");
    this.status = element("p", "notice");
    this.status.setAttribute("role", "status");
    this.root.append(this.critical, this.empty, this.list, this.status);
    container.append(this.root);

    this.handleTriggered = this.handleTriggered.bind(this);
    this.handleResolved = this.handleResolved.bind(this);
    this.handleAcknowledge = this.handleAcknowledge.bind(this);
    this.handleDismiss = this.handleDismiss.bind(this);
    model.addEventListener(ALERT_EVENTS.ALERT_TRIGGERED, this.handleTriggered);
    model.addEventListener(ALERT_EVENTS.ALERT_RESOLVED, this.handleResolved);
    for (const alert of model.alerts.values()) this.render(alert);
  }

  /** Display a new or updated incident, then announce its severity and message. */
  handleTriggered(event) {
    const { severity, incidentId, message } = event.detail;
    this.render(event.detail);
    this.critical.textContent = `${severity} incident ${incidentId}. ${message}`;
  }

  /** Render one card and register two independently removable one-shot controls. */
  render({ incidentId, severity, message }) {
    this.removeCard(incidentId);
    const card = element("article", "incident");
    const heading = element("h3", "incident-heading", incidentId);
    const label = element("span", "tag critical", severity);
    const actions = element("div", "actions");
    const acknowledge = element("button", "secondary", "Acknowledge");
    const dismiss = element("button", "secondary", "Dismiss");
    for (const button of [acknowledge, dismiss]) {
      button.type = "button";
      button.dataset.incidentId = incidentId;
      button.setAttribute("aria-label", `${button.textContent} ${incidentId}`);
    }
    acknowledge.addEventListener("click", this.handleAcknowledge, { once: true });
    dismiss.addEventListener("click", this.handleDismiss, { once: true });
    actions.append(acknowledge, dismiss);
    card.append(label, heading, element("p", "", message), actions);
    this.cards.set(incidentId, { card, acknowledge, dismiss });
    this.list.prepend(card);
    this.empty.hidden = true;
  }

  /** Mark review in this view while keeping the incident active. */
  handleAcknowledge(event) {
    const button = event.currentTarget;
    const id = button.dataset.incidentId;
    button.textContent = "Acknowledged";
    button.setAttribute("aria-label", `Acknowledged ${id}`);
    button.disabled = true;
    this.status.textContent = `Incident ${id} acknowledged. It remains active.`;
    this.cards.get(id).dismiss.focus();
  }

  /** Ask the domain model to resolve the selected incident. */
  handleDismiss(event) {
    this.model.resolveAlert(event.currentTarget.dataset.incidentId);
  }

  /** Release a card's controls even when the operator never clicked either button. */
  removeCard(id) {
    const entry = this.cards.get(id);
    if (!entry) return;
    entry.acknowledge.removeEventListener("click", this.handleAcknowledge);
    entry.dismiss.removeEventListener("click", this.handleDismiss);
    entry.card.remove();
    this.cards.delete(id);
  }

  /** Announce resolution and preserve keyboard focus when the focused card disappears. */
  handleResolved(event) {
    const { incidentId } = event.detail;
    const hadFocus = this.cards.get(incidentId)?.card.contains(document.activeElement);
    this.removeCard(incidentId);
    this.empty.hidden = this.cards.size > 0;
    this.status.textContent = `Incident ${incidentId} resolved.`;
    if (hadFocus) this.root.focus();
  }

  /** Detach all subscribers, remove the owned subtree and release stored references. */
  destroy() {
    if (!this.model) return;
    this.model.removeEventListener(ALERT_EVENTS.ALERT_TRIGGERED, this.handleTriggered);
    this.model.removeEventListener(ALERT_EVENTS.ALERT_RESOLVED, this.handleResolved);
    for (const id of this.cards.keys()) this.removeCard(id);
    this.root.remove();
    this.container = this.model = this.cards = this.root = null;
    this.empty = this.list = this.critical = this.status = null;
    this.handleTriggered = this.handleResolved = this.handleAcknowledge = this.handleDismiss = null;
  }
}
