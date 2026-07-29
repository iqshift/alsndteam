import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'api_service.dart';
import 'package:permission_handler/permission_handler.dart';

// Background message handler
@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp();
  if (kDebugMode) {
    print("Background message received: ${message.messageId}");
  }
}

class NotificationService {
  final ApiService _apiService;
  final FirebaseMessaging _fcm = FirebaseMessaging.instance;
  final FlutterLocalNotificationsPlugin _localNotifications = FlutterLocalNotificationsPlugin();
  bool _initialized = false;

  NotificationService(this._apiService);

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

  Future<void> init({String? userId}) async {
    try {
      await requestPermissionExplicitly();
      await _fcm.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
    } catch (e) {
      if (kDebugMode) print('FCM permission error: $e');
    }

    if (_initialized) {
      if (userId != null) {
        await syncToken(userId: userId);
      }
      return;
    }

    try {
      // 1. Initialise Background Handler
      FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);

      // 2. Configure Local Notifications & Notification Channel
      const AndroidInitializationSettings initializationSettingsAndroid =
          AndroidInitializationSettings('@mipmap/ic_launcher');
      const InitializationSettings initializationSettings = InitializationSettings(
        android: initializationSettingsAndroid,
      );
      await _localNotifications.initialize(initializationSettings);

      const AndroidNotificationChannel channel = AndroidNotificationChannel(
        'alsnd_channel', 
        'إشعارات تيم السند', 
        description: 'قناة إشعارات منصة السند للتوصيل.', 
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

      // 3. Handle Foreground Messages
      FirebaseMessaging.onMessage.listen((RemoteMessage message) {
        if (kDebugMode) {
          print('Foreground message received: ${message.notification?.title}');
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
          );
        }
      });

      // 4. Handle Notification click when app is opened from terminated state
      FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
        if (kDebugMode) {
          print('App opened from notification: ${message.data}');
        }
      });

      // 5. Get and upload FCM Token if authenticated
      await syncToken(userId: userId);

      // 6. Monitor Token refresh
      _fcm.onTokenRefresh.listen((newToken) async {
        await _uploadToken(newToken, userId: userId);
      });

      _initialized = true;
    } catch (e) {
      if (kDebugMode) {
        print('Failed to initialize NotificationService: $e');
      }
    }
  }

  Future<void> syncToken({String? userId}) async {
    try {
      await _fcm.deleteToken();
      final token = await _fcm.getToken();
      if (token != null) {
        if (kDebugMode) print('New FCM Token obtained: ${token.substring(0, 20)}...');
        await _uploadToken(token, userId: userId);
      }
    } catch (e) {
      if (kDebugMode) print('Error getting FCM Token: $e');
      try {
        final token = await _fcm.getToken();
        if (token != null) await _uploadToken(token, userId: userId);
      } catch (_) {}
    }
  }

  Future<void> _uploadToken(String token, {String? userId}) async {
    if (!_apiService.isAuthenticated) return;
    try {
      String? targetId = userId;
      if (targetId == null || targetId.isEmpty) {
        final user = await _apiService.getCachedUser();
        targetId = user?['id']?.toString();
      }
      if (targetId != null && targetId.isNotEmpty) {
        await _apiService.registerFcmToken(targetId, token);
        if (kDebugMode) print('FCM Token registered for user: $targetId');
      } else {
        if (kDebugMode) print('FCM Token upload skipped: no userId');
      }
    } catch (e) {
      if (kDebugMode) print('Failed to upload FCM Token: $e');
    }
  }
}
