import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:restaurant_app/core/services/location_service.dart';

class FakeLocationPlatform extends GeolocatorPlatform {
  bool enabled = true;
  LocationPermission permission = LocationPermission.denied;
  LocationPermission requested = LocationPermission.whileInUse;
  int requests = 0;
  int reads = 0;
  bool timeout = false;
  LocationSettings? settings;

  @override
  Future<bool> isLocationServiceEnabled() async => enabled;

  @override
  Future<LocationPermission> checkPermission() async => permission;

  @override
  Future<LocationPermission> requestPermission() async {
    requests++;
    return requested;
  }

  @override
  Future<Position> getCurrentPosition(
      {LocationSettings? locationSettings}) async {
    reads++;
    settings = locationSettings;
    if (timeout) throw TimeoutException('GPS timeout');
    return Position(
      latitude: 33.3152,
      longitude: 44.3661,
      timestamp: DateTime(2026),
      accuracy: 5,
      altitude: 0,
      altitudeAccuracy: 0,
      heading: 0,
      headingAccuracy: 0,
      speed: 0,
      speedAccuracy: 0,
    );
  }
}

void main() {
  late GeolocatorPlatform original;
  late FakeLocationPlatform platform;
  setUp(() {
    original = GeolocatorPlatform.instance;
    platform = FakeLocationPlatform();
    GeolocatorPlatform.instance = platform;
  });
  tearDown(() => GeolocatorPlatform.instance = original);

  test('requests permission before reading fresh coordinates', () async {
    final position = await LocationService.getCurrentPosition();
    expect(platform.requests, 1);
    expect(position.latitude, 33.3152);
    expect(position.longitude, 44.3661);
    expect(platform.settings?.timeLimit, const Duration(seconds: 30));
  });

  test('does not request permission again when already granted', () async {
    platform.permission = LocationPermission.whileInUse;
    await LocationService.getCurrentPosition();
    expect(platform.requests, 0);
    expect(platform.reads, 1);
  });

  test('disabled services stop acquisition and offer settings', () async {
    platform.enabled = false;
    await expectLater(
        LocationService.getCurrentPosition(),
        throwsA(
          isA<LocationRequestException>()
              .having((e) => e.openSettings, 'settings', true),
        ));
    expect(platform.requests, 1);
    expect(platform.reads, 0);
  });

  test('permanent refusal offers settings without another prompt', () async {
    platform.permission = LocationPermission.deniedForever;
    await expectLater(
        LocationService.getCurrentPosition(),
        throwsA(
          isA<LocationRequestException>()
              .having((e) => e.openSettings, 'settings', true),
        ));
    expect(platform.requests, 0);
    expect(platform.reads, 0);
  });

  test('refused permission never reads coordinates', () async {
    platform.requested = LocationPermission.denied;
    await expectLater(LocationService.getCurrentPosition(),
        throwsA(isA<LocationRequestException>()));
    expect(platform.reads, 0);
  });

  test('GPS timeout becomes an actionable error', () async {
    platform.timeout = true;
    await expectLater(
        LocationService.getCurrentPosition(),
        throwsA(
          isA<LocationRequestException>()
              .having((e) => e.message, 'message', contains('الوقت المحدد')),
        ));
  });
  test('returning from settings never requests permission again', () async {
    platform.permission = LocationPermission.denied;
    await expectLater(
      LocationService.getCurrentPosition(requestPermission: false),
      throwsA(isA<LocationRequestException>()),
    );
    expect(platform.requests, 0);
    expect(platform.reads, 0);
  });
}
