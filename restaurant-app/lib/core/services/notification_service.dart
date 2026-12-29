import 'dart:async';
import 'dart:convert';
import 'dart:developer' as developer;
import 'package:flutter/widgets.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'api_service.dart';

bool _backgroundHandlerRegistered = false;

/// Initializes Firebase and installs the background handler before the UI starts.
/// It is safe to call this again after a transient startup failure.
Future<bool> initializeNotificationFirebase() async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
    if (!_backgroundHandlerRegistered) {
      FirebaseMessaging.onBackgroundMessage(
        firebaseMessagingBackgroundHandler,
      );
      _backgroundHandlerRegistered = true;
    }
    return true;
  } catch (error, stackTrace) {
    developer.log(
      'Firebase initialization failed',
      name: 'restaurant.notifications',
      error: error,
      stackTrace: stackTrace,
    );
    return false;
  }
}

// This must stay top-level so iOS can invoke it in a background isolate.
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  if (Firebase.apps.isEmpty) {
    await Firebase.initializeApp();
  }
  if (kDebugMode) {
    debugPrint("Background message received: ${message.messageId}");
  }
}

enum NotificationRegistrationState {
  idle,
  waitingForPermission,
  permissionDenied,
  waitingForApns,
  waitingForFcm,
  uploading,
  registered,
  failed,
}

