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
  TEST_ASSERT_TRUE(resetSafe(true, 1.20f, 1.50f, 0.15f, true, 12.0f, 1.0f, 15.0f));
  TEST_ASSERT_FALSE(resetSafe(false, 1.20f, 1.50f, 0.15f, true, 12.0f, 1.0f, 15.0f));
  TEST_ASSERT_FALSE(resetSafe(true, 1.40f, 1.50f, 0.15f, true, 12.0f, 1.0f, 15.0f));
  TEST_ASSERT_FALSE(resetSafe(true, 1.20f, 1.50f, 0.15f, true, 16.0f, 1.0f, 15.0f));
}

int main(void)
{
  UNITY_BEGIN();
  RUN_TEST(test_overcurrent_threshold_is_independent);
  RUN_TEST(test_reset_requires_safe_conditions);
  return UNITY_END();
}
