#pragma once

#include <math.h>

inline bool overcurrentExceeded(float currentA, float thresholdA)
{
  return isfinite(currentA) && currentA > thresholdA;
}

inline bool resetSafe(
  bool sensorValid,
  float currentA,
  float thresholdA,
  float hysteresisA,
  bool supplyValid,
  float supplyV,
  float supplyMinV,
  float supplyMaxV)
{
  return sensorValid &&
    isfinite(currentA) &&
    currentA < thresholdA - hysteresisA &&
    supplyValid &&
    isfinite(supplyV) &&
    supplyV >= supplyMinV &&
    supplyV <= supplyMaxV;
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
