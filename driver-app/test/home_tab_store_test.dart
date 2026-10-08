import 'package:driver_app/core/services/home_tab_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('restores a valid tab and ignores incompatible values', () async {
    SharedPreferences.setMockInitialValues({});
    expect(await HomeTabStore.read(), 0);
    await HomeTabStore.write(2);
    expect(await HomeTabStore.read(), 2);

    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(HomeTabStore.key, 99);
    expect(await HomeTabStore.read(), 0);

    await HomeTabStore.clear();
    expect(await HomeTabStore.read(), 0);
  });
}
