import test from 'node:test';
import assert from 'node:assert/strict';
import { EmbedNovaSimulator } from '../simulator.js';
import { createServer } from '../server.js';
import { REAL_SMS_CONFIRMATION, SmsService } from '../sms.js';

function makeSimulator(overrides = {}) {
  return new EmbedNovaSimulator({
    tickMs: 100,
    thresholds: { debounceSamples: 2 },
    ...overrides
  });
}

test('normal operation reports compatible feeder and voltage fields', async () => {
  const sim = makeSimulator();
  sim.start();
  await sim.step();
  const status = sim.status();
  assert.equal(status.feeder1.current, 0.2);
  assert.equal(status.feeder1.status, 'NORMAL');
  assert.equal(status.feeder1.relay, 'ON');
  assert.equal(status.feeder1.sensor_valid, true);
  assert.equal(status.feeder1.calibration_state, 'SIMULATED');
  assert.equal(status.feeder2.relay, 'ON');
  assert.equal(status.main_bus_voltage, 12);
  assert.equal(status.five_volt_supply_voltage, 5);
});

for (const [scenario, expected] of [
  ['overcurrent', 'OVERCURRENT'],
  ['undervoltage', 'UNDERVOLTAGE'],
  ['overvoltage', 'OVERVOLTAGE']
]) {
  test(`${scenario} protection trips and latches`, async () => {
    const sim = makeSimulator();
    sim.applyScenario(scenario);
    sim.start();
    await sim.step();
    assert.equal(sim.status().fault, false, 'first sample is debounced');
    await sim.step();
    assert.equal(sim.status().fault, true);
    assert.equal(sim.status().feeder1.status, expected);
    assert.equal(sim.status().feeder1.relay, 'OFF');
  });
}

test('overcurrent trips only its feeder; other feeder remains energized', async () => {
  const sim = makeSimulator();
  sim.applyScenario('overcurrent');
  sim.start();
  await sim.step();
  await sim.step();
  assert.equal(sim.status().feeder1.fault, 'OVERCURRENT');
  assert.equal(sim.status().feeder1.relay, 'OFF');
  assert.equal(sim.status().feeder1.current, 0);
  assert.equal(sim.status().feeder2.relay, 'ON');
  assert.equal(sim.status().feeder2.current, 0.25);
});

test('undervoltage and overvoltage have independent debounce counters', async () => {
  const sim = makeSimulator();
  sim.applyScenario('undervoltage');
  sim.start();
  await sim.step();
  sim.setInputs({ mainBusVoltage: 15 });
  await sim.step();
  assert.equal(sim.status().fault, false);
  await sim.step();
  assert.equal(sim.status().feeder1.fault, 'OVERVOLTAGE');
});

test('sensor-invalid debounce does not inherit an overcurrent sample', async () => {
  const sim = makeSimulator();
  sim.applyScenario('overcurrent');
  sim.start();
  await sim.step();
  sim.setInputs({ sensorValid: [false, true] });
  await sim.step();
  assert.equal(sim.status().feeder1.fault_latched, false);
  await sim.step();
  assert.equal(sim.status().feeder1.fault, 'SENSOR_ERROR');
});

test('fault stays latched after recovery and reset leaves relays off', async () => {
  const sim = makeSimulator();
  sim.applyScenario('overcurrent');
  sim.start();
  await sim.step();
  await sim.step();
  sim.applyScenario('normal');
  await sim.step();
  assert.equal(sim.status().feeder1.fault_latched, true);
  sim.resetProtection();
  assert.equal(sim.status().fault, false);
  assert.equal(sim.status().armed, false);
  sim.start();
  assert.equal(sim.status().feeder1.relay, 'ON');
});

test('invalid sensor is flagged, trips its feeder, and prevents reset', async () => {
  const sim = makeSimulator();
  sim.applyScenario('invalid-sensor');
  sim.start();
  await sim.step();
  await sim.step();
  assert.equal(sim.status().feeder1.sensor_valid, false);
  assert.equal(sim.status().feeder1.current, null);
  assert.equal(sim.status().feeder1.fault, 'SENSOR_ERROR');
  assert.throws(() => sim.resetProtection(), /inputs must be valid/);
});

