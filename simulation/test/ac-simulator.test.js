import test from 'node:test';
import assert from 'node:assert/strict';
import { ACDistributionSimulator } from '../ac-simulator.js';
import { createServer } from '../server.js';
import { SmsService } from '../sms.js';

function makeSimulator(overrides = {}) {
  return new ACDistributionSimulator({
    tickMs: 100,
    thresholds: { persistenceMs: 200 },
    ...overrides,
  });
}

async function trip(simulator, count = 3) {
  for (let index = 0; index < count; index += 1) await simulator.step();
}

test('normal simulation reports physically consistent 230 V RMS resistive measurements', () => {
  const simulator = makeSimulator();
  simulator.start();
  const status = simulator.status();
  assert.equal(status.mode, 'SOFTWARE_AC_SIMULATION');
  assert.equal(status.mainVoltageRmsV, 230);
  assert.equal(status.frequencyHz, 50);
  assert.equal(status.feeder1.currentRmsA, 0.5);
  assert.equal(status.feeder2.currentRmsA, 0.6);
  assert.equal(status.feeder1.phaseAngleDeg, 0);
  assert.equal(status.feeder1.powerFactor, 1);
  assert.equal(status.feeder1.realPowerW, 115);
  assert.equal(status.feeder1.apparentPowerVA, 115);
  assert.equal(status.feeder1.reactivePowerVAr, 0);
  assert.equal(status.totalRealPowerW, 253);
  assert.equal(status.totalCurrentRmsA, 1.1);
});

test('waveform samples are instantaneous and distinct from RMS telemetry', () => {
  const simulator = makeSimulator();
  simulator.start();
  const status = simulator.status();
  assert.equal(status.waveform.length, 121);
  assert.ok(Math.abs(status.waveform[15].voltageV - 230 * Math.SQRT2) < 1e-10);
  assert.equal(status.feeder1.voltageRmsV, 230);
  assert.ok(Math.abs(status.instantaneous.mainVoltageV) < 1e-10);
  assert.ok(Math.abs(status.instantaneous.feeder1CurrentA) < 1e-10);
});

for (const [scenario, trippedIndex, healthyIndex] of [
  ['f1-overcurrent', 0, 1],
  ['f2-overcurrent', 1, 0],
]) {
  test(`${scenario} trips and latches only its own feeder`, async () => {
    const simulator = makeSimulator();
    simulator.applyScenario(scenario);
    simulator.start();
    await trip(simulator);
    const status = simulator.status();
    const tripped = [status.feeder1, status.feeder2][trippedIndex];
    const healthy = [status.feeder1, status.feeder2][healthyIndex];
    assert.equal(tripped.faultReason, 'OVERCURRENT');
    assert.equal(tripped.faultLatched, true);
    assert.equal(tripped.relay, 'OFF');
    assert.equal(healthy.status, 'NORMAL');
    assert.equal(healthy.relay, 'ON');
    assert.ok(simulator.events.at(-1).measurements.currentRmsA > 1.2);
  });
}

test('feeder voltage protection isolates independently', async () => {
  const simulator = makeSimulator();
  simulator.applyScenario('f1-undervoltage');
  simulator.start();
  await trip(simulator);
  assert.equal(simulator.status().feeder1.faultReason, 'UNDERVOLTAGE');
  assert.equal(simulator.status().feeder1.voltageRmsV, 180);
  assert.equal(simulator.status().feeder1.relay, 'OFF');
  assert.equal(simulator.status().feeder2.relay, 'ON');
});

test('overvoltage and simultaneous faults isolate only affected feeders', async () => {
  const overvoltage = makeSimulator();
  overvoltage.applyScenario('f2-overvoltage');
  overvoltage.start();
  await trip(overvoltage);
  assert.equal(overvoltage.status().feeder2.faultReason, 'OVERVOLTAGE');
  assert.equal(overvoltage.status().feeder2.relay, 'OFF');
  assert.equal(overvoltage.status().feeder1.relay, 'ON');

  const simultaneous = makeSimulator();
  simultaneous.applyScenario('both-faults');
  simultaneous.start();
  await trip(simultaneous);
  assert.equal(simultaneous.status().feeder1.faultReason, 'OVERCURRENT');
  assert.equal(simultaneous.status().feeder2.faultReason, 'UNDERVOLTAGE');
  assert.equal(simultaneous.status().feeder1.relay, 'OFF');
  assert.equal(simultaneous.status().feeder2.relay, 'OFF');
});

