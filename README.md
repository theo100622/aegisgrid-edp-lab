## Client Custom Events

The AlertStateModel uses EventTarget and CustomEvent to notify the dashboard when an incident is triggered or resolved.
# AegisGrid Incident Telemetry & Alert System

## Project Overview

AegisGrid is an incident telemetry and alert system developed for the IT 307 / 307L Event-Driven Programming laboratory activity.

It receives sensor readings, checks whether they are normal or critical, and displays incident alerts to users.

## Architecture Diagram

```text
          SENSOR DATA
               |
               v
       +----------------+
       | TelemetryBroker|
       |  EventEmitter  |
       +----------------+
               |
        Normal / Critical
               |
               v
       +----------------+
       | AlertStateModel|
       |   EventTarget  |
       +----------------+
               |
        Custom Events
               |
               v
       +----------------+
       | IncidentWidget |
       |  Web Dashboard |
       +----------------+
```

## Project Structure

```text
aegisgrid-edp-lab/
├── .github/
│   └── workflows/
│       └── ci.yml
├── src/
│   ├── client/
│   │   ├── AlertStateModel.js
│   │   ├── IncidentWidget.js
│   │   └── index.html
│   └── server/
│       ├── TelemetryBroker.js
│       └── run.js
├── tests/
│   ├── telemetry.test.js
│   └── client-events.test.js
├── README.md
└── package.json
```

## Event Topic Contract

| Event Topic | Description |
|---|---|
| alert-triggered | Notifies the dashboard that an incident alert was triggered. |
| alert-resolved | Notifies the dashboard that an incident was resolved. |
| telemetry:normal | Reports a normal sensor reading. |
| telemetry:critical | Reports a critical sensor reading. |
| error | Reports invalid telemetry data or processing errors. |

## Technologies Used

- JavaScript
- Node.js
- HTML
- CSS
- EventTarget
- CustomEvent
- EventEmitter
- Native node:test
- Git and GitHub

## Local Setup Instructions

1. Install Node.js and Git.
2. Clone or download this repository.
3. Open the project folder in Visual Studio Code.
4. Open the terminal in the project folder.
5. Run the tests:

```bash
npm test
```

6. Start the telemetry demonstration:

```bash
npm start
```

7. To view the dashboard, open `src/client/index.html` using a local development server.

## Testing

The project uses Node.js native testing tools:

- `node:test`
- `node:assert`

The tests cover telemetry events, critical readings, invalid data, alert events, listener cleanup, and asynchronous HTTP response simulations.

## Author

IT 307 / 307L - Event-Driven Programming
