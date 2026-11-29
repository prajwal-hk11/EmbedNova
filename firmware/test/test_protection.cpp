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

void test_reset_requires_safe_conditions(void)
{
  TEST_ASSERT_TRUE(resetSafe(true, 0.40f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(resetSafe(false, 0.40f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(resetSafe(true, 0.48f, 0.50f, 0.05f, true, 12.0f, 11.0f, 13.5f));
  TEST_ASSERT_FALSE(resetSafe(true, 0.40f, 0.50f, 0.05f, true, 16.0f, 11.0f, 13.5f));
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

int main(void)
{
  UNITY_BEGIN();
  RUN_TEST(test_overcurrent_threshold_is_independent);
  RUN_TEST(test_reset_requires_safe_conditions);
  RUN_TEST(test_shared_supply_limit);
  RUN_TEST(test_current_divider_and_sensitivity);
  return UNITY_END();
}