test('frequency protection opens both feeders and records distinct fault events', async () => {
  const simulator = makeSimulator();
  simulator.applyScenario('underfrequency');
  simulator.start();
  await trip(simulator);
  const status = simulator.status();
  assert.equal(status.feeder1.faultReason, 'UNDERFREQUENCY');
  assert.equal(status.feeder2.faultReason, 'UNDERFREQUENCY');
  assert.equal(status.feeder1.relay, 'OFF');
  assert.equal(status.feeder2.relay, 'OFF');
  assert.equal(simulator.events.filter(event => event.code === 'UNDERFREQUENCY').length, 2);
});

test('overfrequency trips and current sensor failure remains feeder-local', async () => {
  const frequencySimulator = makeSimulator();
  frequencySimulator.applyScenario('overfrequency');
  frequencySimulator.start();
  await trip(frequencySimulator);
  assert.equal(frequencySimulator.status().feeder2.faultReason, 'OVERFREQUENCY');

  const sensorSimulator = makeSimulator();
  sensorSimulator.applyScenario('f2-sensor-failure');
  sensorSimulator.start();
  await trip(sensorSimulator);
  assert.equal(sensorSimulator.status().feeder2.faultReason, 'SENSOR_ERROR');
  assert.equal(sensorSimulator.status().feeder1.relay, 'ON');
  assert.equal(sensorSimulator.status().feeder2.relay, 'OFF');
});

test('communication failure trips both feeders after the persistence interval', async () => {
  const simulator = makeSimulator();
  simulator.applyScenario('communication-failure');
  simulator.start();
  await simulator.step();
  assert.equal(simulator.status().fault, false);
  await trip(simulator, 2);
  assert.equal(simulator.status().communicationStatus, 'COMMUNICATION_FAILURE');
  assert.equal(simulator.status().feeder1.faultReason, 'COMMUNICATION_FAILURE');
  assert.equal(simulator.status().feeder2.faultReason, 'COMMUNICATION_FAILURE');
});

test('latches survive input recovery; explicit reset leaves relays open', async () => {
  const simulator = makeSimulator();
  simulator.applyScenario('f1-overcurrent');
  simulator.start();
  await trip(simulator);
  simulator.applyScenario('normal');
  simulator.start();
  await simulator.step();
  assert.equal(simulator.status().feeder1.faultLatched, true);
  assert.equal(simulator.status().feeder1.relay, 'OFF');
  simulator.resetProtection();
  assert.equal(simulator.status().fault, false);
  assert.equal(simulator.status().feeder1.relay, 'OFF');
  assert.equal(simulator.status().feeder2.relay, 'OFF');
});

test('protection reset rejects unsafe inputs and configured thresholds are validated', async () => {
  const simulator = makeSimulator();
  simulator.applyScenario('f1-overcurrent');
  simulator.start();
  await trip(simulator);
  assert.throws(() => simulator.resetProtection(), /measurements must be valid/);
  assert.throws(
    () => simulator.setThresholds({ feeder1UndervoltageV: 260 }),
    /undervoltage must be below its overvoltage/,
  );
  assert.equal(simulator.status().feeder1.faultLatched, true);
});

test('undercurrent protection is optional and configurable', async () => {
  const simulator = makeSimulator({
    thresholds: { persistenceMs: 200, feeder1UndercurrentA: 0.1 },
  });
  simulator.applyScenario('f1-undercurrent');
  simulator.start();
  await trip(simulator);
  assert.equal(simulator.status().feeder1.faultReason, 'UNDERCURRENT');
  assert.equal(simulator.status().feeder2.relay, 'ON');
  assert.throws(() => simulator.setThresholds({ underfrequencyHz: 60 }), /below overfrequency/);
});

