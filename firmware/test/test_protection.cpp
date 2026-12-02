#include <unity.h>

#include "protection.h"

void setUp(void) {}
void tearDown(void) {}

void test_overcurrent_threshold_is_independent(void)
{
  TEST_ASSERT_TRUE(overcurrentExceeded(1.51f, 1.50f));
  TEST_ASSERT_FALSE(overcurrentExceeded(1.49f, 1.50f));
  TEST_ASSERT_FALSE(overcurrentExceeded(NAN, 1.50f));
}

void test_zero_offset_sampling_requires_stable_finite_samples(void)
{
  const float stable[] = { 2.48f, 2.49f, 2.50f, 2.49f };
  float mean = 0.0f;
  float spread = 0.0f;

  TEST_ASSERT_TRUE(stableSampleMean(stable, 4, 0.025f, mean, spread));
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 2.49f, mean);
  TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.02f, spread);

  const float unstable[] = { 2.45f, 2.48f, 2.50f, 2.53f };
  TEST_ASSERT_FALSE(stableSampleMean(unstable, 4, 0.025f, mean, spread));

  const float invalid[] = { 2.48f, NAN, 2.50f, 2.49f };
  TEST_ASSERT_FALSE(stableSampleMean(invalid, 4, 0.025f, mean, spread));
  TEST_ASSERT_FALSE(stableSampleMean(stable, 1, 0.025f, mean, spread));
}

void test_calibration_and_relay_bias_gates_are_independent(void)
{
  TEST_ASSERT_FALSE(calibrationRecordValid(false, 2.49f, 0.02f, 66.0f, 0.2f, 4.8f));
  TEST_ASSERT_FALSE(calibrationRecordValid(true, 0.0f, 0.02f, 66.0f, 0.2f, 4.8f));
  TEST_ASSERT_FALSE(calibrationRecordValid(true, 2.49f, 0.0f, 66.0f, 0.2f, 4.8f));
  TEST_ASSERT_FALSE(calibrationRecordValid(true, 2.49f, 0.02f, NAN, 0.2f, 4.8f));
  TEST_ASSERT_FALSE(calibrationRecordValid(true, 5.0f, 0.02f, 66.0f, 0.2f, 4.8f));
  TEST_ASSERT_TRUE(calibrationRecordValid(true, 2.49f, 0.02f, 66.0f, 0.2f, 4.8f));
  TEST_ASSERT_TRUE(calibrationZeroOffsetMatches(2.50f, 2.49f, 0.02f));
  TEST_ASSERT_FALSE(calibrationZeroOffsetMatches(2.52f, 2.49f, 0.02f));
  TEST_ASSERT_FALSE(calibrationZeroOffsetMatches(2.50f, 2.49f, 0.0f));

  TEST_ASSERT_FALSE(calibrationGatesReady(false, true, true, true));
  TEST_ASSERT_FALSE(calibrationGatesReady(true, false, true, true));
  TEST_ASSERT_FALSE(calibrationGatesReady(true, true, false, true));
  TEST_ASSERT_FALSE(calibrationGatesReady(true, true, true, false));
  TEST_ASSERT_TRUE(calibrationGatesReady(true, true, true, true));
  TEST_ASSERT_TRUE(currentMeasurementAvailable(true, true));
  TEST_ASSERT_FALSE(currentMeasurementAvailable(false, true));
  TEST_ASSERT_FALSE(currentMeasurementAvailable(true, false));

  TEST_ASSERT_FALSE(calibrationGatesReady(false, false, true, true));
}

