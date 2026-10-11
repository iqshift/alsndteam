import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  test('saving orders does not add refresh interceptors', () async {
    final refreshDio = Dio();
    final api = ApiService(refreshDio: refreshDio);
    await api.saveCachedUser({'id': 'driver-1'});
    final initialCount = refreshDio.interceptors.length;

    await api.saveCachedOrders([
      {'id': 'order-1', 'status': 'assigned'}
    ]);
    await api.saveCachedOrders([
      {'id': 'order-2', 'status': 'assigned'}
    ]);

    expect(initialCount, greaterThan(0));
    expect(refreshDio.interceptors.length, initialCount);
    expect((await api.getCachedOrders()).single['id'], 'order-2');
  });

  test('cached orders reject legacy and incompatible versions', () async {
    final api = ApiService();
    await api.saveCachedUser({'id': 'driver-1'});
    final oldCache = jsonEncode({
      'userId': 'driver-1',
      'orders': [
        {'id': 'legacy-order'}
      ],
    });
    FlutterSecureStorage.setMockInitialValues({'driver_orders': oldCache});
    expect(await api.getCachedOrders(), isEmpty);

    final futureCache = jsonEncode({
      'version': 999,
      'userId': 'driver-1',
      'orders': [
        {'id': 'future-order'}
      ],
    });
    FlutterSecureStorage.setMockInitialValues({'driver_orders': futureCache});
    expect(await api.getCachedOrders(), isEmpty);
  });
}
