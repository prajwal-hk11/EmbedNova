export function createProtectionState() {
  return {
    thresholds: {
      feeder1OvercurrentA: 2.0,
      feeder2OvercurrentA: 2.0,
      undervoltageV: 10.5,
      overvoltageV: 13.5,
      persistenceMs: 500,
    },
  }
}

export function evaluateFeeder(feeder, measurements, thresholds, nowMs, relayOn, latched, pending) {
  if (latched) return { latched: true, relayOn: false, pending: 0, reason: feeder.faultReason }
  if (!measurements.sensorValid || !measurements.voltageValid) {
    return {
      latched: true, relayOn: false, pending: 0,
      reason: 'SENSOR ERROR',
    }
  }
  if (measurements.current > thresholds[`feeder${feeder.index}OvercurrentA`]) {
    const since = pending || nowMs
    return nowMs - since >= thresholds.persistenceMs
      ? { latched: true, relayOn: false, pending: since, reason: 'OVERCURRENT' }
      : { latched: false, relayOn, pending: since, reason: null }
  }
  if (measurements.voltage < thresholds.undervoltageV) {
    const since = pending || nowMs
    return nowMs - since >= thresholds.persistenceMs
      ? { latched: true, relayOn: false, pending: since, reason: 'UNDERVOLTAGE' }
      : { latched: false, relayOn, pending: since, reason: null }
  }
  if (measurements.voltage > thresholds.overvoltageV) {
    const since = pending || nowMs
    return nowMs - since >= thresholds.persistenceMs
      ? { latched: true, relayOn: false, pending: since, reason: 'OVERVOLTAGE' }
      : { latched: false, relayOn, pending: since, reason: null }
  }
  return { latched: false, relayOn, pending: 0, reason: null }
}
