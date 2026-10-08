import 'package:driver_app/core/services/location_service.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';

void main() {
  test('available driver uses less demanding Android location settings', () {
    final available = LocationService.settingsFor(TargetPlatform.android, false)
        as AndroidSettings;
    final activeTrip = LocationService.settingsFor(TargetPlatform.android, true)
        as AndroidSettings;

    expect(available.accuracy, LocationAccuracy.medium);
    expect(available.distanceFilter, LocationService.availableDistanceFilter);
    expect(available.intervalDuration, LocationService.availableInterval);
    expect(activeTrip.accuracy, LocationAccuracy.high);
    expect(activeTrip.distanceFilter, LocationService.activeTripDistanceFilter);
    expect(activeTrip.intervalDuration, LocationService.activeTripInterval);
  });

  test('Apple location distance changes with trip state', () {
    final available =
        LocationService.settingsFor(TargetPlatform.iOS, false) as AppleSettings;
    final activeTrip =
        LocationService.settingsFor(TargetPlatform.iOS, true) as AppleSettings;
    expect(available.distanceFilter, greaterThan(activeTrip.distanceFilter));
    expect(available.accuracy, LocationAccuracy.medium);
    expect(activeTrip.accuracy, LocationAccuracy.high);
  });
}