class NotificationService with WidgetsBindingObserver {
  final List<StreamSubscription<dynamic>> _subscriptions = [];
  bool _disposed = false;
  bool _tokenSyncInProgress = false;
  Timer? _tokenRetryTimer;
  int _tokenRetryAttempt = 0;
  String? _lastUserId;

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _initialized && !_disposed) {
      syncToken();
    }
  }

  void dispose() {
    _disposed = true;
    _tokenRetryTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _subscriptions.clear();
  }

  static Future<NotificationSettings> permissionSettings(
      FirebaseMessaging messaging) async {
    final settings = await messaging.getNotificationSettings();
    if (!kIsWeb &&
        defaultTargetPlatform == TargetPlatform.iOS &&
        settings.authorizationStatus != AuthorizationStatus.notDetermined) {
      return settings;
    }
    return messaging.requestPermission(alert: true, badge: true, sound: true);
  }

  final ApiService _apiService;
  final FirebaseMessaging _fcm;
  final FlutterLocalNotificationsPlugin _localNotifications;
  final Duration _apnsRetryDelay;
  final int _apnsLookupAttempts;
  bool _initialized = false;
  bool get initialized => _initialized;
  NotificationRegistrationState _registrationState =
      NotificationRegistrationState.idle;
  NotificationRegistrationState get registrationState => _registrationState;
  final void Function(Map<String, dynamic>)? onNotificationOpened;

  NotificationService(
    this._apiService, {
    this.onNotificationOpened,
    FirebaseMessaging? messaging,
    FlutterLocalNotificationsPlugin? localNotifications,
    Duration apnsRetryDelay = const Duration(seconds: 1),
    int apnsLookupAttempts = 5,
  })  : _fcm = messaging ?? FirebaseMessaging.instance,
        _localNotifications =
            localNotifications ?? FlutterLocalNotificationsPlugin(),
        _apnsRetryDelay = apnsRetryDelay,
        _apnsLookupAttempts = apnsLookupAttempts;

  static Future<bool> requestPermissionExplicitly() async {
    try {
      final settings = await permissionSettings(FirebaseMessaging.instance);
      return settings.authorizationStatus == AuthorizationStatus.authorized ||
          settings.authorizationStatus == AuthorizationStatus.provisional;
    } catch (e) {
      if (kDebugMode) debugPrint('Permission error: $e');
      return false;
    }
  }

  Future<void> init({String? userId}) async {
    if (_disposed) return;
    if (_initialized) {
      await syncToken(userId: userId);
      return;
    }

    if (!await initializeNotificationFirebase()) {
      _registrationState = NotificationRegistrationState.failed;
      return;
    }

    try {
      await _fcm.setAutoInitEnabled(true);
      _registrationState = NotificationRegistrationState.waitingForPermission;
      final settings = await permissionSettings(_fcm);
      if (settings.authorizationStatus == AuthorizationStatus.denied) {
        _registrationState = NotificationRegistrationState.permissionDenied;
      }
    } catch (error, stackTrace) {
      _logFailure('Notification permission check failed', error, stackTrace);
    }

    try {
      // Configure Local Notifications & Notification Channel
      const AndroidInitializationSettings initializationSettingsAndroid =
          AndroidInitializationSettings('@mipmap/ic_launcher');
      const InitializationSettings initializationSettings =
          InitializationSettings(
        android: initializationSettingsAndroid,
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      );
      await _localNotifications.initialize(initializationSettings,
          onDidReceiveNotificationResponse: (response) {
        handlePayload(response.payload);
      });

      const AndroidNotificationChannel channel = AndroidNotificationChannel(
        'alsnd_channel',
        'إشعارات زون دليفري',
        description: 'قناة إشعارات منصة زون دليفري للتوصيل.',
        importance: Importance.high,
        playSound: true,
      );

      final AndroidFlutterLocalNotificationsPlugin? androidPlatform =
          _localNotifications.resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>();
      if (androidPlatform != null) {
        await androidPlatform.createNotificationChannel(channel);
      }

      // Set foreground presentation options for iOS
      await _fcm.setForegroundNotificationPresentationOptions(
        alert: true,
        badge: true,
        sound: true,
      );

      if (_disposed) return;
      // 3. Handle Foreground Messages
      _subscriptions
          .add(FirebaseMessaging.onMessage.listen((RemoteMessage message) {
        if (kDebugMode) {
          debugPrint(
              'Foreground message received: ${message.notification?.title}');
        }

        final RemoteNotification? notification = message.notification;
        final AndroidNotification? android = message.notification?.android;

        if (notification != null && android != null) {
          _localNotifications.show(
            notification.hashCode,
            notification.title,
            notification.body,
            NotificationDetails(
              android: AndroidNotificationDetails(
                channel.id,
                channel.name,
                channelDescription: channel.description,
                icon: '@mipmap/ic_launcher',
                importance: Importance.max,
                priority: Priority.high,
                playSound: true,
              ),
            ),
            payload: jsonEncode(message.data),
          );
        }
      }));

      _subscriptions.add(FirebaseMessaging.onMessageOpenedApp
          .listen((message) => _openNotification(message.data)));

      // Listen before fetching: APNs/FCM registration can finish asynchronously.
      _subscriptions.add(_fcm.onTokenRefresh.listen((newToken) async {
        _cancelTokenRetry();
        await _uploadToken(newToken);
      }, onError: (Object error) {
        _logFailure('FCM token refresh failed', error);
        _scheduleTokenRetry();
      }));

      WidgetsBinding.instance.addObserver(this);
      _initialized = true;
      final initialMessage = await _fcm.getInitialMessage();
      if (initialMessage != null) _openNotification(initialMessage.data);
      final launch =
          await _localNotifications.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true) {
        handlePayload(launch?.notificationResponse?.payload);
      }
      await syncToken(userId: userId);
    } catch (error, stackTrace) {
      _registrationState = NotificationRegistrationState.failed;
      _logFailure(
        'Failed to initialize NotificationService',
        error,
        stackTrace,
      );
    }
  }

  void handlePayload(String? payload) {
    if (payload == null) return;
    try {
      final data = jsonDecode(payload);
      if (data is Map<String, dynamic>) _openNotification(data);
    } on FormatException {
      // Ignore old or malformed local notification payloads.
    }
  }

  void _openNotification(Map<String, dynamic> data) {
    if (_disposed || !_apiService.isAuthenticated || _apiService.isLoggingOut) {
      return;
    }
    onNotificationOpened?.call(data);
  }

  Future<void> syncToken({String? userId}) async {
    if (_disposed || _apiService.isLoggingOut) return;
    if (userId != null && userId.isNotEmpty) _lastUserId = userId;
    if (_tokenSyncInProgress) return;
    _tokenSyncInProgress = true;
    try {
      await _apiService.finishPendingNotificationDeletion();
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.iOS) {
        // iOS must finish APNs registration before requesting an FCM token.
        _registrationState = NotificationRegistrationState.waitingForApns;
        String? apnsToken;
        for (var attempt = 0; attempt < _apnsLookupAttempts; attempt++) {
          if (_disposed) return;
          apnsToken = await _fcm.getAPNSToken();
          if (apnsToken != null) break;
          if (attempt + 1 < _apnsLookupAttempts) {
            await Future<void>.delayed(_apnsRetryDelay);
          }
        }
        if (apnsToken == null) {
          _logFailure('APNs token is not available yet');
          _scheduleTokenRetry(userId: userId);
          return;
        }
      }
      if (_disposed) return;
      _registrationState = NotificationRegistrationState.waitingForFcm;
      final token = await _fcm.getToken();
      if (token != null) {
        if (kDebugMode) {
          final previewLength = token.length < 20 ? token.length : 20;
          debugPrint(
              'FCM Token obtained: ${token.substring(0, previewLength)}...');
        }
        await _uploadToken(token, userId: userId);
      } else {
        _logFailure('FCM token is not available yet');
        _scheduleTokenRetry(userId: userId);
      }
    } catch (error, stackTrace) {
      _registrationState = NotificationRegistrationState.failed;
      _logFailure('Error getting FCM token', error, stackTrace);
      _scheduleTokenRetry(userId: userId);
    } finally {
      _tokenSyncInProgress = false;
    }
  }

  Future<void> _uploadToken(String token, {String? userId}) async {
    if (_disposed || !_apiService.isAuthenticated || _apiService.isLoggingOut) {
      return;
    }
    try {
      _registrationState = NotificationRegistrationState.uploading;
      String? targetId = userId;
      if (targetId == null || targetId.isEmpty) {
        final user = await _apiService.getCachedUser();
        targetId = user?['id']?.toString();
      }
      if (_disposed || _apiService.isLoggingOut) return;
      if (targetId != null && targetId.isNotEmpty) {
        await _apiService.registerFcmToken(targetId, token);
        _registrationState = NotificationRegistrationState.registered;
        _cancelTokenRetry();
        if (kDebugMode) debugPrint('FCM Token registered for user: $targetId');
      } else {
        if (kDebugMode) debugPrint('FCM Token upload skipped: no userId');
      }
    } catch (error, stackTrace) {
      _registrationState = NotificationRegistrationState.failed;
      _logFailure('Failed to upload FCM token', error, stackTrace);
      _scheduleTokenRetry(userId: userId);
    }
  }

  void _scheduleTokenRetry({String? userId}) {
    if (_disposed || !_initialized || !_apiService.isAuthenticated) return;
    if (userId != null && userId.isNotEmpty) _lastUserId = userId;
    if (_tokenRetryTimer?.isActive == true) return;
    const delays = <Duration>[
      Duration(seconds: 5),
      Duration(seconds: 15),
      Duration(seconds: 30),
      Duration(minutes: 1),
    ];
    final index = _tokenRetryAttempt.clamp(0, delays.length - 1);
    _tokenRetryAttempt++;
    _tokenRetryTimer = Timer(delays[index], () {
      _tokenRetryTimer = null;
      if (!_disposed) syncToken(userId: _lastUserId);
    });
  }

  void _cancelTokenRetry() {
    _tokenRetryTimer?.cancel();
    _tokenRetryTimer = null;
    _tokenRetryAttempt = 0;
  }

  void _logFailure(
    String message, [
    Object? error,
    StackTrace? stackTrace,
  ]) {
    developer.log(
      message,
      name: 'restaurant.notifications',
      error: error,
      stackTrace: stackTrace,
    );
  }
}
