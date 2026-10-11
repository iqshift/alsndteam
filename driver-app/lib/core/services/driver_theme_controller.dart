import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class DriverThemeController extends ValueNotifier<ThemeMode> {
  static const storageKey = 'driver_theme_dark_v1';
  static const darkBackground = Color(0xFF202734);
  static const darkSurface = Color(0xFF2C3545);

  final SharedPreferences _preferences;

  DriverThemeController(this._preferences)
      : super(_preferences.getBool(storageKey) == true
            ? ThemeMode.dark
            : ThemeMode.light);

  bool get isDark => value == ThemeMode.dark;

  Future<void> toggle() async {
    final previous = value;
    value = isDark ? ThemeMode.light : ThemeMode.dark;
    try {
      await _preferences.setBool(storageKey, isDark);
    } catch (_) {
      value = previous;
      rethrow;
    }
  }
}
