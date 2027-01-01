import 'dart:async';
import 'dart:convert';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'api_service.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:flutter/services.dart';

// Background message handler
@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp();
  if (kDebugMode) {
    print("Background message received: ${message.messageId}");
  }

  final isNewOrder = message.data['type'] == 'new_order';
  if (isNewOrder && message.notification == null) {
    await NotificationService.showIncomingOrderNotification(message);
  }
}

class NotificationService {
  final ApiService _apiService;
  FirebaseMessaging get _fcm => FirebaseMessaging.instance;
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();
  static bool _initialized = false;
  static StreamSubscription<String>? _tokenRefreshSub;

  static final _notificationController =
      StreamController<RemoteMessage>.broadcast();
  static Stream<RemoteMessage> get onNotificationReceived =>
      _notificationController.stream;

  static final _notificationTapController =
      StreamController<Map<String, dynamic>>.broadcast();
  static Stream<Map<String, dynamic>> get onNotificationTapped =>
      _notificationTapController.stream;

  static Map<String, dynamic>? _pendingInitialTapData;
  static const String _openOrderActionId = 'open_order';

  // قناة FCM المحلية باسم ثابت لضمان الاتساق مع السيرفر
  static const _channel = AndroidNotificationChannel(
    'alsnd_channel',
    'إشعارات زون كابتن',
    description: 'قناة إشعارات طلبات التوصيل الفوري - أولوية قصوى.',
    importance: Importance.max, // ← رُقِّيَت من high إلى max لاختراق Doze Mode
    playSound: true,
    enableVibration: true,
    enableLights: true,
  );

  static const _newOrderChannel = AndroidNotificationChannel(
    'driver_new_order_alarm_channel',
    'تنبيه الطلبات الجديدة',
    description:
        'قناة تنبيه عالية الأولوية للطلبات الجديدة بصوت مخصص أثناء فترة العمل.',
    importance: Importance.max,
    playSound: true,
    sound: RawResourceAndroidNotificationSound('new_order_alarm'),
    enableVibration: true,
    enableLights: true,
  );

  NotificationService(this._apiService);

  static Map<String, dynamic>? takeInitialNotificationTap() {
    final data = _pendingInitialTapData;
    _pendingInitialTapData = null;
    return data;
  }

  static Future<bool> requestPermissionExplicitly() async {
    try {
      final status = await Permission.notification.request();
      if (status.isPermanentlyDenied) {
        openAppSettings();
      }
      return status.isGranted;
    } catch (e) {
      if (kDebugMode) print('Permission error: $e');
      return false;
    }
  }

  /// التحقق مما إذا كان التطبيق مستثنى بالفعل من تحسينات البطارية
  static Future<bool> isBatteryOptimizationIgnored() async {
    if (defaultTargetPlatform != TargetPlatform.android) return true;
    try {
      const channel = MethodChannel('flutter/battery_optimization');
      final ignored =
          await channel.invokeMethod<bool>('isIgnoringBatteryOptimizations');
      return ignored ?? false;
    } catch (_) {
      return false;
    }
  }

  /// طلب استثناء تحسين البطارية تلقائياً لضمان عمل FCM 24/7
  static Future<void> requestBatteryOptimizationExemption() async {
    if (defaultTargetPlatform != TargetPlatform.android) return;
    try {
      const channel = MethodChannel('flutter/battery_optimization');
      await channel.invokeMethod('requestIgnoreBatteryOptimizations');
    } catch (_) {
      // يتم تجاهل الخطأ — الاستثناء يحتاج فقط نيّة النظام
    }
  }

  static Future<void> requestDeliveryRuntimePermissions(
      {bool includeBattery = false}) async {
    await requestPermissionExplicitly();
    if (includeBattery) {
      await requestBatteryOptimizationExemption();
    }

    try {
      final androidPlatform = FlutterLocalNotificationsPlugin()
          .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>();
      await androidPlatform?.requestNotificationsPermission();
      await androidPlatform?.requestFullScreenIntentPermission();
    } catch (e) {
      if (kDebugMode) {
        print('Delivery notification permission request skipped: $e');
      }
    }
  }

  static int _notificationIdFor(RemoteMessage message) {
    final rawId = message.data['orderId'] ??
        message.data['id'] ??
        message.messageId ??
        DateTime.now().millisecondsSinceEpoch.toString();
    return rawId.toString().hashCode & 0x7fffffff;
  }

