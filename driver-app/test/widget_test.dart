import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/location_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Driver app can be constructed with shared services', () {
    final app = DriverApp(
      initialPrimaryColor: Colors.pink,
      apiService: ApiService(),
      socketService: SocketService(),
      locationService: LocationService(),
    );

    expect(app, isA<DriverApp>());
  });
}
