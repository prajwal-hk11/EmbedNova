import {
  calculatePower,
  createWaveform,
  currentInstantaneous,
  powerFactorFromPhaseAngle,
  voltageInstantaneous,
} from './ac-electrical.js';

export const DEFAULT_AC_THRESHOLDS = Object.freeze({
  feeder1OvercurrentA: 1.2,
  feeder2OvercurrentA: 1.2,
  feeder1UndercurrentA: null,
  feeder2UndercurrentA: null,
  feeder1UndervoltageV: 195,
  feeder2UndervoltageV: 195,
  feeder1OvervoltageV: 253,
  feeder2OvervoltageV: 253,
  underfrequencyHz: 47.5,
  overfrequencyHz: 52.5,
  persistenceMs: 500,
});

const NORMAL_INPUTS = Object.freeze({
  mainVoltageRmsV: 230,
  feederVoltageRmsV: [230, 230],
  currentRmsA: [0.5, 0.6],
  frequencyHz: 50,
  phaseAngleDeg: [0, 0],
  sensorValid: [true, true],
  voltageSensorValid: [true, true],
  communicationValid: true,
});

export const AC_SCENARIOS = Object.freeze({
  normal: {},
  'f1-overcurrent': { currentRmsA: [1.8, 0.6] },
  'f2-overcurrent': { currentRmsA: [0.5, 1.8] },
  'f1-undercurrent': { currentRmsA: [0, 0.6] },
  'f2-undercurrent': { currentRmsA: [0.5, 0] },
  'f1-undervoltage': { feederVoltageRmsV: [180, 230] },
  'f2-undervoltage': { feederVoltageRmsV: [230, 180] },
  'f1-overvoltage': { feederVoltageRmsV: [270, 230] },
  'f2-overvoltage': { feederVoltageRmsV: [230, 270] },
  underfrequency: { frequencyHz: 45 },
  overfrequency: { frequencyHz: 55 },
  'both-faults': { currentRmsA: [1.8, 0.6], feederVoltageRmsV: [230, 180] },
  'f1-sensor-failure': { sensorValid: [false, true], voltageSensorValid: [false, true] },
  'f2-sensor-failure': { sensorValid: [true, false], voltageSensorValid: [true, false] },
  'sensor-failure': { sensorValid: [false, true], voltageSensorValid: [false, true] },
  'communication-failure': { communicationValid: false },
});

const arrayKeys = ['feederVoltageRmsV', 'currentRmsA', 'phaseAngleDeg', 'sensorValid', 'voltageSensorValid'];

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function copyInputs(inputs) {
  return Object.fromEntries(Object.entries(inputs).map(([key, value]) => [
    key,
    Array.isArray(value) ? [...value] : value,
  ]));
}

