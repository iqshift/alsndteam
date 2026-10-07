import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

class _NoNetworkAdapter implements HttpClientAdapter {
  int requests = 0;

  @override
  Future<ResponseBody> fetch(RequestOptions options,
      Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    requests++;
    throw StateError('Startup attempted a network request');
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('cached session authenticates without a network request', () async {
    FlutterSecureStorage.setMockInitialValues({
      'access_token': 'stored-token',
      'refresh_token': 'stored-refresh',
      'user_profile':
          '{"cachedAt":"2026-10-07T00:00:00Z","user":{"id":"driver-1","name":"سائق"}}',
    });
    final adapter = _NoNetworkAdapter();
    final dio = Dio(BaseOptions(baseUrl: ApiService.baseUrl))
      ..httpClientAdapter = adapter;
    final api = ApiService(dio: dio);
    final auth = AuthBloc(apiService: api, socketService: SocketService());

    auth.add(AuthCheckRequested());
    final state = await auth.stream
        .firstWhere((state) => state is AuthAuthenticated)
        .timeout(const Duration(seconds: 2));

    expect((state as AuthAuthenticated).user['id'], 'driver-1');
    expect(adapter.requests, 0);
    await auth.close();
  });

  test('existing token without profile cache still opens without network',
      () async {
    FlutterSecureStorage.setMockInitialValues({
      'access_token': 'stored-token',
      'refresh_token': 'stored-refresh',
    });
    final adapter = _NoNetworkAdapter();
    final dio = Dio(BaseOptions(baseUrl: ApiService.baseUrl))
      ..httpClientAdapter = adapter;
    final auth = AuthBloc(
      apiService: ApiService(dio: dio),
      socketService: SocketService(),
    );

    auth.add(AuthCheckRequested());
    final state = await auth.stream
        .firstWhere((state) => state is AuthAuthenticated)
        .timeout(const Duration(seconds: 2));

    expect((state as AuthAuthenticated).user, isEmpty);
    expect(adapter.requests, 0);
    await auth.close();
  });
}
