
test("HTTP 200 successfully forwards telemetry payload", async (t) => {
  const broker = new TelemetryBroker();
  const originalFetch = globalThis.fetch;

  t.after(() => {
    globalThis.fetch = originalFetch;
    broker.shutdown();
  });

  let sentRequest = null;

  globalThis.fetch = async (url, options) => {
    sentRequest = {
      url,
      options
    };

    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        message: "Telemetry received"
      })
    };
  };

  const payload = {
    sensorId: "SENSOR-005",
    reading: 45,
    unit: "°C"
  };

  const result = await broker.forwardTelemetry(
    payload,
    "https://example.com/telemetry"
  );

  assert.equal(result.success, true);
  assert.equal(result.message, "Telemetry received");
  assert.equal(sentRequest.url, "https://example.com/telemetry");
  assert.equal(sentRequest.options.method, "POST");
  assert.deepEqual(
    JSON.parse(sentRequest.options.body),
    payload
  );
});

test("HTTP 500 produces an asynchronous error", async (t) => {
  const broker = new TelemetryBroker();
  const originalFetch = globalThis.fetch;

  t.after(() => {
    globalThis.fetch = originalFetch;
    broker.shutdown();
  });

  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    json: async () => ({
      message: "Server error"
    })
  });

  await assert.rejects(
    broker.forwardTelemetry(
      {
        sensorId: "SENSOR-006",
        reading: 90,
        unit: "°C"
      },
      "https://example.com/telemetry"
    ),
    /HTTP error: 500/
  );
});