function assertNumber(name, value, { min = -Infinity, max = Infinity } = {}) {
  if (!isFiniteNumber(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
}

export class ACDistributionSimulator {
  constructor({ thresholds = {}, tickMs = 100, smsService = null } = {}) {
    if (!isFiniteNumber(tickMs) || tickMs <= 0) {
      throw new RangeError('tickMs must be a positive finite number');
    }
    this.tickMs = tickMs;
    this.smsService = smsService;
    this.elapsedMs = 0;
    this.events = [];
    this.thresholds = { ...DEFAULT_AC_THRESHOLDS };
    this.setThresholds(thresholds);
    this.reset();
  }

  setThresholds(values = {}) {
    const updated = { ...this.thresholds };
    for (const [key, value] of Object.entries(values)) {
      if (!Object.hasOwn(DEFAULT_AC_THRESHOLDS, key)) {
        throw new Error(`Unknown AC protection threshold: ${key}`);
      }
      if (key.endsWith('UndercurrentA')) {
        if (value !== null) assertNumber(key, value, { min: 0 });
      } else {
        assertNumber(key, value, { min: 0 });
        if (key !== 'persistenceMs' && value === 0) {
          throw new RangeError(`${key} must be greater than zero`);
        }
      }
      updated[key] = value;
    }
    for (const index of [1, 2]) {
      const under = updated[`feeder${index}UndercurrentA`];
      if (under !== null && under >= updated[`feeder${index}OvercurrentA`]) {
        throw new RangeError(`Feeder ${index} undercurrent must be below its overcurrent threshold`);
      }
      if (updated[`feeder${index}UndervoltageV`] >= updated[`feeder${index}OvervoltageV`]) {
        throw new RangeError(`Feeder ${index} undervoltage must be below its overvoltage threshold`);
      }
    }
    if (updated.underfrequencyHz >= updated.overfrequencyHz) {
      throw new RangeError('Underfrequency must be below overfrequency');
    }
    this.thresholds = updated;
    return { ...updated };
  }

  reset() {
    this.running = false;
    this.paused = false;
    this.scenario = 'normal';
    this.inputs = copyInputs(NORMAL_INPUTS);
    this.feeders = [this.createFeeder(1), this.createFeeder(2)];
    this.elapsedMs = 0;
    this.events = [];
    this.addEvent('AC simulation reset');
    return this.status();
  }

  createFeeder(index) {
    return {
      index,
      relayOn: false,
      latchedFault: null,
      pending: null,
      lastTripMs: null,
      lastTripMeasurements: null,
    };
  }

  addEvent(message, severity = 'INFO', feeder = null, code = 'SYSTEM', measurements = null) {
    this.events.push({
      timestamp_ms: this.elapsedMs,
      severity,
      feeder,
      code,
      message,
      measurements,
    });
    if (this.events.length > 200) this.events.shift();
  }

  setInputs(patch = {}) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TypeError('AC input patch must be an object');
    }
    const next = copyInputs(this.inputs);
    const scalarRanges = {
      mainVoltageRmsV: [0, 400],
      frequencyHz: [0.1, 100],
    };
    for (const [key, [min, max]] of Object.entries(scalarRanges)) {
      if (patch[key] !== undefined) {
        assertNumber(key, patch[key], { min, max });
        next[key] = patch[key];
      }
    }
    if (patch.communicationValid !== undefined) {
      if (typeof patch.communicationValid !== 'boolean') {
        throw new TypeError('communicationValid must be a boolean');
      }
      next.communicationValid = patch.communicationValid;
    }
    for (const key of arrayKeys) {
      if (patch[key] === undefined) continue;
      if (!Array.isArray(patch[key]) || patch[key].length !== 2) {
        throw new TypeError(`${key} must be an array of two values`);
      }
      if (key === 'sensorValid' || key === 'voltageSensorValid') {
        if (patch[key].some(value => typeof value !== 'boolean')) {
          throw new TypeError(`${key} must contain two booleans`);
        }
      } else {
        patch[key].forEach((value, index) => {
          const limits = key === 'phaseAngleDeg' ? { min: -90, max: 90 } : { min: 0, max: 400 };
          assertNumber(`${key}[${index}]`, value, limits);
        });
      }
      next[key] = [...patch[key]];
    }
    this.inputs = next;
    return this.status();
  }

  applyScenario(name, overrides = {}) {
    if (!Object.hasOwn(AC_SCENARIOS, name)) {
      throw new Error(`Unknown AC scenario: ${name}`);
    }
    this.scenario = name;
    this.inputs = copyInputs(NORMAL_INPUTS);
    this.setInputs(AC_SCENARIOS[name]);
    if (overrides.thresholds !== undefined) this.setThresholds(overrides.thresholds);
    const inputs = { ...overrides };
    delete inputs.scenario;
    delete inputs.thresholds;
    delete inputs.realSMS;
    delete inputs.confirmation;
    this.setInputs(inputs);
    this.addEvent(`AC scenario selected: ${name}`);
    return this.status();
  }

  start() {
    this.running = true;
    this.paused = false;
    this.feeders.forEach((feeder, index) => {
      const eligible = !feeder.latchedFault &&
        this.inputs.communicationValid &&
        this.inputs.sensorValid[index] &&
        this.inputs.voltageSensorValid[index];
      feeder.relayOn = eligible;
      if (feeder.relayOn) this.addEvent(`AC Feeder ${index + 1} energized`, 'INFO', index + 1, 'ENERGIZED');
    });
    this.addEvent('AC simulation started');
    return this.status();
  }

  pause() {
    if (!this.running) return this.status();
    this.running = false;
    this.paused = true;
    this.feeders.forEach(feeder => {
      feeder.relayOn = false;
      feeder.pending = null;
    });
    this.addEvent('AC simulation paused; both relays opened', 'WARNING', null, 'PAUSE');
    return this.status();
  }

  resume() {
    return this.start();
  }

  applyFaultEvaluation(feeder, reason, measurements, realSMS, confirmation) {
    if (!reason) {
      feeder.pending = null;
      return null;
    }
    if (!feeder.pending || feeder.pending.reason !== reason) {
      feeder.pending = { reason, sinceMs: this.elapsedMs };
    }
    if (this.elapsedMs - feeder.pending.sinceMs < this.thresholds.persistenceMs) {
      return reason;
    }
    this.tripFeeder(feeder.index - 1, reason, measurements, realSMS, confirmation);
    return reason;
  }

  async step({ realSMS = false, confirmation = '' } = {}) {
    this.elapsedMs += this.tickMs;
    if (!this.running) return this.status();

    for (let index = 0; index < this.feeders.length; index += 1) {
      const feeder = this.feeders[index];
      if (feeder.latchedFault) continue;
      const measurements = this.measureFeeder(index);
      let reason = null;
      if (!this.inputs.communicationValid) reason = 'COMMUNICATION_FAILURE';
      else if (!this.inputs.sensorValid[index] || !this.inputs.voltageSensorValid[index]) reason = 'SENSOR_ERROR';
      else if (measurements.currentRmsA > this.thresholds[`feeder${index + 1}OvercurrentA`]) reason = 'OVERCURRENT';
      else if (
        this.thresholds[`feeder${index + 1}UndercurrentA`] !== null &&
        measurements.currentRmsA < this.thresholds[`feeder${index + 1}UndercurrentA`]
      ) reason = 'UNDERCURRENT';
      else if (measurements.voltageRmsV < this.thresholds[`feeder${index + 1}UndervoltageV`]) reason = 'UNDERVOLTAGE';
      else if (measurements.voltageRmsV > this.thresholds[`feeder${index + 1}OvervoltageV`]) reason = 'OVERVOLTAGE';
      else if (measurements.frequencyHz < this.thresholds.underfrequencyHz) reason = 'UNDERFREQUENCY';
      else if (measurements.frequencyHz > this.thresholds.overfrequencyHz) reason = 'OVERFREQUENCY';
      this.applyFaultEvaluation(feeder, reason, measurements, realSMS, confirmation);
    }
    return this.status();
  }

  tripFeeder(index, reason, measurements, realSMS, confirmation) {
    const feeder = this.feeders[index];
    if (feeder.latchedFault) return;
    feeder.latchedFault = reason;
    feeder.relayOn = false;
    feeder.lastTripMs = this.elapsedMs;
    feeder.lastTripMeasurements = { ...measurements };
    feeder.pending = null;
    this.addEvent(
      `AC protection trip: Feeder ${index + 1} ${reason}; relay opened and fault latched`,
      'FAULT',
      index + 1,
      reason,
      { ...measurements },
    );
    if (this.smsService) {
      void this.smsService.notify(
        `EMBEDNOVA AC Feeder ${index + 1} ${reason}: relay opened`,
        { realSMS, confirmation, timestampMs: this.elapsedMs, namespace: 'ac' },
      );
    }
  }

  resetProtection() {
    const safe = this.inputs.communicationValid && this.feeders.every((_, index) => {
      const current = this.inputs.currentRmsA[index];
      const voltage = this.inputs.feederVoltageRmsV[index];
      const undercurrent = this.thresholds[`feeder${index + 1}UndercurrentA`];
      return this.inputs.sensorValid[index] &&
        this.inputs.voltageSensorValid[index] &&
        current <= this.thresholds[`feeder${index + 1}OvercurrentA`] &&
        (undercurrent === null || current >= undercurrent) &&
        voltage >= this.thresholds[`feeder${index + 1}UndervoltageV`] &&
        voltage <= this.thresholds[`feeder${index + 1}OvervoltageV`] &&
        this.inputs.frequencyHz >= this.thresholds.underfrequencyHz &&
        this.inputs.frequencyHz <= this.thresholds.overfrequencyHz;
    });
    if (!safe) {
      throw new Error('AC protection reset rejected: measurements must be valid and within configured limits');
    }
    this.running = false;
    this.paused = false;
    this.feeders.forEach(feeder => {
      feeder.latchedFault = null;
      feeder.pending = null;
      feeder.relayOn = false;
    });
    this.addEvent('AC protection reset; both relays remain open', 'WARNING', null, 'RESET');
    return this.status();
  }

  measureFeeder(index) {
    const currentValid = this.inputs.sensorValid[index];
    const voltageValid = this.inputs.voltageSensorValid[index];
    const feeder = this.feeders[index];
    const currentRmsA = currentValid
      ? feeder.relayOn ? this.inputs.currentRmsA[index] : 0
      : null;
    const voltageRmsV = voltageValid ? this.inputs.feederVoltageRmsV[index] : null;
    const phaseAngleDeg = this.inputs.phaseAngleDeg[index];
    const powerFactor = currentValid ? powerFactorFromPhaseAngle(phaseAngleDeg) : null;
    const power = currentRmsA === null || voltageRmsV === null
      ? { realPowerW: null, apparentPowerVA: null, reactivePowerVAr: null }
      : calculatePower({ voltageRmsV, currentRmsA, powerFactor });
    return {
      voltageRmsV,
      currentRmsA,
      frequencyHz: this.inputs.frequencyHz,
      phaseAngleDeg,
      powerFactor,
      ...power,
      sensorValid: currentValid && voltageValid,
      currentSensorValid: currentValid,
      voltageSensorValid: voltageValid,
    };
  }

  feederStatus(index) {
    const feeder = this.feeders[index];
    const measurements = this.measureFeeder(index);
    const protectionStatus = feeder.latchedFault ?? feeder.pending?.reason ?? 'NORMAL';
    return {
      ...measurements,
      relay: feeder.relayOn ? 'ON' : 'OFF',
      status: protectionStatus,
      faultReason: feeder.latchedFault ?? feeder.pending?.reason ?? null,
      faultLatched: Boolean(feeder.latchedFault),
      lastTripMs: feeder.lastTripMs,
      lastTripMeasurements: feeder.lastTripMeasurements,
    };
  }

  status() {
    const feeder1 = this.feederStatus(0);
    const feeder2 = this.feederStatus(1);
    const feeders = [feeder1, feeder2];
    const totalsValid = feeders.every(feeder =>
      feeder.currentRmsA !== null &&
      feeder.realPowerW !== null &&
      feeder.reactivePowerVAr !== null
    );
    const totalRealPowerW = totalsValid
      ? feeders.reduce((sum, feeder) => sum + feeder.realPowerW, 0)
      : null;
    const totalReactivePowerVAr = totalsValid
      ? feeders.reduce((sum, feeder) => sum + feeder.reactivePowerVAr, 0)
      : null;
    const totalApparentPowerVA = totalsValid && totalRealPowerW !== null && totalReactivePowerVAr !== null
      ? Math.hypot(totalRealPowerW, totalReactivePowerVAr)
      : null;
    const totalCurrentRmsA = totalApparentPowerVA !== null && this.inputs.mainVoltageRmsV > 0
      ? totalApparentPowerVA / this.inputs.mainVoltageRmsV
      : totalApparentPowerVA === 0 ? 0 : null;
    const powerFactor = totalApparentPowerVA && totalRealPowerW !== null
      ? totalRealPowerW / totalApparentPowerVA
      : totalApparentPowerVA === 0 ? 1 : null;
    const fault = this.feeders.some(feeder => Boolean(feeder.latchedFault));
    const warning = this.feeders.some(feeder => Boolean(feeder.pending));
    const nowSeconds = this.elapsedMs / 1000;
    const waveform = createWaveform({
      voltageRmsV: this.inputs.mainVoltageRmsV,
      frequencyHz: this.inputs.frequencyHz,
      timeSeconds: nowSeconds,
      feeder1: {
        currentRmsA: feeder1.currentRmsA,
        phaseAngleDeg: feeder1.phaseAngleDeg,
      },
      feeder2: {
        currentRmsA: feeder2.currentRmsA,
        phaseAngleDeg: feeder2.phaseAngleDeg,
      },
    });
    return {
      system: 'EMBEDNOVA AC',
      mode: 'SOFTWARE_AC_SIMULATION',
      timestampMs: this.elapsedMs,
      running: this.running,
      paused: this.paused,
      scenario: this.scenario,
      communicationStatus: this.inputs.communicationValid ? 'CONNECTED' : 'COMMUNICATION_FAILURE',
      mainVoltageRmsV: this.inputs.mainVoltageRmsV,
      mainVoltageSensorValid: true,
      frequencyHz: this.inputs.frequencyHz,
      totalCurrentRmsA,
      totalRealPowerW,
      totalApparentPowerVA,
      totalReactivePowerVAr,
      powerFactor,
      systemStatus: fault ? 'FAULT'
        : !this.inputs.communicationValid ? 'COMMUNICATION_FAILURE'
          : warning ? 'PROTECTION_PENDING' : this.running ? 'NORMAL' : 'STOPPED',
      fault,
      warning,
      thresholds: { ...this.thresholds },
      feeder1,
      feeder2,
      waveform,
      instantaneous: {
        timeMs: this.elapsedMs,
        mainVoltageV: voltageInstantaneous({
          voltageRmsV: this.inputs.mainVoltageRmsV,
          frequencyHz: this.inputs.frequencyHz,
          timeSeconds: nowSeconds,
        }),
        feeder1CurrentA: feeder1.currentRmsA === null ? null : currentInstantaneous({
          currentRmsA: feeder1.currentRmsA,
          frequencyHz: this.inputs.frequencyHz,
          timeSeconds: nowSeconds,
          phaseAngleDeg: feeder1.phaseAngleDeg,
        }),
        feeder2CurrentA: feeder2.currentRmsA === null ? null : currentInstantaneous({
          currentRmsA: feeder2.currentRmsA,
          frequencyHz: this.inputs.frequencyHz,
          timeSeconds: nowSeconds,
          phaseAngleDeg: feeder2.phaseAngleDeg,
        }),
      },
    };
  }
}