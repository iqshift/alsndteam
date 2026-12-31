import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

class LocationRequestException implements Exception {
  const LocationRequestException(this.message,
      {this.openSettings = false, this.serviceDisabled = false});

  final String message;
  final bool openSettings;
  final bool serviceDisabled;

  Future<bool> openRelevantSettings() => serviceDisabled
      ? Geolocator.openLocationSettings()
      : Geolocator.openAppSettings();
}

class LocationService {
  static Future<bool> hasLocationPermission() async {
    final permission = await Geolocator.checkPermission();
    return permission == LocationPermission.whileInUse ||
        permission == LocationPermission.always;
  }

  static Future<Position> getCurrentPosition(
      {bool requestPermission = true}) async {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied && requestPermission) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.deniedForever) {
      throw const LocationRequestException(
        'فعّل إذن الموقع أثناء استخدام التطبيق من الإعدادات ثم أعد المحاولة.',
        openSettings: true,
      );
    }
    if (permission != LocationPermission.whileInUse &&
        permission != LocationPermission.always) {
      throw const LocationRequestException(
          'تعذر التحديد التلقائي دون إذن الموقع. يمكنك اختيار الموقع يدوياً.');
    }

    if (!await Geolocator.isLocationServiceEnabled()) {
      throw LocationRequestException(
        !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS
            ? 'شغّل خدمات الموقع من إعدادات iPhone ← الخصوصية والأمان ← خدمات الموقع، ثم ارجع للتطبيق.'
            : 'إذن التطبيق مسموح، لكن موقع الجهاز مغلق. شغّل الموقع من إعدادات الجهاز ثم أعد المحاولة.',
        serviceDisabled: true,
        openSettings: true,
      );
    }

    try {
      return await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 30),
      );
    } on TimeoutException {
      throw const LocationRequestException(
        'تعذر تحديد الموقع في الوقت المحدد. انتقل إلى مكان بإشارة أفضل وأعد المحاولة.',
      );
    } on LocationServiceDisabledException {
      throw const LocationRequestException(
        'موقع الجهاز مغلق. شغّله من إعدادات الجهاز ثم أعد المحاولة.',
        serviceDisabled: true,
        openSettings: true,
      );
    }
  }
}
