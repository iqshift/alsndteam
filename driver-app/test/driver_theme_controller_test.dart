import 'package:driver_app/core/services/driver_theme_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('theme choice persists and restores without network access', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final controller = DriverThemeController(preferences);

    expect(controller.value, ThemeMode.light);
    await controller.toggle();
    expect(controller.value, ThemeMode.dark);
    expect(preferences.getBool(DriverThemeController.storageKey), isTrue);

    final restored = DriverThemeController(preferences);
    expect(restored.value, ThemeMode.dark);
    await restored.toggle();
    expect(restored.value, ThemeMode.light);

    controller.dispose();
    restored.dispose();
  });
}
