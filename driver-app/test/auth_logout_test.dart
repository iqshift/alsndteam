import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

class _FailingAvailabilityApi extends ApiService {
  _FailingAvailabilityApi(this.authenticated);

  bool authenticated;

  @override
  Future<({bool hasToken, Map<String, dynamic>? profile})>
      readCachedSession() async =>
          (hasToken: true, profile: <String, dynamic>{'id': 'driver'});

  @override
  bool get isAuthenticated => authenticated;

  @override
  Future<void> updateAvailability(String status) async {
    throw StateError('availability not confirmed');
  }
}

void main() {
  test('logout failure keeps a valid session on the current screen', () async {
    final bloc = AuthBloc(
      apiService: _FailingAvailabilityApi(true),
      socketService: SocketService(),
    );
    addTearDown(bloc.close);

    bloc.add(AuthCheckRequested());
    await bloc.stream.firstWhere((state) => state is AuthAuthenticated);
    bloc.add(AuthLogoutRequested());
    final result = await bloc.stream.first;
    expect(result, isA<AuthAuthenticated>());
    expect((result as AuthAuthenticated).actionError,
        contains('تعذر تأكيد إغلاق فترة العمل'));
  });

  test('expired session explains unconfirmed availability on login', () async {
    final api = _FailingAvailabilityApi(true);
    final bloc = AuthBloc(
      apiService: api,
      socketService: SocketService(),
    );
    addTearDown(bloc.close);

    bloc.add(AuthCheckRequested());
    await bloc.stream.firstWhere((state) => state is AuthAuthenticated);
    api.authenticated = false;
    bloc.add(AuthLogoutRequested());
    final result = await bloc.stream.first;
    expect(result, isA<AuthUnauthenticated>());
    expect((result as AuthUnauthenticated).warning,
        contains('لم نتأكد من إغلاق فترة العمل'));
  });
}