test('faults create simulated SMS history without sending real messages', async () => {
  let fetchCalls = 0;
  const sms = new SmsService({
    env: {
      SMS_ENABLED: 'false',
      TWILIO_ACCOUNT_SID: 'ACtest',
      TWILIO_AUTH_TOKEN: 'test-token',
      TWILIO_PHONE_NUMBER: '+15550000001',
      SMS_TO_NUMBER: '+15550000002',
    },
    fetchImpl: async () => { fetchCalls += 1; },
  });
  const simulator = makeSimulator({ smsService: sms });
  simulator.applyScenario('f1-overcurrent');
  simulator.start();
  await trip(simulator);
  assert.equal(sms.history.length, 1);
  assert.equal(sms.history[0].status, 'simulated');
  assert.match(sms.history[0].message, /AC Feeder 1 OVERCURRENT/);
  assert.equal(fetchCalls, 0);
});

test('real SMS requires explicit opt-in and does not infer delivery from provider acceptance', async () => {
  const providerStatuses = [{ status: 'queued' }, { status: 'delivered' }];
  let fetchCalls = 0;
  const sms = new SmsService({
    env: {
      SMS_ENABLED: 'true',
      TWILIO_ACCOUNT_SID: 'ACtest',
      TWILIO_AUTH_TOKEN: 'test-token',
      TWILIO_PHONE_NUMBER: '+15550000001',
      SMS_TO_NUMBER: '+15550000002',
    },
    fetchImpl: async () => {
      fetchCalls += 1;
      return { ok: true, json: async () => providerStatuses.shift() };
    },
  });
  const notConfirmed = await sms.notify('test alert', { realSMS: true, confirmation: 'wrong' });
  assert.equal(notConfirmed.mode, 'simulated');
  assert.equal(fetchCalls, 0);

  const accepted = await sms.notify('test alert', {
    realSMS: true,
    confirmation: 'SEND_REAL_SMS',
  });
  assert.equal(accepted.status, 'sent');
  assert.equal(fetchCalls, 1);
  const delivered = await sms.notify('test alert', {
    realSMS: true,
    confirmation: 'SEND_REAL_SMS',
  });
  assert.equal(delivered.status, 'delivered');
  assert.equal(fetchCalls, 2);
});

test('AC HTTP API preserves the DC API and shares AC status, events, and SMS state', async context => {
  const dcSimulator = {
    status: () => ({ mode: 'SOFTWARE_SIMULATION', running: false }),
    events: [],
    step: async () => {},
  };
  const acSimulator = makeSimulator({ smsService: new SmsService({ env: {} }) });
  const server = createServer({
    simulator: dcSimulator,
    acSimulator,
    smsService: acSimulator.smsService,
    tickMs: 100000,
    acTickMs: 100000,
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  assert.equal((await fetch(`${base}/api/status`)).status, 200);
  const trigger = await fetch(`${base}/api/ac/scenario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario: 'f1-overcurrent' }),
  });
  assert.equal(trigger.status, 200);
  await trip(acSimulator);

  const status = await (await fetch(`${base}/api/ac/status`)).json();
  const events = await (await fetch(`${base}/api/ac/events`)).json();
  const sms = await (await fetch(`${base}/api/ac/sms/history`)).json();
  const dcSms = await (await fetch(`${base}/api/sms/history`)).json();
  assert.equal(status.feeder1.faultReason, 'OVERCURRENT');
  assert.equal(status.feeder2.relay, 'ON');
  assert.ok(events.some(event => event.code === 'OVERCURRENT'));
  assert.equal(sms.length, 1);
  assert.equal(dcSms.length, 0);

  const rejectedReset = await fetch(`${base}/api/ac/reset-protection`, { method: 'POST' });
  assert.equal(rejectedReset.status, 400);
  const clearScenario = await fetch(`${base}/api/ac/scenario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario: 'normal' }),
  });
  assert.equal(clearScenario.status, 200);
  const reset = await fetch(`${base}/api/ac/reset-protection`, { method: 'POST' });
  assert.equal(reset.status, 200);
  const resetStatus = await reset.json();
  assert.equal(resetStatus.feeder1.relay, 'OFF');
  assert.equal(resetStatus.feeder2.relay, 'OFF');
});