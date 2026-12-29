import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/socket_service.dart';
import 'package:restaurant_app/main.dart';

void main() {
  test('Restaurant app can be constructed with shared services', () {
    final app = RestaurantApp(
      initialPrimaryColor: const Color(0xFFD81B60),
      apiService: ApiService(),
      socketService: SocketService(),
    );

    expect(app, isA<RestaurantApp>());
  });
}
