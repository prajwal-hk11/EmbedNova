import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePower,
  calculateRms,
  createWaveform,
  currentInstantaneous,
  powerFactorFromPhaseAngle,
  voltageInstantaneous,
} from '../ac-electrical.js';

test('RMS calculation uses the square mean of instantaneous samples', () => {
  assert.equal(calculateRms([1, -1, 1, -1]), 1);
  assert.throws(() => calculateRms([]), /non-empty array/);
});

test('230 V RMS voltage produces a 50 Hz sinusoid with the expected peak', () => {
  const peak = 230 * Math.SQRT2;
  assert.ok(Math.abs(voltageInstantaneous({
    voltageRmsV: 230, frequencyHz: 50, timeSeconds: 0.005,
  }) - peak) < 1e-10);
  assert.ok(Math.abs(voltageInstantaneous({
    voltageRmsV: 230, frequencyHz: 50, timeSeconds: 0.015,
  }) + peak) < 1e-10);
});

test('resistive current is in phase and inductive current lags voltage', () => {
  const inPhase = currentInstantaneous({
    currentRmsA: 2, frequencyHz: 50, timeSeconds: 0.005,
  });
  const lagging = currentInstantaneous({
    currentRmsA: 2, frequencyHz: 50, timeSeconds: 0.005, phaseAngleDeg: 60,
  });
  assert.ok(Math.abs(inPhase - 2 * Math.SQRT2) < 1e-10);
  assert.ok(Math.abs(lagging - Math.SQRT2) < 1e-10);
  assert.ok(Math.abs(powerFactorFromPhaseAngle(60) - 0.5) < 1e-12);
});

test('power calculations return real, apparent, and reactive power', () => {
  assert.deepEqual(calculatePower({
    voltageRmsV: 230, currentRmsA: 2, powerFactor: 0.8,
  }), {
    realPowerW: 368,
    apparentPowerVA: 460,
    reactivePowerVAr: 276,
  });
  assert.deepEqual(calculatePower({
    voltageRmsV: 230, currentRmsA: 1, powerFactor: 1,
  }), {
    realPowerW: 230,
    apparentPowerVA: 230,
    reactivePowerVAr: 0,
  });
});

test('waveform samples include two cycles and lagging current phase', () => {
  const waveform = createWaveform({
    voltageRmsV: 230,
    frequencyHz: 50,
    timeSeconds: 0,
    feeder1: { currentRmsA: 1, phaseAngleDeg: 0 },
    feeder2: { currentRmsA: 1, phaseAngleDeg: 90 },
    samples: 121,
  });
  assert.equal(waveform.length, 121);
  assert.equal(waveform[0].phaseDegrees, 0);
  assert.equal(waveform.at(-1).phaseDegrees, 720);
  assert.ok(Math.abs(waveform[15].voltageV - 230 * Math.SQRT2) < 1e-10);
  assert.ok(Math.abs(waveform[15].feeder1CurrentA - Math.SQRT2) < 1e-10);
  assert.ok(Math.abs(waveform[15].feeder2CurrentA) < 1e-10);
});