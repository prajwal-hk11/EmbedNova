#pragma once

#include <math.h>
#include <stddef.h>
#include <stdint.h>

inline bool stableSampleMean(
  const float* samples,
  size_t count,
  float maxSpread,
  float& mean,
  float& spread)
{
  if (samples == NULL || count < 2 ||
      !isfinite(maxSpread) || maxSpread < 0.0f) {
    return false;
  }

  float total = 0.0f;
  float minimum = samples[0];
  float maximum = samples[0];
  if (!isfinite(minimum)) return false;
  for (size_t i = 0; i < count; i++) {
    if (!isfinite(samples[i])) return false;
    total += samples[i];
    if (samples[i] < minimum) minimum = samples[i];
    if (samples[i] > maximum) maximum = samples[i];
  }

  mean = total / static_cast<float>(count);
  spread = maximum - minimum;
  return isfinite(mean) && isfinite(spread) && spread <= maxSpread;
}

inline bool calibrationRecordValid(
  bool verified,
  float zeroOffsetReferenceV,
  float zeroOffsetToleranceV,
  float sensitivityMvPerA,
  float sensorMinV,
  float sensorMaxV)
{
  return verified &&
    isfinite(zeroOffsetReferenceV) &&
    isfinite(sensorMinV) && isfinite(sensorMaxV) &&
    sensorMinV < sensorMaxV &&
    zeroOffsetReferenceV >= sensorMinV &&
    zeroOffsetReferenceV <= sensorMaxV &&
    isfinite(zeroOffsetToleranceV) && zeroOffsetToleranceV > 0.0f &&
    isfinite(sensitivityMvPerA) && sensitivityMvPerA > 0.0f;
}

inline bool calibrationZeroOffsetMatches(
  float capturedZeroOffsetV,
  float zeroOffsetReferenceV,
  float zeroOffsetToleranceV)
{
  return isfinite(capturedZeroOffsetV) &&
    isfinite(zeroOffsetReferenceV) &&
    isfinite(zeroOffsetToleranceV) &&
    capturedZeroOffsetV > 0.0f &&
    zeroOffsetReferenceV > 0.0f &&
    zeroOffsetToleranceV > 0.0f &&
    fabsf(capturedZeroOffsetV - zeroOffsetReferenceV) <= zeroOffsetToleranceV;
}

inline bool calibrationGatesReady(
  bool currentSensorsFullyCalibrated,
  bool relayBootBiasVerified,
  bool feeder1CalibrationValid,
  bool feeder2CalibrationValid)
{
  return currentSensorsFullyCalibrated &&
    relayBootBiasVerified &&
    feeder1CalibrationValid &&
    feeder2CalibrationValid;
}

inline bool currentMeasurementAvailable(bool sensorValid, bool calibrationValid)
{
  return sensorValid && calibrationValid;
}

inline bool overcurrentExceeded(float currentA, float thresholdA)
{
  return isfinite(currentA) && currentA > thresholdA;
}

inline bool feederCanEnergize(
  bool calibrationComplete,
  bool sensorValid,
  float currentA,
  float thresholdA,
  float hysteresisA,
  bool supplyValid,
  float supplyV,
  float supplyMinV,
  float supplyMaxV)
{
  return calibrationComplete &&
    sensorValid &&
    isfinite(currentA) &&
    isfinite(thresholdA) &&
    isfinite(hysteresisA) &&
    hysteresisA >= 0.0f &&
    currentA < thresholdA - hysteresisA &&
    supplyValid &&
    isfinite(supplyV) &&
    isfinite(supplyMinV) &&
    isfinite(supplyMaxV) &&
    supplyV >= supplyMinV &&
    supplyV <= supplyMaxV;
}

inline bool supplyFaultTripReady(
  bool supplyValid,
  bool anyRelayOn,
  uint32_t invalidSinceMs,
  uint32_t nowMs,
  uint32_t persistenceMs)
{
  return !supplyValid &&
    anyRelayOn &&
    static_cast<uint32_t>(nowMs - invalidSinceMs) >= persistenceMs;
}

inline bool currentWithinSharedLimit(float feeder1A, float feeder2A, float sharedLimitA)
{
  return isfinite(feeder1A) && isfinite(feeder2A) &&
    isfinite(sharedLimitA) && feeder1A + feeder2A <= sharedLimitA;
}

inline float calculateCurrentFromSensorVoltage(
  float adcNodeVoltage,
  float dividerRatio,
  float zeroOffsetVoltage,
  float sensitivityMvPerA)
{
  if (!isfinite(adcNodeVoltage) || !isfinite(dividerRatio) ||
      !isfinite(zeroOffsetVoltage) || !isfinite(sensitivityMvPerA) ||
      dividerRatio <= 0.0f || sensitivityMvPerA <= 0.0f) {
    return NAN;
  }
  float sensorVoltage = adcNodeVoltage * dividerRatio;
  if (!isfinite(sensorVoltage)) return NAN;
  return fabsf((sensorVoltage - zeroOffsetVoltage) /
    (sensitivityMvPerA / 1000.0f));
}

inline const char* voltageStatus(
  bool sensorValid,
  float voltageV,
  float undervoltageThresholdV,
  float overvoltageThresholdV)
{
  if (!sensorValid || !isfinite(voltageV)) return "SENSOR_ERROR";
  if (voltageV < undervoltageThresholdV) return "UNDERVOLTAGE";
  if (voltageV > overvoltageThresholdV) return "OVERVOLTAGE";
  return "NORMAL";
}

inline bool invalidVoltageSensor(bool adcValid, float voltageV)
{
  return !adcValid || !isfinite(voltageV);
}

inline bool latchIndependentFeederFault(
  bool alreadyLatched,
  bool tripCondition)
{
  return alreadyLatched || tripCondition;
}

inline bool resetLeavesBothRelaysOff(bool relay1On, bool relay2On)
{
  return relay1On == false && relay2On == false;
}
