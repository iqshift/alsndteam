import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/notification_service.dart';

class FakeSettings implements NotificationSettings {
  FakeSettings(this.authorizationStatus);
  @override
  final AuthorizationStatus authorizationStatus;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class FakeMessaging implements FirebaseMessaging {
  AuthorizationStatus status = AuthorizationStatus.denied;
  int permissionRequests = 0;
  @override
  Future<NotificationSettings> getNotificationSettings() async =>
      FakeSettings(status);
  @override
  Future<NotificationSettings> requestPermission(
      {bool alert = true,
      bool announcement = false,
      bool badge = true,
      bool carPlay = false,
      bool criticalAlert = false,
      bool provisional = false,
      bool sound = true,
      bool providesAppNotificationSettings = false}) async {
    permissionRequests++;
    return FakeSettings(AuthorizationStatus.authorized);
  }

  final calls = <String>[];
  String? token = 'test-fcm-token';
  int apnsAttempts = 0;
  int readyAfter = 0;

  @override
  Future<String?> getAPNSToken() async {
    calls.add('apns');
    return apnsAttempts++ >= readyAfter ? 'test-apns-token' : null;
  }

  @override
  Future<String?> getToken({String? vapidKey}) async {
    calls.add('fcm');
    return token;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class FakeApi extends ApiService {
  @override
  Future<void> finishPendingNotificationDeletion() async {}
  bool authenticated = true;
  final uploads = <List<String>>[];

  @override
  bool get isAuthenticated => authenticated;

  @override
  Future<void> registerFcmToken(String userId, String token) async {
    uploads.add([userId, token]);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late FakeMessaging messaging;
  late FakeApi api;
  late NotificationService service;

  setUp(() {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    messaging = FakeMessaging();
    api = FakeApi();
    service = NotificationService(
      api,
      messaging: messaging,
      apnsRetryDelay: Duration.zero,
    );
  });
  tearDown(() => debugDefaultTargetPlatformOverride = null);

  test('notification payload opens only in an active session', () {
    final opened = <Map<String, dynamic>>[];
    service = NotificationService(api,
        messaging: messaging, onNotificationOpened: opened.add);
    service.handlePayload('{"orderNumber":"42"}');
    expect(opened.single['orderNumber'], '42');
    service.handlePayload('invalid');
    api.authenticated = false;
    service.handlePayload('{"orderNumber":"43"}');
    expect(opened, hasLength(1));
    api.authenticated = true;
    service.dispose();
    service.handlePayload('{"orderNumber":"44"}');
    expect(opened, hasLength(1));
  });

  test('iOS gets APNs token before sending FCM token to server', () async {
    await service.syncToken(userId: 'restaurant-1');
    expect(messaging.calls, ['apns', 'fcm']);
    expect(api.uploads, [
      ['restaurant-1', 'test-fcm-token']
    ]);
  });

  test('delayed APNs registration is retried before FCM', () async {
    messaging.readyAfter = 1;
    await service.syncToken(userId: 'restaurant-1');
    expect(messaging.calls, ['apns', 'apns', 'fcm']);
    expect(api.uploads, hasLength(1));
  });

  test('missing FCM token is never sent to server', () async {
    messaging.token = null;
    await service.syncToken(userId: 'restaurant-1');
    expect(api.uploads, isEmpty);
  });

  test('missing APNs token never requests or uploads an FCM token', () async {
    messaging.readyAfter = 99;
    await service.syncToken(userId: 'restaurant-1');
    expect(messaging.calls, ['apns', 'apns', 'apns', 'apns', 'apns']);
    expect(api.uploads, isEmpty);
    expect(
      service.registrationState,
      NotificationRegistrationState.waitingForApns,
    );
  });

  test('logged-out device does not register a token for a restaurant',
      () async {
    api.authenticated = false;
    await service.syncToken(userId: 'restaurant-1');
    expect(api.uploads, isEmpty);
  });

  test('Android token registration does not wait for APNs', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    await service.syncToken(userId: 'restaurant-1');
    expect(messaging.calls, ['fcm']);
    expect(api.uploads, hasLength(1));
  });
  test('iOS refusal is respected without a second permission request',
      () async {
    await NotificationService.permissionSettings(messaging);
    expect(messaging.permissionRequests, 0);
  });
  test('iOS first request displays the permission prompt', () async {
    messaging.status = AuthorizationStatus.notDetermined;
    await NotificationService.permissionSettings(messaging);
    expect(messaging.permissionRequests, 1);
  });
}