test('scenario overrides thresholds and rejects invalid settings', () => {
  const sim = makeSimulator();
  sim.applyScenario('normal', {
    currents: [0.7, 0.3],
    thresholds: { feeder1OvercurrentA: 0.8 }
  });
  sim.start();
  assert.equal(sim.status().feeder1.current, 0.7);
  assert.equal(sim.status().thresholds.feeder1OvercurrentA, 0.8);
  assert.throws(() => sim.applyScenario('not-a-scenario'), /Unknown scenario/);
  assert.throws(() => sim.setThresholds({ undervoltageMinV: 14 }), /must be below/);
  assert.equal(sim.status().thresholds.undervoltageMinV, 11);
});

test('start, pause and resume control relay state', () => {
  const sim = makeSimulator();
  sim.start();
  sim.pause();
  assert.equal(sim.status().simulation.paused, true);
  assert.equal(sim.status().armed, false);
  sim.resume();
  assert.equal(sim.status().simulation.running, true);
  assert.equal(sim.status().armed, true);
});

test('SMS history is generated without sending when provider is disabled', async () => {
  let calls = 0;
  const sms = new SmsService({
    env: {},
    fetchImpl: async () => { calls += 1; }
  });
  const record = await sms.notify('simulated alert', {
    realSMS: true,
    confirmation: REAL_SMS_CONFIRMATION,
    timestampMs: 42
  });
  assert.equal(record.status, 'simulated');
  assert.equal(record.timestamp_ms, 42);
  assert.equal(sms.history.length, 1);
  assert.equal(calls, 0);
  assert.equal(sms.status().enabled, false);
});

test('protection trips generate local SMS alerts', async () => {
  const sms = new SmsService({ env: {} });
  const sim = makeSimulator({ smsService: sms });
  sim.applyScenario('overcurrent');
  sim.start();
  await sim.step();
  await sim.step();
  assert.equal(sms.history.length, 1);
  assert.match(sms.history[0].message, /Feeder 1 OVERCURRENT/);
  assert.equal(sms.history[0].status, 'simulated');
});

test('provider failures are recorded; real sends require explicit confirmation', async () => {
  const sms = new SmsService({
    env: {
      SMS_ENABLED: 'true',
      TWILIO_ACCOUNT_SID: 'ACtest',
      TWILIO_AUTH_TOKEN: 'token',
      TWILIO_PHONE_NUMBER: '+15550000001',
      SMS_TO_NUMBER: '+15550000002'
    },
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  const unconfirmed = await sms.notify('alert', { realSMS: true, confirmation: 'wrong' });
  assert.equal(unconfirmed.status, 'simulated');
  const failed = await sms.notify('alert', {
    realSMS: true,
    confirmation: REAL_SMS_CONFIRMATION
  });
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /HTTP 503/);
  assert.equal(sms.status().provider_status, 'failed');
});

test('HTTP API exposes status, SMS, CORS, scenario, and reset endpoints', async (context) => {
  const simulator = makeSimulator();
  const sms = new SmsService({ env: {} });
  const server = createServer({ simulator, smsService: sms, tickMs: 100000 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), '*');
  assert.equal((await health.json()).healthy, true);
  assert.equal((await fetch(`${baseUrl}/api/status`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/readings`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/events`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/sms/history`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/sms/status`)).status, 200);

  const scenario = await fetch(`${baseUrl}/api/sim/scenario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario: 'overcurrent' })
  });
  assert.equal(scenario.status, 200);
  const started = await fetch(`${baseUrl}/api/sim/control`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'start' })
  });
  assert.equal((await started.json()).simulation.running, true);
  const reset = await fetch(`${baseUrl}/api/sim/reset`, { method: 'POST' });
  assert.equal((await reset.json()).simulation.running, false);
});
