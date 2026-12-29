import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pos_app/core/services/api_service.dart';
import 'package:pos_app/main.dart';

void main() {
  test('POS app can be constructed with shared services', () {
    final app = PosApp(
      initialPrimaryColor: Colors.pink,
      apiService: ApiService(),
    );

    expect(app, isA<PosApp>());
  });
}
