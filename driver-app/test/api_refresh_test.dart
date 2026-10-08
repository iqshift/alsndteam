import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Adapter implements HttpClientAdapter {
  int refreshes = 0;
  bool rejectCurrentToken = false;

  @override
  Future<ResponseBody> fetch(RequestOptions options,
      Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    final path = options.path;
    if (path == '/auth/refresh') {
      refreshes++;
      return ResponseBody.fromString(
          '{"accessToken":"new","refreshToken":"new-refresh"}', 200,
          headers: {
            Headers.contentTypeHeader: ['application/json']
          });
    }
    final token = options.headers['Authorization'];
    if (token == 'Bearer old' || rejectCurrentToken) {
      return ResponseBody.fromString('{}', 401, headers: {
        Headers.contentTypeHeader: ['application/json']
      });
    }
    return ResponseBody.fromString(
        path == '/drivers/profile' ? '{"id":"driver"}' : '{"balance":100}', 200,
        headers: {
          Headers.contentTypeHeader: ['application/json']
        });
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('concurrent expired requests share one refresh and both complete',
      () async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({
      'access_token': 'old',
      'refresh_token': 'old-refresh',
    });
    final adapter = _Adapter();
    final dio = Dio(BaseOptions(baseUrl: ApiService.baseUrl))
      ..httpClientAdapter = adapter;
    final refreshDio = Dio(BaseOptions(baseUrl: ApiService.baseUrl))
      ..httpClientAdapter = adapter;
    final api = ApiService(dio: dio, refreshDio: refreshDio);
    await api.loadTokens();

    final result = await Future.wait([
      api.getProfile(),
      api.getBalance(),
    ]).timeout(const Duration(seconds: 3));
    expect(result[0]['id'], 'driver');
    expect(result[1]['balance'], 100);
    expect(adapter.refreshes, 1);

    adapter.rejectCurrentToken = true;
    await expectLater(api.getProfile().timeout(const Duration(seconds: 3)),
        throwsA(isA<DioException>()));
    expect(api.isAuthenticated, false);
  });
}
