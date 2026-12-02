export const DEFAULT_THRESHOLDS = Object.freeze({
  feeder1OvercurrentA: 0.5,
  feeder2OvercurrentA: 0.5,
  undervoltageMinV: 11,
  overvoltageMaxV: 13.5,
  debounceSamples: 3
});

export const SCENARIOS = Object.freeze({
  normal: {
    currents: [0.2, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  overcurrent: {
    currents: [1, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  undervoltage: {
    currents: [0.2, 0.25],
    mainBusVoltage: 9,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  overvoltage: {
    currents: [0.2, 0.25],
    mainBusVoltage: 15,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'invalid-sensor': {
    currents: [0.2, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [false, true]
  },
  'f1-overcurrent': {
    currents: [1, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'f2-overcurrent': {
    currents: [0.2, 1],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'f1-undervoltage': {
    currents: [0.2, 0.25],
    mainBusVoltage: 9,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'f2-undervoltage': {
    currents: [0.2, 0.25],
    mainBusVoltage: 9,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'f1-overvoltage': {
    currents: [0.2, 0.25],
    mainBusVoltage: 15,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'f2-overvoltage': {
    currents: [0.2, 0.25],
    mainBusVoltage: 15,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  },
  'sensor-failure': {
    currents: [0.2, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [false, true]
  },
  'communication-failure': {
    currents: [0.2, 0.25],
    mainBusVoltage: 12,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [false, false]
  },
  'both-faults': {
    currents: [1, 1],
    mainBusVoltage: 9,
    fiveVoltSupplyVoltage: 5,
    sensorValid: [true, true]
  }
});

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

class EmbedNovaSimulator {
  constructor({ thresholds = {}, tickMs = 1000, smsService = null } = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS };
    this.setThresholds(thresholds);
    this.tickMs = tickMs;
    this.smsService = smsService;
    this.elapsedMs = 0;
    this.running = false;
    this.paused = false;
    this.scenario = 'normal';
    this.inputs = {};
    this.events = [];
    this.reset();
  }

  setThresholds(values) {
    const updated = { ...this.thresholds };
    for (const [key, value] of Object.entries(values)) {
      if (!(key in DEFAULT_THRESHOLDS)) {
        throw new Error(`Unknown threshold: ${key}`);
      }
      if (!isFiniteNumber(value) || value <= 0) {
        throw new Error(`Threshold ${key} must be a positive finite number`);
      }
      if (key === 'debounceSamples' && !Number.isInteger(value)) {
        throw new Error('debounceSamples must be an integer');
      }
      updated[key] = value;
    }
    if (updated.undervoltageMinV >= updated.overvoltageMaxV) {
      throw new Error('Undervoltage threshold must be below overvoltage threshold');
    }
    this.thresholds = updated;
    return { ...this.thresholds };
  }

  reset() {
    this.running = false;
    this.paused = false;
    this.scenario = 'normal';
    this.inputs = {
      currents: [...SCENARIOS.normal.currents],
      mainBusVoltage: SCENARIOS.normal.mainBusVoltage,
      fiveVoltSupplyVoltage: SCENARIOS.normal.fiveVoltSupplyVoltage,
      sensorValid: [...SCENARIOS.normal.sensorValid]
    };
    this.feeders = [this.createFeeder(1), this.createFeeder(2)];
    this.voltageDebounce = { undervoltage: 0, overvoltage: 0 };
    this.elapsedMs = 0;
    this.events = [];
    this.addEvent('Simulation reset');
    return this.status();
  }

  createFeeder(number) {
    return {
      number,
      relayOn: false,
      latchedFault: null,
      overcurrentDebounce: 0,
      sensorDebounce: 0,
      lastTripMs: null
    };
  }

  addEvent(message, severity = 'INFO', feeder = null) {
    this.events.push({
      timestamp_ms: this.elapsedMs,
      severity,
      feeder,
      message,
    });
    if (this.events.length > 40) this.events.shift();
  }

  setInputs(patch = {}) {
    if (patch.currents !== undefined) {
      if (!Array.isArray(patch.currents) || patch.currents.length !== 2 ||
          patch.currents.some((value) => !isFiniteNumber(value) || value < 0)) {
        throw new Error('currents must be an array of two non-negative finite numbers');
      }
      this.inputs.currents = [...patch.currents];
    }
    if (patch.sensorValid !== undefined) {
      if (!Array.isArray(patch.sensorValid) || patch.sensorValid.length !== 2 ||
          patch.sensorValid.some((value) => typeof value !== 'boolean')) {
        throw new Error('sensorValid must be an array of two booleans');
      }
      this.inputs.sensorValid = [...patch.sensorValid];
    }
    for (const [key, min, max] of [
      ['mainBusVoltage', 0, 60],
      ['fiveVoltSupplyVoltage', 0, 15]
    ]) {
      if (patch[key] !== undefined) {
        if (!isFiniteNumber(patch[key]) || patch[key] < min || patch[key] > max) {
          throw new Error(`${key} must be a finite value between ${min} and ${max}`);
        }
        this.inputs[key] = patch[key];
      }
    }
    return this.status();
  }

  applyScenario(name, overrides = {}) {
    if (!Object.prototype.hasOwnProperty.call(SCENARIOS, name)) {
      throw new Error(`Unknown scenario: ${name}`);
    }
    this.scenario = name;
    this.setInputs(SCENARIOS[name]);
    if (overrides.thresholds !== undefined) this.setThresholds(overrides.thresholds);
    const inputOverrides = { ...overrides };
    delete inputOverrides.thresholds;
    delete inputOverrides.realSMS;
    delete inputOverrides.confirmation;
    this.setInputs(inputOverrides);
    this.addEvent(`Scenario selected: ${name}`, 'INFO');
    return this.status();
  }

  start() {
    if (this.running) return this.status();
    this.running = true;
    this.paused = false;
    this.feeders.forEach((feeder, index) => {
      feeder.relayOn = !feeder.latchedFault;
      if (feeder.relayOn) this.addEvent(`Feeder ${index + 1} started`, 'INFO', index + 1);
    });
    this.addEvent('Simulation started');
    return this.status();
  }

  pause() {
    if (!this.running) return this.status();
    this.running = false;
    this.paused = true;
    this.feeders.forEach((feeder) => { feeder.relayOn = false; });
    this.addEvent('Simulation paused; relays off', 'WARNING');
    return this.status();
  }

  resume() {
    if (!this.paused) return this.start();
    return this.start();
  }

  async step({ realSMS = false, confirmation = '' } = {}) {
    this.elapsedMs += this.tickMs;
    if (!this.running) return this.status();

    const voltage = this.inputs.mainBusVoltage;
    const undervoltage = voltage < this.thresholds.undervoltageMinV;
    const overvoltage = voltage > this.thresholds.overvoltageMaxV;
    this.voltageDebounce.undervoltage = undervoltage ? this.voltageDebounce.undervoltage + 1 : 0;
    this.voltageDebounce.overvoltage = overvoltage ? this.voltageDebounce.overvoltage + 1 : 0;
    if (undervoltage && this.voltageDebounce.undervoltage >= this.thresholds.debounceSamples) {
      await this.tripAll('UNDERVOLTAGE', realSMS, confirmation);
    } else if (overvoltage &&
      this.voltageDebounce.overvoltage >= this.thresholds.debounceSamples) {
      await this.tripAll('OVERVOLTAGE', realSMS, confirmation);
    }

    for (let index = 0; index < this.feeders.length; index += 1) {
      const feeder = this.feeders[index];
      if (feeder.latchedFault) continue;
      const sensorInvalid = !this.inputs.sensorValid[index];
      const overcurrent = !sensorInvalid &&
        this.inputs.currents[index] > this.thresholds[`feeder${index + 1}OvercurrentA`];
      feeder.sensorDebounce = sensorInvalid ? feeder.sensorDebounce + 1 : 0;
      feeder.overcurrentDebounce = overcurrent ? feeder.overcurrentDebounce + 1 : 0;
      if (sensorInvalid && feeder.sensorDebounce >= this.thresholds.debounceSamples) {
        await this.tripFeeder(index, 'SENSOR_ERROR', realSMS, confirmation);
      } else if (overcurrent &&
        feeder.overcurrentDebounce >= this.thresholds.debounceSamples) {
        await this.tripFeeder(index, 'OVERCURRENT', realSMS, confirmation);
      }
    }
    return this.status();
  }

  async tripAll(fault, realSMS, confirmation) {
    let newlyTripped = false;
    for (const feeder of this.feeders) {
      if (!feeder.latchedFault) {
        feeder.latchedFault = fault;
        feeder.relayOn = false;
        feeder.lastTripMs = this.elapsedMs;
        newlyTripped = true;
      }
    }
    if (newlyTripped) {
      this.addEvent(`Protection trip: ${fault}; both feeder relays off and fault latched`, 'FAULT');
      if (this.smsService) {
        await this.smsService.notify(`EMBEDNOVA ${fault}: both feeder relays opened`, {
          realSMS,
          confirmation,
          timestampMs: this.elapsedMs
        });
      }
    }
  }

  async tripFeeder(index, fault, realSMS, confirmation) {
    const feeder = this.feeders[index];
    if (feeder.latchedFault) return;
    feeder.latchedFault = fault;
    feeder.relayOn = false;
    feeder.lastTripMs = this.elapsedMs;
    this.addEvent(`Protection trip: Feeder ${index + 1} ${fault}; fault latched`, 'FAULT', index + 1);
    if (this.smsService) {
      await this.smsService.notify(`EMBEDNOVA Feeder ${index + 1} ${fault}: relay opened`, {
        realSMS,
        confirmation,
        timestampMs: this.elapsedMs
      });
    }
  }

  resetProtection() {
    const voltage = this.inputs.mainBusVoltage;
    const safeVoltage = voltage >= this.thresholds.undervoltageMinV &&
      voltage <= this.thresholds.overvoltageMaxV;
    const safeFeeders = this.feeders.every((_, index) =>
      this.inputs.sensorValid[index] &&
      this.inputs.currents[index] <= this.thresholds[`feeder${index + 1}OvercurrentA`]
    );
    if (!safeVoltage || !safeFeeders) {
      throw new Error('Protection reset rejected: inputs must be valid and within configured limits');
    }
    this.running = false;
    this.paused = false;
    this.feeders.forEach((feeder) => {
      feeder.latchedFault = null;
      feeder.relayOn = false;
      feeder.overcurrentDebounce = 0;
      feeder.sensorDebounce = 0;
    });
    this.voltageDebounce = { undervoltage: 0, overvoltage: 0 };
    this.addEvent('Latched protection reset; relays remain off', 'WARNING');
    return this.status();
  }

  feederStatus(index) {
    const feeder = this.feeders[index];
    const sensorValid = this.inputs.sensorValid[index];
    let status = 'NORMAL';
    if (!sensorValid) status = 'SENSOR_ERROR';
    else if (feeder.latchedFault) status = feeder.latchedFault;
    else if (this.inputs.currents[index] > this.thresholds[`feeder${index + 1}OvercurrentA`]) {
      status = 'OVERCURRENT';
    }
    return {
      current: sensorValid ? (feeder.relayOn ? this.inputs.currents[index] : 0) : null,
      status,
      relay: feeder.relayOn ? 'ON' : 'OFF',
      sensor_valid: sensorValid,
      calibration_state: 'SIMULATED',
      calibration_record_valid: true,
      overcurrent_threshold: this.thresholds[`feeder${index + 1}OvercurrentA`],
      fault_latched: Boolean(feeder.latchedFault),
      fault: feeder.latchedFault,
      last_trip_ms: feeder.lastTripMs
    };
  }

  status() {
    const voltage = this.inputs.mainBusVoltage;
    const communicationFailure = this.scenario === 'communication-failure';
    const voltageValid = voltage >= this.thresholds.undervoltageMinV &&
      voltage <= this.thresholds.overvoltageMaxV;
    const feeder1 = this.feederStatus(0);
    const feeder2 = this.feederStatus(1);
    const fault = this.feeders.some((feeder) => Boolean(feeder.latchedFault));
    const fiveVolt = this.inputs.fiveVoltSupplyVoltage;
    return {
      system: 'EMBEDNOVA',
      timestamp_ms: this.elapsedMs,
      mode: 'SOFTWARE_SIMULATION',
      running: this.running,
      paused: this.paused,
      scenario: this.scenario,
      system_status: !this.running ? 'STOPPED'
        : this.paused ? 'PAUSED' : fault ? 'FAULT' : 'NORMAL',
      communication_status: 'CONNECTED',
      mode: 'SOFTWARE_SIMULATION',
      communication_status: communicationFailure ? 'COMMUNICATION_FAILURE' : 'CONNECTED',
      scenario: this.scenario,
      system_status: fault ? 'FAULT' : !this.running ? 'STOPPED'
        : this.paused ? 'PAUSED'
          : communicationFailure ? 'COMMUNICATION FAILURE' : 'NORMAL',
      simulation: {
        running: this.running,
        paused: this.paused,
        scenario: this.scenario,
        tick_ms: this.tickMs
      },
      voltage: voltageValid ? voltage : null,
      voltage_valid: voltageValid,
      main_bus_voltage: voltageValid ? voltage : null,
      measured_main_bus_voltage: voltage,
      main_bus_voltage_valid: voltageValid,
      main_bus_status: !isFiniteNumber(voltage) ? 'SENSOR_ERROR'
        : voltage < this.thresholds.undervoltageMinV ? 'UNDERVOLTAGE'
          : voltage > this.thresholds.overvoltageMaxV ? 'OVERVOLTAGE' : 'NORMAL',
      feeder1_voltage: voltageValid ? voltage : null,
      feeder1_voltage_valid: voltageValid,
      feeder1_voltage_purpose: 'Fused feeder supply / main 12 V bus',
      feeder2_voltage: voltageValid ? voltage : null,
      feeder2_voltage_valid: voltageValid,
      feeder2_voltage_purpose: 'SIMULATED feeder voltage — not a physical measurement',
      second_voltage: fiveVolt,
      second_voltage_valid: isFiniteNumber(fiveVolt),
      second_voltage_status: fiveVolt >= 4.5 && fiveVolt <= 5.5 ? 'NORMAL'
        : fiveVolt < 4.5 ? 'UNDERVOLTAGE' : 'OVERVOLTAGE',
      second_voltage_purpose: '5 V supply rail measurement',
      five_volt_supply_voltage: fiveVolt,
      five_volt_supply_voltage_valid: fiveVolt >= 4.5 && fiveVolt <= 5.5,
      overcurrent_threshold: this.thresholds.feeder1OvercurrentA,
      main_supply_limit: null,
      main_supply_limit_active: null,
      voltage_min: this.thresholds.undervoltageMinV,
      voltage_max: this.thresholds.overvoltageMaxV,
      armed: feeder1.relay === 'ON' || feeder2.relay === 'ON',
      fault,
      warning: !fault && (!voltageValid || !feeder1.sensor_valid || !feeder2.sensor_valid),
      calibration_ready_for_arming: true,
      thresholds: { ...this.thresholds },
      feeder1,
      feeder2,
      wifi: 'DISCONNECTED',
      ip: '127.0.0.1'
    };
  }
}

export { EmbedNovaSimulator };
