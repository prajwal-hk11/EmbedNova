import test from 'node:test'
import assert from 'node:assert/strict'
import { createProtectionState, evaluateFeeder } from '../protection.js'
import { createSms, recipientValid } from '../notifications.js'

test('normal measurements remain operating', () => {
  const thresholds = createProtectionState().thresholds
  const result = evaluateFeeder({ index: 1, faultReason: null }, {
    current: 0.75, voltage: 12.0, sensorValid: true, voltageValid: true,
  }, thresholds, 1000, true, false, 0)
  assert.equal(result.latched, false)
  assert.equal(result.relayOn, true)
})

test('Feeder 1 overcurrent trips independently', () => {
  const thresholds = createProtectionState().thresholds
  let result = evaluateFeeder({ index: 1, faultReason: null }, {
    current: 2.8, voltage: 12.0, sensorValid: true, voltageValid: true,
  }, thresholds, 1000, true, false, 0)
  assert.equal(result.latched, false)
  result = evaluateFeeder({ index: 1, faultReason: null }, {
    current: 2.8, voltage: 12.0, sensorValid: true, voltageValid: true,
  }, thresholds, 1600, true, false, 1000)
  assert.equal(result.latched, true)
  assert.equal(result.reason, 'OVERCURRENT')
})

test('Feeder 2 overcurrent trips independently', () => {
  const thresholds = createProtectionState().thresholds
  const result = evaluateFeeder({ index: 2, faultReason: null }, {
    current: 2.8, voltage: 12.0, sensorValid: true, voltageValid: true,
  }, thresholds, 1600, true, false, 1000)
  assert.equal(result.latched, true)
  assert.equal(result.reason, 'OVERCURRENT')
})

test('undervoltage and overvoltage are detected', () => {
  const thresholds = createProtectionState().thresholds
  assert.equal(evaluateFeeder({ index: 1 }, {
    current: 0.7, voltage: 9.8, sensorValid: true, voltageValid: true,
  }, thresholds, 1600, true, false, 1000).reason, 'UNDERVOLTAGE')
  assert.equal(evaluateFeeder({ index: 2 }, {
    current: 0.7, voltage: 14.2, sensorValid: true, voltageValid: true,
  }, thresholds, 1600, true, false, 1000).reason, 'OVERVOLTAGE')
})

test('fault latch and invalid sensor remain latched', () => {
  const thresholds = createProtectionState().thresholds
  const result = evaluateFeeder({ index: 1, faultReason: 'OVERCURRENT' }, {
    current: 0.5, voltage: 12.0, sensorValid: false, voltageValid: true,
  }, thresholds, 1000, false, true, 0)
  assert.equal(result.latched, true)
  assert.equal(result.relayOn, false)
})

test('healthy feeder remains relay-on while other feeder trips', () => {
  const thresholds = createProtectionState().thresholds
  const healthy = evaluateFeeder({ index: 2, faultReason: null }, {
    current: 0.65, voltage: 12.0, sensorValid: true, voltageValid: true,
  }, thresholds, 1600, true, false, 0)
  assert.equal(healthy.relayOn, true)
})

test('SMS contains feeder and fault reason', () => {
  const sms = createSms(1, 'OVERCURRENT', { current: 2.8, voltage: 12 }, 2.0, 2)
  assert.match(sms, /EMBEDNOVA ALERT/)
  assert.match(sms, /Feeder: 1/)
  assert.match(sms, /OVERCURRENT/)
  assert.equal(recipientValid('+919876543210'), true)
  assert.equal(recipientValid('9876543210'), false)
})
