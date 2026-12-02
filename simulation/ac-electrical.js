const TWO_PI = 2 * Math.PI;

function assertFinite(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
}

function assertNonNegative(name, value) {
  assertFinite(name, value);
  if (value < 0) throw new RangeError(`${name} must not be negative`);
}

function assertFrequency(frequencyHz) {
  assertFinite('frequencyHz', frequencyHz);
  if (frequencyHz <= 0) throw new RangeError('frequencyHz must be greater than zero');
}

export function calculateRms(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new TypeError('samples must be a non-empty array');
  }
  let sumSquares = 0;
  for (const sample of samples) {
    assertFinite('sample', sample);
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export function powerFactorFromPhaseAngle(phaseAngleDeg) {
  assertFinite('phaseAngleDeg', phaseAngleDeg);
  if (Math.abs(phaseAngleDeg) > 90) {
    throw new RangeError('phaseAngleDeg must be between -90 and 90 degrees');
  }
  return Math.cos((phaseAngleDeg * Math.PI) / 180);
}

export function calculatePower({ voltageRmsV, currentRmsA, powerFactor = 1 }) {
  assertNonNegative('voltageRmsV', voltageRmsV);
  assertNonNegative('currentRmsA', currentRmsA);
  assertFinite('powerFactor', powerFactor);
  if (powerFactor < 0 || powerFactor > 1) {
    throw new RangeError('powerFactor must be between zero and one');
  }
  const apparentPowerVA = voltageRmsV * currentRmsA;
  const realPowerW = apparentPowerVA * powerFactor;
  const reactivePowerVAr = Math.sqrt(Math.max(
    0,
    apparentPowerVA * apparentPowerVA - realPowerW * realPowerW
  ));
  return { realPowerW, apparentPowerVA, reactivePowerVAr };
}

export function voltageInstantaneous({
  voltageRmsV,
  frequencyHz,
  timeSeconds,
  phaseAngleDeg = 0,
}) {
  assertNonNegative('voltageRmsV', voltageRmsV);
  assertFrequency(frequencyHz);
  assertFinite('timeSeconds', timeSeconds);
  assertFinite('phaseAngleDeg', phaseAngleDeg);
  const phase = (phaseAngleDeg * Math.PI) / 180;
  return voltageRmsV * Math.SQRT2 * Math.sin(TWO_PI * frequencyHz * timeSeconds + phase);
}

export function currentInstantaneous({
  currentRmsA,
  frequencyHz,
  timeSeconds,
  phaseAngleDeg = 0,
}) {
  assertNonNegative('currentRmsA', currentRmsA);
  assertFrequency(frequencyHz);
  assertFinite('timeSeconds', timeSeconds);
  assertFinite('phaseAngleDeg', phaseAngleDeg);
  const phase = (phaseAngleDeg * Math.PI) / 180;
  return currentRmsA * Math.SQRT2 * Math.sin(TWO_PI * frequencyHz * timeSeconds - phase);
}

export function createWaveform({
  voltageRmsV,
  frequencyHz,
  timeSeconds,
  feeder1,
  feeder2,
  samples = 121,
  cycles = 2,
}) {
  assertNonNegative('voltageRmsV', voltageRmsV);
  assertFrequency(frequencyHz);
  assertFinite('timeSeconds', timeSeconds);
  assertFinite('cycles', cycles);
  if (cycles <= 0) throw new RangeError('cycles must be greater than zero');
  if (!Number.isInteger(samples) || samples < 2) {
    throw new RangeError('samples must be an integer of at least two');
  }

  const startPhase = TWO_PI * frequencyHz * timeSeconds;
  return Array.from({ length: samples }, (_, index) => {
    const phaseDegrees = (cycles * 360 * index) / (samples - 1);
    const phase = startPhase + (phaseDegrees * Math.PI) / 180;
    const point = {
      phaseDegrees,
      voltageV: voltageRmsV * Math.SQRT2 * Math.sin(phase),
    };
    for (const [key, feeder] of [['feeder1CurrentA', feeder1], ['feeder2CurrentA', feeder2]]) {
      if (!feeder || feeder.currentRmsA === null) {
        point[key] = null;
        continue;
      }
      assertNonNegative(`${key}.currentRmsA`, feeder.currentRmsA);
      assertFinite(`${key}.phaseAngleDeg`, feeder.phaseAngleDeg);
      const currentPhase = phase - (feeder.phaseAngleDeg * Math.PI) / 180;
      point[key] = feeder.currentRmsA * Math.SQRT2 * Math.sin(currentPhase);
    }
    return point;
  });
}