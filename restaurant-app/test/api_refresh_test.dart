import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:restaurant_app/core/services/api_service.dart';

class Adapter implements HttpClientAdapter {
  Adapter(this.respond);
  final FutureOr<ResponseBody> Function(RequestOptions) respond;
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? stream,
          Future<void>? cancelFuture) async =>
      respond(options);
  @override
  void close({bool force = false}) {}
}

ResponseBody response(int code, Object body) =>
    ResponseBody.fromString(jsonEncode(body), code, headers: {
      Headers.contentTypeHeader: ['application/json']
    });
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({
        'access_token': 'old',
        'refresh_token': 'refresh',
      }));
  test('logout unregisters only this device and clears the session', () async {
    FlutterSecureStorage.setMockInitialValues({
      'access_token': 'old',
      'refresh_token': 'refresh',
      'fcm_token': 'device-token',
    });
    final dio = Dio();
    final calls = <RequestOptions>[];
    dio.httpClientAdapter = Adapter((request) {
      calls.add(request);
      return response(200, {});
    });
    final api = ApiService(dio: dio);
    await api.loadTokens();
    await api.logout();
    expect(calls.single.path, '/notifications/unregister-token');
    expect(calls.single.data, {'token': 'device-token'});
    expect(api.isAuthenticated, isFalse);
    expect(api.isLoggingOut, isFalse);
    // No native Firebase app in this test: deletion must remain pending.
    expect(await const FlutterSecureStorage().read(key: 'delete_fcm_pending'),
        'true');
    await api.registerFcmToken('old-user', 'stale-token');
    expect(calls, hasLength(1));
  });
  test('second 401 terminates both concurrent requests without deadlock',
      () async {
    final dio = Dio();
    final refresh = Dio();
    final gate = Completer<void>();
    var refreshes = 0;
    dio.httpClientAdapter = Adapter((_) => response(401, {}));
    refresh.httpClientAdapter = Adapter((_) async {
      refreshes++;
      await gate.future;
      return response(
          200, {'accessToken': 'new', 'refreshToken': 'new-refresh'});
    });
    final api = ApiService(dio: dio, refreshDio: refresh);
    await api.loadTokens();
    final first = expectLater(api.getProfile(), throwsA(isA<DioException>()));
    final second = expectLater(api.getProfile(), throwsA(isA<DioException>()));
    await Future<void>.delayed(const Duration(milliseconds: 30));
    gate.complete();
    await Future.wait([first, second]).timeout(const Duration(seconds: 2));
    expect(refreshes, 1);
  });
  test('successful refresh retries request with the new token', () async {
    final dio = Dio();
    final refresh = Dio();
    dio.httpClientAdapter = Adapter((options) =>
        options.headers['Authorization'] == 'Bearer new'
            ? response(200, {'id': 'restaurant'})
            : response(401, {}));
    refresh.httpClientAdapter = Adapter((_) =>
        response(200, {'accessToken': 'new', 'refreshToken': 'new-refresh'}));
    final api = ApiService(dio: dio, refreshDio: refresh);
    await api.loadTokens();
    expect((await api.getProfile())['id'], 'restaurant');
  });
  test('failed refresh releases every queued request', () async {
    final dio = Dio();
    final refresh = Dio();
    dio.httpClientAdapter = Adapter((_) => response(401, {}));
    refresh.httpClientAdapter = Adapter((_) async {
      await Future<void>.delayed(const Duration(milliseconds: 30));
      return response(401, {});
    });
    final api = ApiService(dio: dio, refreshDio: refresh);
    await api.loadTokens();
    await Future.wait([
      expectLater(api.getProfile(), throwsA(isA<DioException>())),
      expectLater(api.getProfile(), throwsA(isA<DioException>())),
    ]).timeout(const Duration(seconds: 2));
  });
}