  static String _payloadFor(RemoteMessage message) {
    return jsonEncode(<String, dynamic>{
      ...message.data,
      'type': message.data['type'] ?? 'new_order',
      'messageId': message.messageId,
    });
  }

  static void _handleNotificationResponse(NotificationResponse response) {
    final payload = response.payload;
    if (payload == null || payload.isEmpty) return;

    try {
      final decoded = jsonDecode(payload);
      if (decoded is Map) {
        final data = Map<String, dynamic>.from(decoded);
        data['notificationActionId'] = response.actionId;
        _pendingInitialTapData = data;
        _notificationTapController.add(data);
      }
    } catch (e) {
      if (kDebugMode) {
        print('Failed to parse notification payload: $e');
      }
    }
  }

  static Future<void> showIncomingOrderNotification(
    RemoteMessage message, {
    FlutterLocalNotificationsPlugin? plugin,
  }) async {
    final localNotifications = plugin ?? FlutterLocalNotificationsPlugin();
    const initializationSettings = InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      iOS: DarwinInitializationSettings(),
    );
    await localNotifications.initialize(
      initializationSettings,
      onDidReceiveNotificationResponse: _handleNotificationResponse,
    );

    final androidPlatform =
        localNotifications.resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();
    await androidPlatform?.createNotificationChannel(_channel);
    await androidPlatform?.createNotificationChannel(_newOrderChannel);

    final notification = message.notification;
    final title = notification?.title ?? 'طلب توصيل جديد';
    final body =
        notification?.body ?? 'لديك طلب جديد بانتظار القبول أو التخطي.';
    final decisionSeconds =
        int.tryParse(message.data['decisionDuration']?.toString() ?? '') ?? 30;

