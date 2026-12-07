# AegisGrid — Decoupled Incident Telemetry & Alert System

[![AegisGrid CI on main](https://github.com/theo100622/aegisgrid-edp-lab/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/theo100622/aegisgrid-edp-lab/actions/workflows/ci.yml)

**IT 307 / 307L · Module IV Capstone Laboratory · Lessons 19–23**

Send simulated readings to a local Node.js broker, inspect its classifications, and acknowledge or dismiss incidents in the browser. Run `npm start` for the dashboard or `npm run demo` for a terminal demonstration.

## Engineering problem and solution

When a sensor callback owns validation, classification, rendering and button listeners, changing one alarm rule can break the view. Reopening the view can also leave old handlers active. AegisGrid gives the classification rule to a broker, active incident state to a browser model, and rendering and teardown to a widget. One HTTP request connects an operator's submitted reading to its result. Subscribers inside each process can react independently.

## Features and learning objectives

| Lesson | What to demonstrate |
| --- | --- |
| 19 · Client events | Trigger and resolve incidents. Show how listeners observe the updated state during synchronous dispatch. |
| 20 · Server events | Trace a reading through validation and classification. Follow a rejected packet to the runner's error subscriber. |
| 21 · Listener lifecycle | Acknowledge once, dismiss, then inspect a test that keeps references to detached buttons. |
| 22 · Automated testing | Use synthetic events, spies, isolated fetch stubs and awaited promise assertions. Exercise the real HTTP service on an ephemeral port. |
| 23 · Accessible delivery | Operate the dashboard by keyboard and inspect the CI check required to merge a PR. |

The dashboard has manual and preset inputs, four session counters, active incident cards, resolved notices, input validation and a 20-packet feed. Its stack is ES modules, semantic HTML, CSS, native DOM events, Node.js HTTP, EventEmitter and fetch. The test suite uses `node:test` and `node:assert/strict`. Git and GitHub Actions record the delivery history.

## Installation and terminal commands

Install Git and Node.js **22.12.0 or later** with npm. The project has zero package dependencies. Use the existing checkout or clone the public repository. Run package commands in the directory containing `package.json`.

| Command | Purpose |
| --- | --- |
| `git clone https://github.com/theo100622/aegisgrid-edp-lab.git` | Download the project and history into a new folder. Skip this when using the supplied workspace. |
| `cd aegisgrid-edp-lab` | Enter the project from its parent directory. |
| `node --version` and `npm --version` | Check the runtime and package runner. |
| `npm start` | Start the loopback server. Open **http://127.0.0.1:3070**. Press Ctrl+C in the terminal to stop it. |
| `npm run demo` | Print normal and critical events and a handled validation error, then shut down the broker. |
| `npm test` | Execute the package test script. |
| `node --test` | Run the same native test suite directly. |
| `node --check src/server/TelemetryBroker.js` | Parse an individual module for syntax errors. CI checks every tracked JavaScript file. |

In Windows PowerShell, `npm.cmd` works for each npm command. On the supplied Laragon workstation, run `$env:Path = 'C:\laragon\bin\nodejs\node-v22;' + $env:Path` if Node is unavailable in your shell. This selects the bundled Node installation for that terminal. To choose a different server port, set `$env:PORT='3071'` before starting the application.

## Instructor demonstration

1. Start the dashboard. Choose **Normal · 42**. One accepted packet appears in the feed and the queue stays empty.
2. Type **80** in Reading and choose **Send packet**. The boundary value creates **INC-001** with a Critical label. Choose **Critical · 92** to create a second incident.
3. Tab to **Acknowledge INC-001** and press Enter. The button becomes disabled, the incident stays active, and focus moves to Dismiss. Press Space. The card disappears, the resolved count increases, and the status region names the incident.
4. Submit spaces for Sensor ID. Focus returns to that field with a correction message. The packet count stays the same.
5. Set Sensor ID to `<b>TH-01</b>` and send a critical packet. Both the feed and the incident message display the literal brackets.
6. Narrow the browser window. The simulator and queue stack vertically. Tab through the skip link, form and controls. Refresh to start a new session.

## Project structure and file purposes

```text
aegisgrid-edp-lab/
|-- .github/workflows/ci.yml       # Ubuntu syntax and test job
|-- .gitignore                     # Excludes dependencies, coverage, logs and environment files
|-- src/
|   |-- client/
|   |   |-- AlertStateModel.js     # Active incident state and event contract
|   |   |-- IncidentWidget.js      # Incident cards, announcements, buttons and cleanup
|   |   |-- index.html             # Dashboard landmarks, form, metrics and table
|   |   |-- dashboard.css          # Responsive layout, visual hierarchy and focus styles
|   |   +-- dashboard.js           # Form-to-HTTP adapter and session counters
|   +-- server/
|       |-- TelemetryBroker.js     # Validation, classification and optional forwarding
|       +-- run.js                # Loopback HTTP server and CLI demonstration
|-- tests/
|   |-- client-events.test.js      # Client events, synthetic submit and widget lifecycle
|   |-- telemetry.test.js          # Broker, runner, forwarding and HTTP integration
|   +-- dom-fixture.js             # Small test document built on native EventTarget
|-- README.md                      # Architecture, setup and evaluation guide
+-- package.json                   # Project identity, runtime version and commands
```

## Architecture

```text
Browser                              Node.js on loopback
[Form / preset] -- POST JSON ------> [run.js HTTP adapter]
                                           |
                                     ingestPacket(packet)
                                           v
                                     [TelemetryBroker] --> in-process listeners
                                           |               normal / critical / error
[dashboard.js] <-- JSON result ------ [request-specific result]
     | accepted packet --> feed
     | critical packet --> triggerAlert()
     v
[AlertStateModel] -- alert:triggered --> [IncidentWidget]
      ^                                      | acknowledge --> mark reviewed
      +--------------- resolveAlert(id) <----+ dismiss
      +--------------- alert:resolved -------> widget and counters

Optional: forwardTelemetry(data, endpoint) -- JSON POST --> HTTP receiver
```

**Client.** `mountDashboard(document)` cancels form navigation, validates the values and awaits the local broker. Only accepted responses update counters and the feed. `AlertStateModel.triggerAlert()` stores an immutable incident record before synchronously dispatching a bubbling CustomEvent. `resolveAlert()` deletes a known ID first and emits once. The model has zero DOM references. A standalone EventTarget has no DOM parent, so consumers subscribe directly. `IncidentWidget` owns the DOM subtree for active cards. Acknowledgement records review in the view. Dismissal asks the model to resolve the incident.

**Server.** `TelemetryBroker.ingestPacket()` validates a packet, timestamps it, emits one classification and returns the same classified result to the HTTP adapter. This keeps concurrent requests independent without adding listeners per request. The original `publish()` entry point delegates to ingestion. The runner registers an error logger before handling any packets. Other applications embedding the broker must also install an error subscriber. `forwardTelemetry()` sends JSON to a caller-supplied receiver, returns the receiver's JSON or null for HTTP 204, rejects unsuccessful HTTP responses, and preserves a network failure as the rejection's cause.

### Event topic contracts

Timestamps are UTC ISO 8601 strings. Feed times are displayed in the browser's local time. Browser listeners read `event.detail`. Node listeners receive their payload directly.

| Event | Producer | Consumer | Payload | Purpose |
| --- | --- | --- | --- | --- |
| `alert:triggered` | AlertStateModel.triggerAlert | IncidentWidget | `{ incidentId, severity, message, timestamp }` | Render or update a card and announce the incident. |
| `alert:resolved` | AlertStateModel.resolveAlert | IncidentWidget, dashboard counters | `{ incidentId, timestamp }` | Remove the card, announce resolution and update totals. |
| `telemetry:critical` | TelemetryBroker.ingestPacket | CLI critical listener or another broker subscriber | `{ sensorId, reading, unit, timestamp }` | Report a reading at or above the threshold. |
| `telemetry:normal` | TelemetryBroker.ingestPacket | CLI normal listener or another broker subscriber | Same telemetry fields | Report a reading below the threshold. |
| `error` | TelemetryBroker.ingestPacket | Runner logger or test spy | Descriptive `TypeError` | Identify an invalid field and stop classification for that packet. |

The HTTP adapter returns `{ topic, telemetry }` for each accepted request. Client and server events stay within their respective processes. The browser translates a critical response into a client incident.

### Validation and transmission

| Input | Rule |
| --- | --- |
| Packet | JSON object with sensorId, reading and unit. The HTTP endpoint accepts up to 4096 bytes with media type `application/json`. |
| Sensor ID | String of 1–80 UTF-16 code units after trimming. Markup characters are allowed as literal text. |
| Reading | Finite JavaScript number. Negative numbers and decimals are valid. Numeric strings and missing readings are rejected. |
| Unit | String of 1–16 UTF-16 code units after trimming. Default simulator unit is °C. |
| Threshold | Values below 80 are normal. Values of 80 or more are critical. An embedded broker can take another finite threshold in its constructor. |

`POST /api/telemetry` returns 200 on acceptance, 400 for malformed JSON, 413 for oversized bodies, 415 for an unsupported media type and 422 for invalid field values. With the server running, this PowerShell command sends a boundary-value packet and prints its classification.

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3070/api/telemetry -ContentType application/json -Body '{"sensorId":"TH-01","reading":80,"unit":"C"}'
```

## Listener lifecycle

The widget binds both model handlers and both button handlers in its constructor. It uses the same function references during removal. Each button uses `{ once: true }`. Replacing or resolving a card also detaches unused controls. `destroy()` detaches model listeners, clears remaining cards, removes the widget root and nulls stored object references. It is safe to call twice.

The dashboard aborts its form subscriptions and pending requests on teardown. A page retained in the back/forward cache keeps its session. Broker `shutdown()` releases every subscriber and rejects subsequent ingestion and forwarding. The CLI closes the broker after its demonstration. The web runner closes it when its HTTP server closes.

## WCAG 2.2 accessibility and XSS prevention

Landmarks, labels, a captioned table, column headers and a skip link support navigation. Native buttons respond to Enter and Space. Focus rings remain visible, validation identifies the affected field, and focus transfers when a focused button becomes disabled or disappears. Severity has a written label alongside color. The page reflows to a single column on narrow screens.

Critical updates enter an existing `role="alert"` region. Normal confirmations, acknowledgements and resolved notices use `role="status"`. Operators can navigate the telemetry table independently. Dynamic values enter the DOM through `document.createElement()` and `textContent`. CSS selectors and HTML templates never interpolate sensor data. The server independently validates direct API requests.

## Testing and evaluation

Run both test commands in the setup table. The native suite covers model state and dispatch order, synthetic events, spies on `preventDefault()`, one-shot buttons, plain-text rendering, teardown and retained nodes. Broker tests include threshold boundaries, field-specific errors, safe runner output, HTTP 200/204/500, network rejection, 25 lifecycle cycles, concurrent requests and real loopback HTTP responses. Test-context mocks restore automatically. Teardown restores the test document and closes spawned processes.

The DOM fixture implements only the operations used in the tests. Browser verification covered the actual dashboard at 1440, 390 and 320 pixels wide, Tab navigation, Enter/Space activation, focus restoration, live-region roles and literal markup display. Spoken output with individual screen readers and a full WCAG audit remain separate evaluations.

## GitHub setup, branching and pull requests

The public submission repository preserves both starting commits. Each implementation branch records focused changes. GitHub merge commits retain the PR history. [Repository](https://github.com/theo100622/aegisgrid-edp-lab) · [Merged pull requests](https://github.com/theo100622/aegisgrid-edp-lab/pulls?q=is%3Apr+is%3Amerged).

For the next feature, follow these steps in order. The example branch and commit message illustrate a future change.

| Command or GitHub action | Purpose |
| --- | --- |
| `git switch main` | Select the local submission branch. |
| `git pull --ff-only origin main` | Update the starting point without creating a local merge. |
| `git switch -c feat/feed-filter` | Create a short-lived feature branch. |
| `git status --short` and `git diff` | Inspect changed files and their contents. |
| `git add src/client/dashboard.js` | Stage the intended change after editing it. Stage other relevant files by name. |
| `git diff --cached` | Inspect the staged patch. |
| `git commit -m "feat: filter the telemetry feed"` | Record one logical change with a descriptive message. |
| `npm test` | Run the suite locally. |
| `git push -u origin feat/feed-filter` | Publish the branch and set its upstream. |
| Pull requests → New pull request | Choose base `main` and the feature branch as compare. Describe the work and verification. |
| Merge pull request | Merge after the required **Run Node.js Tests** check passes on the up-to-date branch. |
| `git log --oneline --graph --decorate --all` | Inspect feature commits and merged history after fetching. |

To reproduce the setup in another account, create an empty public GitHub repository named `aegisgrid-edp-lab`. Clone the submission and run `git remote set-url origin https://github.com/OWNER/aegisgrid-edp-lab.git` with your owner name to select the new remote. Run `git push -u origin main` to seed it. In **Settings → Branches**, add a protection rule for `main`. Require a PR and the up-to-date **Run Node.js Tests** status check, include administrators in enforcement, and leave force pushes and branch deletion disabled. The solo lab uses zero required approving reviews. Hosted PR conversations and CI runs belong to the original repository.

## Continuous integration and submission evidence

Pushes to `main` and pull requests targeting it trigger a read-only Ubuntu job. Actions checks out the revision, selects Node 22.x, parses all tracked JavaScript and runs `npm test`. A failing command fails the job and blocks a protected merge. The badge tracks the main branch. [AegisGrid CI](https://github.com/theo100622/aegisgrid-edp-lab/actions/workflows/ci.yml).

For an evidence screenshot, select the successful **push** run for the submitted main commit, open **Run Node.js Tests**, and expand **Run native tests**. Capture the pass count and include the run URL and commit hash with the screenshot. Use the merged-PR list for branching evidence.

## Implementation assumptions and limitations

The sensor values are simulated. The browser-to-server HTTP request and broker classification are real. The uniform threshold across units is a teaching rule with no physical safety meaning. Each critical packet creates one incident in the submitting tab. Sessions are held in memory, refresh resets the dashboard, and direct API clients do not broadcast into other tabs. The feed retains the latest twenty packets while totals cover the whole session. Optional outbound forwarding uses a caller-supplied receiver and is tested with fetch stubs. The dashboard sends no external telemetry. The loopback server is intended for a single-user demonstration.
