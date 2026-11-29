#include <Arduino.h>
#include <Wire.h>

constexpr uint8_t LCD_SDA_PIN = 21;
constexpr uint8_t LCD_SCL_PIN = 22;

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
  Wire.begin(LCD_SDA_PIN, LCD_SCL_PIN);
  Serial.println("I2C scan starting");
  uint8_t found = 0;
  for (uint8_t address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    uint8_t result = Wire.endTransmission();
    if (result == 0) {
      Serial.printf("I2C device at 0x%02X\n", address);
      found++;
    }
  }
  Serial.printf("I2C scan complete: %u device(s)\n", found);
}

void loop() {
  static uint32_t heartbeat = 0;
  Serial.printf("Heartbeat %lu ms\n", static_cast<unsigned long>(heartbeat));
  heartbeat += 2000;
  delay(2000);
}
