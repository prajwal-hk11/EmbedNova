#include <Arduino.h>

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println("EMBEDNOVA ESP32 ONLINE");
  Serial.printf("Chip: %s\n", ESP.getChipModel());
  Serial.printf("Revision: %u\n", ESP.getChipRevision());
  Serial.printf("CPU cores: %u\n", ESP.getChipCores());
  Serial.printf("CPU frequency: %lu MHz\n", static_cast<unsigned long>(ESP.getCpuFreqMHz()));
  Serial.printf("Flash size: %lu bytes\n", static_cast<unsigned long>(ESP.getFlashChipSize()));
}

void loop() {
  static uint32_t heartbeat = 0;
  Serial.printf("Heartbeat %lu ms\n", static_cast<unsigned long>(heartbeat));
  heartbeat += 2000;
  delay(2000);
}
