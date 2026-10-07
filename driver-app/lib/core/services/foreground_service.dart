import 'dart:io';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';

/// Stops the obsolete helper service when upgrading from an older version.
/// LocationService owns the real foreground location stream and its notification.
class DriverForegroundService {
  static Future<void> stop() async {
    if (!Platform.isAndroid) return;
    try {
      await FlutterForegroundTask.stopService();
    } catch (_) {}
  }
}
