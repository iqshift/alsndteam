import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

class LocationService {
  static const activeTripInterval = Duration(seconds: 5);
  static const availableInterval = Duration(seconds: 20);
  static const activeTripDistanceFilter = 5;
  static const availableDistanceFilter = 30;

  StreamSubscription<Position>? _subscription;
  bool? _activeTripMode;
  int _trackingGeneration = 0;
  final _locationController = StreamController<Position>.broadcast();

  bool get isTracking => _subscription != null;
  bool? get activeTripMode => _activeTripMode;

  Stream<Position> get onLocationUpdate => _locationController.stream;

  Future<bool> checkPermission() async {
    bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) return false;

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) return false;
    }

    if (permission == LocationPermission.deniedForever) return false;

    return permission == LocationPermission.whileInUse ||
        permission == LocationPermission.always;
  }

  Future<Position?> getCurrentPosition({bool activeTrip = false}) async {
    final hasPermission = await checkPermission();
    if (!hasPermission) return null;

    return await Geolocator.getCurrentPosition(
      desiredAccuracy:
          activeTrip ? LocationAccuracy.high : LocationAccuracy.medium,
      timeLimit: const Duration(seconds: 20),
    );
  }

  Future<bool> startTracking({bool activeTrip = false}) async {
    if (isTracking && _activeTripMode == activeTrip) return true;
    final generation = ++_trackingGeneration;
    final previousMode = _activeTripMode;
    _activeTripMode = activeTrip;
    bool hasPermission;
    try {
      hasPermission = await checkPermission();
    } catch (_) {
      if (generation == _trackingGeneration) _activeTripMode = previousMode;
      rethrow;
    }
    if (generation != _trackingGeneration) return false;
    if (!hasPermission) {
      _activeTripMode = previousMode;
      return false;
    }

    await _subscription?.cancel();
    if (generation != _trackingGeneration) return false;
    _activeTripMode = activeTrip;
    _subscription = Geolocator.getPositionStream(
      locationSettings: settingsFor(defaultTargetPlatform, activeTrip),
    ).listen((position) {
      _locationController.add(position);
    }, onError: (Object error) {
      _subscription = null;
      _activeTripMode = null;
      _locationController.addError(error);
    }, cancelOnError: true);
    return true;
  }

  void stopTracking() {
    _trackingGeneration++;
    _subscription?.cancel();
    _subscription = null;
    _activeTripMode = null;
  }

  static LocationSettings settingsFor(
      TargetPlatform platform, bool activeTrip) {
    final accuracy =
        activeTrip ? LocationAccuracy.high : LocationAccuracy.medium;
    final distanceFilter =
        activeTrip ? activeTripDistanceFilter : availableDistanceFilter;
    if (platform == TargetPlatform.android) {
      return AndroidSettings(
        accuracy: accuracy,
        distanceFilter: distanceFilter,
        forceLocationManager: false,
        intervalDuration: activeTrip ? activeTripInterval : availableInterval,
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'تطبيق الكابتن يعمل في الخلفية 📍',
          notificationText:
              'تطبيق زون دليفري يتتبع الموقع لاستلام الطلبات فورياً',
          notificationIcon: AndroidResource(name: 'ic_launcher'),
          enableWakeLock: true,
        ),
      );
    }
    return AppleSettings(
      accuracy: accuracy,
      distanceFilter: distanceFilter,
      activityType: ActivityType.automotiveNavigation,
      pauseLocationUpdatesAutomatically: false,
      allowBackgroundLocationUpdates: true,
      showBackgroundLocationIndicator: true,
    );
  }

  void dispose() {
    stopTracking();
    _locationController.close();
  }
}