    await localNotifications.show(
      _notificationIdFor(message),
      title,
      body,
      NotificationDetails(
        android: AndroidNotificationDetails(
          _newOrderChannel.id,
          _newOrderChannel.name,
          channelDescription: _newOrderChannel.description,
          icon: '@mipmap/ic_launcher',
          importance: Importance.max,
          priority: Priority.max,
          playSound: true,
          sound: const RawResourceAndroidNotificationSound('new_order_alarm'),
          enableVibration: true,
          fullScreenIntent: true,
          visibility: NotificationVisibility.public,
          category: AndroidNotificationCategory.alarm,
          timeoutAfter: decisionSeconds * 1000,
          actions: const <AndroidNotificationAction>[
            AndroidNotificationAction(
              _openOrderActionId,
              'فتح الطلب',
              showsUserInterface: true,
              cancelNotification: true,
            ),
          ],
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentSound: true,
          presentBadge: true,
        ),
      ),
      payload: _payloadFor(message),
    );
  }

  Future<bool> init({String? userId}) async {
    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp().timeout(const Duration(seconds: 10));
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Firebase unavailable: $e');
      return false;
    }
    try {
      await requestPermissionExplicitly();
      await _fcm.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        criticalAlert: false,
      );
    } catch (e) {
      if (kDebugMode) print('FCM permission error: $e');
    }

    if (_initialized) {
      if (userId != null) {
        return syncToken(userId: userId);
      }
      return true;
    }

    try {
      // 1. Initialise Background Handler
      FirebaseMessaging.onBackgroundMessage(
          _firebaseMessagingBackgroundHandler);

      // 2. Configure Local Notifications & Notification Channel بأولوية MAX
      const AndroidInitializationSettings initializationSettingsAndroid =
          AndroidInitializationSettings('@mipmap/ic_launcher');
      const InitializationSettings initializationSettings =
          InitializationSettings(
        android: initializationSettingsAndroid,
        iOS: DarwinInitializationSettings(),
      );
      await _localNotifications.initialize(
        initializationSettings,
        onDidReceiveNotificationResponse: _handleNotificationResponse,
      );

      final AndroidFlutterLocalNotificationsPlugin? androidPlatform =
          _localNotifications.resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>();
      if (androidPlatform != null) {
        await androidPlatform.createNotificationChannel(_channel);
        await androidPlatform.createNotificationChannel(_newOrderChannel);
        await androidPlatform.requestNotificationsPermission();
        await androidPlatform.requestFullScreenIntentPermission();
      }

      // Set foreground presentation options for iOS
      await _fcm.setForegroundNotificationPresentationOptions(
        alert: true,
        badge: true,
        sound: true,
      );

      // 3. Handle Foreground Messages - عرض الإشعار وبث الحدث فورياً للواجهة
      FirebaseMessaging.onMessage.listen((RemoteMessage message) {
        if (kDebugMode) {
          print('Foreground message received: ${message.notification?.title}');
        }

        _notificationController.add(message);

        final isNewOrder = message.data['type'] == 'new_order';
        if (isNewOrder) {
          showIncomingOrderNotification(message, plugin: _localNotifications);
        } else if (message.notification != null) {
          final notification = message.notification!;
          _localNotifications.show(
            notification.hashCode,
            notification.title,
            notification.body,
            NotificationDetails(
              android: AndroidNotificationDetails(
                _channel.id,
                _channel.name,
                channelDescription: _channel.description,
                icon: '@mipmap/ic_launcher',
                importance: Importance.max,
                priority: Priority.max,
                playSound: true,
                enableVibration: true,
                visibility: NotificationVisibility.public,
              ),
            ),
            payload: _payloadFor(message),
          );
        }
      });

      // 4. Handle Notification click when app is opened from terminated state
      FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
        if (kDebugMode) {
          print('App opened from notification: ${message.data}');
        }
        _notificationController.add(message);
        _pendingInitialTapData = Map<String, dynamic>.from(message.data);
        _notificationTapController.add(Map<String, dynamic>.from(message.data));
      });

      final initialMessage = await _fcm.getInitialMessage();
      if (initialMessage != null) {
        _pendingInitialTapData = Map<String, dynamic>.from(initialMessage.data);
      }

      final launchDetails =
          await _localNotifications.getNotificationAppLaunchDetails();
      final response = launchDetails?.notificationResponse;
      if (launchDetails?.didNotificationLaunchApp == true && response != null) {
        _handleNotificationResponse(response);
      }

      // 5. Get and upload FCM Token if authenticated
      final tokenReady = await syncToken(userId: userId);

      // 6. Monitor Token refresh
      await _tokenRefreshSub?.cancel();
      _tokenRefreshSub = _fcm.onTokenRefresh.listen((newToken) async {
        await _uploadToken(newToken);
      });

      _initialized = true;
      return tokenReady;
    } catch (e) {
      if (kDebugMode) {
        print('Failed to initialize NotificationService: $e');
      }
      return false;
    }
  }

  Future<void> unregisterCurrentDevice() async {
    try {
      if (Firebase.apps.isEmpty) return;
      final token = await _fcm.getToken();
      if (token != null) await _apiService.unregisterFcmToken(token);
      await _fcm.deleteToken();
      await _localNotifications.cancelAll();
    } catch (e) {
      if (kDebugMode) debugPrint('Notification cleanup unavailable: $e');
    }
  }

  Future<bool> syncToken({String? userId}) async {
    try {
      final token = await _fcm.getToken();
      if (token != null) {
        if (kDebugMode) {
          final preview = token.length > 20 ? token.substring(0, 20) : token;
          print('FCM Token obtained: $preview...');
        }
        return _uploadToken(token, userId: userId);
      }
    } catch (e) {
      if (kDebugMode) print('Error getting FCM Token: $e');
      try {
        final token = await _fcm.getToken();
        if (token != null) return _uploadToken(token, userId: userId);
      } catch (_) {}
    }
    return false;
  }

  Future<bool> _uploadToken(String token, {String? userId}) async {
    if (!_apiService.isAuthenticated) return false;
    try {
      String? targetId = userId;
      if (targetId == null || targetId.isEmpty) {
        final user = await _apiService.getCachedUser();
        targetId = user?['id']?.toString();
      }
      if (targetId != null && targetId.isNotEmpty) {
        await _apiService.registerFcmToken(targetId, token);
        if (kDebugMode) print('FCM Token registered for user: $targetId');
        return true;
      } else {
        if (kDebugMode) print('FCM Token upload skipped: no userId');
      }
    } catch (e) {
      if (kDebugMode) print('Failed to upload FCM Token: $e');
    }
    return false;
  }
}
