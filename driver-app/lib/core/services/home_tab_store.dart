import 'package:shared_preferences/shared_preferences.dart';

class HomeTabStore {
  HomeTabStore._();

  static const key = 'driver_home_tab_v1';

  static Future<int> read() async {
    final prefs = await SharedPreferences.getInstance();
    final index = prefs.getInt(key) ?? 0;
    return index >= 0 && index <= 2 ? index : 0;
  }

  static Future<void> write(int index) async {
    if (index < 0 || index > 2) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(key, index);
  }

  static Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(key);
  }
}