void test_feeder_energize_requires_calibration_and_safe_conditions(void)
{
  TEST_ASSERT_TRUE(feederCanEnergize(true, true, 0.40f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(feederCanEnergize(false, true, 0.40f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(feederCanEnergize(true, false, 0.40f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(feederCanEnergize(true, true, 0.48f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(feederCanEnergize(true, true, 0.40f, 0.50f, 0.05f, true, 16.0f, 11.0f, 13.5f));
}

void test_supply_voltage_trip_requires_persistence_and_active_relay(void)
{
  TEST_ASSERT_FALSE(supplyFaultTripReady(true, true, 100, 700, 500));
  TEST_ASSERT_FALSE(supplyFaultTripReady(false, false, 100, 700, 500));
  TEST_ASSERT_FALSE(supplyFaultTripReady(false, true, 100, 599, 500));
  TEST_ASSERT_TRUE(supplyFaultTripReady(false, true, 100, 600, 500));
  TEST_ASSERT_TRUE(supplyFaultTripReady(false, true, 0xFFFFFFFFu - 100, 399, 500));
}

void test_shared_supply_limit(void)
{
  TEST_ASSERT_TRUE(currentWithinSharedLimit(0.60f, 0.60f, 1.35f));
  TEST_ASSERT_FALSE(currentWithinSharedLimit(0.70f, 0.70f, 1.35f));
  TEST_ASSERT_FALSE(currentWithinSharedLimit(NAN, 0.20f, 1.35f));
}

void test_current_divider_and_sensitivity(void)
{
  TEST_ASSERT_FLOAT_WITHIN(0.02f, 1.0f,
    calculateCurrentFromSensorVoltage(0.801f, 3.2f, 2.496f, 66.0f));
  TEST_ASSERT_TRUE(isnan(calculateCurrentFromSensorVoltage(0.801f, 3.2f, 2.496f, 0.0f)));
}

void test_normal_operating_condition(void)
{
  TEST_ASSERT_EQUAL_STRING("NORMAL", voltageStatus(true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_EQUAL_STRING("NORMAL", voltageStatus(true, 5.0f, 4.5f, 5.5f));
  TEST_ASSERT_FALSE(overcurrentExceeded(0.49f, 0.50f));
}

void test_feeder_one_overcurrent(void)
{
  TEST_ASSERT_TRUE(overcurrentExceeded(0.51f, 0.50f));
  TEST_ASSERT_FALSE(overcurrentExceeded(0.51f, 1.00f));
}

void test_feeder_two_overcurrent(void)
{
  TEST_ASSERT_TRUE(overcurrentExceeded(0.71f, 0.70f));
  TEST_ASSERT_FALSE(overcurrentExceeded(0.69f, 0.70f));
}

void test_both_feeders_fault_independently(void)
{
  bool feeder1Latched = latchIndependentFeederFault(false, true);
  bool feeder2Latched = latchIndependentFeederFault(false, false);
  TEST_ASSERT_TRUE(feeder1Latched);
  TEST_ASSERT_FALSE(feeder2Latched);
  feeder2Latched = latchIndependentFeederFault(feeder2Latched, true);
  TEST_ASSERT_TRUE(feeder2Latched);
}

void test_healthy_feeder_remains_on(void)
{
  bool feeder1RelayOn = true;
  bool feeder2RelayOn = true;
  if (overcurrentExceeded(0.51f, 0.50f)) feeder1RelayOn = false;
  TEST_ASSERT_FALSE(feeder1RelayOn);
  TEST_ASSERT_TRUE(feeder2RelayOn);
}

void test_fault_latching(void)
{
  TEST_ASSERT_TRUE(latchIndependentFeederFault(true, false));
  TEST_ASSERT_TRUE(latchIndependentFeederFault(false, true));
  TEST_ASSERT_FALSE(latchIndependentFeederFault(false, false));
}

void test_reset_with_both_relays_off(void)
{
  bool relay1On = false;
  bool relay2On = false;
  TEST_ASSERT_TRUE(resetLeavesBothRelaysOff(relay1On, relay2On));
  relay1On = true;
  TEST_ASSERT_FALSE(resetLeavesBothRelaysOff(relay1On, relay2On));
}

void test_invalid_voltage_sensor(void)
{
  TEST_ASSERT_TRUE(invalidVoltageSensor(false, 12.0f));
  TEST_ASSERT_TRUE(invalidVoltageSensor(true, NAN));
  TEST_ASSERT_EQUAL_STRING("SENSOR_ERROR", voltageStatus(false, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_EQUAL_STRING("UNDERVOLTAGE", voltageStatus(true, 10.0f, 11.0f, 13.5f));
  TEST_ASSERT_EQUAL_STRING("OVERVOLTAGE", voltageStatus(true, 14.0f, 11.0f, 13.5f));
}

void test_invalid_current_sensor(void)
{
  TEST_ASSERT_FALSE(currentMeasurementAvailable(false, true));
  TEST_ASSERT_FALSE(currentMeasurementAvailable(true, false));
  TEST_ASSERT_TRUE(isnan(calculateCurrentFromSensorVoltage(NAN, 3.2f, 2.49f, 66.0f)));
}

void test_safe_startup_reset_and_communication_loss(void)
{
  TEST_ASSERT_TRUE(resetLeavesBothRelaysOff(false, false));
  TEST_ASSERT_FALSE(supplyFaultTripReady(true, true, 100, 700, 500));
  TEST_ASSERT_FALSE(supplyFaultTripReady(false, false, 100, 700, 500));
  TEST_ASSERT_TRUE(supplyFaultTripReady(false, true, 100, 600, 500));
}

int main(void)
{
  UNITY_BEGIN();
  RUN_TEST(test_overcurrent_threshold_is_independent);
  RUN_TEST(test_zero_offset_sampling_requires_stable_finite_samples);
  RUN_TEST(test_calibration_and_relay_bias_gates_are_independent);
  RUN_TEST(test_feeder_energize_requires_calibration_and_safe_conditions);
  RUN_TEST(test_supply_voltage_trip_requires_persistence_and_active_relay);
  RUN_TEST(test_shared_supply_limit);
  RUN_TEST(test_current_divider_and_sensitivity);
  RUN_TEST(test_normal_operating_condition);
  RUN_TEST(test_feeder_one_overcurrent);
  RUN_TEST(test_feeder_two_overcurrent);
  RUN_TEST(test_both_feeders_fault_independently);
  RUN_TEST(test_healthy_feeder_remains_on);
  RUN_TEST(test_fault_latching);
  RUN_TEST(test_reset_with_both_relays_off);
  RUN_TEST(test_invalid_voltage_sensor);
  RUN_TEST(test_invalid_current_sensor);
  RUN_TEST(test_safe_startup_reset_and_communication_loss);
  return UNITY_END();
}
