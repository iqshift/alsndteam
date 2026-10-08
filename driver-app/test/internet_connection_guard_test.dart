import 'dart:async';

import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/core/widgets/internet_connection_guard.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('offline dialog stays until retry confirms connection',
      (tester) async {
    final changes = StreamController<bool>.broadcast();
    var reachable = false;
    var recovered = 0;
    final navigatorKey = GlobalKey<NavigatorState>();

    await tester.pumpWidget(
      BlocProvider(
        create: (_) => OrderBloc(
          apiService: ApiService(),
          socketService: SocketService(),
        ),
        child: MaterialApp(
          navigatorKey: navigatorKey,
          builder: (_, child) => InternetConnectionGuard(
            navigatorKey: navigatorKey,
            connectionChanges: changes.stream,
            checkTransport: () async => reachable,
            verifyConnection: () async => reachable,
            onRecovered: () => recovered++,
            child: child!,
          ),
          home: const Scaffold(body: Text('المحتوى')),
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.text('لا يوجد اتصال بالإنترنت'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.text('لا يوجد اتصال بالإنترنت'), findsOneWidget);

    await tester.tap(find.text('إعادة المحاولة'));
    await tester.pump();
    expect(find.text('لا يوجد اتصال بالإنترنت'), findsOneWidget);
    expect(recovered, 0);

    reachable = true;
    await tester.tap(find.text('إعادة المحاولة'));
    await tester.pumpAndSettle();
    expect(find.text('لا يوجد اتصال بالإنترنت'), findsNothing);
    expect(recovered, 1);

    changes.add(false);
    await tester.pump();
    await tester.pumpAndSettle();
    expect(find.text('لا يوجد اتصال بالإنترنت'), findsOneWidget);
    await changes.close();
  });
}
