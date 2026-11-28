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
