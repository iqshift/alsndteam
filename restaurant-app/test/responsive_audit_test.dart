import 'package:shared_preferences/shared_preferences.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';
import 'package:restaurant_app/features/home/screens/order_form_screen.dart';
import 'package:restaurant_app/features/home/screens/order_history_screen.dart';
import 'package:restaurant_app/features/home/screens/order_tracking_screen.dart';
import 'package:restaurant_app/features/home/screens/delivery_prices_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/socket_service.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/auth/screens/login_screen.dart';
import 'package:restaurant_app/features/auth/screens/onboarding_screen.dart';
import 'package:restaurant_app/features/auth/screens/register_screen.dart';
import 'package:restaurant_app/features/home/screens/settings_screen.dart';
import 'package:restaurant_app/features/auth/widgets/registration_location_map.dart';

class LayoutApi extends ApiService {
  @override
  Future<Map<String, dynamic>> getPublicSettings() async => {};
  @override
  Future<List<dynamic>> getPublicGovernorates() async => [
        {'id': 'g1', 'name': 'بغداد', 'code': 'BG', 'lat': 33.3, 'lng': 44.3}
      ];
  @override
  Future<List<dynamic>> getPublicRestaurantZones(
          {double? lat, double? lng, String? governorateId}) async =>
      [
        {'id': 'z1', 'name': 'المنصور'}
      ];
  @override
  Future<Map<String, dynamic>> getProfile() async => {
        'name':
            'ظ…ط·ط¹ظ… ط²ظˆظ† ط¯ظ„ظٹظپط±ظٹ ظ„ظ„ظ…ط£ظƒظˆظ„ط§طھ ط§ظ„ط¹ط±ط§ظ‚ظٹط© ظˆط§ظ„ط¹ط±ط¨ظٹط©',
        'phone': '07701234567',
        'lat': '33.31',
        'lng': '44.36'
      };
}

final sampleOrder = <String, dynamic>{
  'id': 'test-order',
  'orderNumber': 123,
  'status': 'delivered',
  'customerPhone': '07701234567',
  'customerAddress': 'بغداد حي المنصور قرب السوق الرئيسي',
  'deliveryPrice': 5000,
  'orderValue': 25000,
  'createdAt': '2026-09-14T10:00:00Z',
  'zone': {'name': 'المنصور'}
};

class LayoutOrderBloc extends OrderBloc {
  LayoutOrderBloc(ApiService api, SocketService socket)
      : super(apiService: api, socketService: socket) {
    emit(OrderReady(zones: const [
      {
        'id': 'z1',
        'name': 'المنصور قرب السوق الرئيسي',
        'price': 5000,
        'deliveryPrice': 5000
      }
    ], activeOrders: [
      {...sampleOrder, 'status': 'pending'}
    ], orderHistory: [
      sampleOrder
    ]));
  }
}

void main() {
  SharedPreferences.setMockInitialValues({});

  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final loader = FontLoader('Cairo')
      ..addFont(rootBundle.load('assets/fonts/Cairo.ttf'));
    await loader.load();
  });
  final cases = [
    ('small', const Size(320, 568), 1.0, 0.0),
    ('phone', const Size(390, 844), 1.0, 0.0),
    ('landscape', const Size(844, 390), 1.0, 0.0),
    ('large_text', const Size(320, 568), 2.0, 0.0),
    ('keyboard', const Size(320, 568), 1.0, 300.0),
    ('tablet', const Size(768, 1024), 1.0, 0.0),
  ];
  for (final c in cases) {
    for (final name in [
      'login',
      'onboarding',
      'register_step1',
      'register_flow',
      'settings',
      'map',
      'order_form',
      'history',
      'tracking',
      'prices'
    ]) {
      testWidgets('$name ${c.$1}', (tester) async {
        tester.view.physicalSize = c.$2;
        tester.view.devicePixelRatio = 1;
        tester.view.viewInsets = FakeViewPadding(bottom: c.$4);
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        addTearDown(tester.view.resetViewInsets);
        final originalHandler = FlutterError.onError;
        FlutterError.onError = (details) {
          FlutterError.dumpErrorToConsole(details);
          originalHandler?.call(details);
        };
        addTearDown(() => FlutterError.onError = originalHandler);
        final api = LayoutApi();
        final socket = SocketService();
        final auth = AuthBloc(apiService: api, socketService: socket);
        final orders = LayoutOrderBloc(api, socket);
        final page = switch (name) {
          'login' => const LoginScreen(),
          'onboarding' => const OnboardingScreen(),
          'register_step1' => const RegisterScreen(),
          'register_flow' => const RegisterScreen(),
          'order_form' => const Scaffold(body: OrderFormScreen()),
          'history' => const Scaffold(body: OrderHistoryScreen()),
          'prices' => const Scaffold(body: DeliveryPricesScreen()),
          'tracking' => Scaffold(
              body: SingleChildScrollView(
                  child: OrderTrackingScreen(order: sampleOrder))),
          'settings' => const SettingsScreen(),
          _ => Scaffold(
              body: RegistrationLocationMap(
                  initialCenter: const LatLng(33.31, 44.36),
                  selectedLocation: const LatLng(33.31, 44.36),
                  submitting: false,
                  onSelected: (_) {},
                  onBack: () {},
                  onSubmit: () {})),
        };
        await tester.pumpWidget(RepositoryProvider<ApiService>.value(
            value: api,
            child: BlocProvider<AuthBloc>.value(
                value: auth,
                child: MaterialApp(
                    theme: ThemeData(fontFamily: 'Cairo'),
                    locale: const Locale('ar'),
                    supportedLocales: const [Locale('ar')],
                    localizationsDelegates:
                        GlobalMaterialLocalizations.delegates,
                    builder: (context, child) => MediaQuery(
                        data: MediaQuery.of(context)
                            .copyWith(textScaler: TextScaler.linear(c.$3)),
                        child: child!),
                    home: BlocProvider<OrderBloc>.value(
                        value: orders, child: page)))));
        await tester.pump(const Duration(seconds: 1));
        if (name == 'register_flow') {
          await tester.ensureVisible(find.text('مطعم').first);
          await tester.tap(find.text('مطعم').first);
          await tester.tap(find.text('التالي'));
          await tester.pump();
          await tester.enterText(
              find.byType(TextFormField).first, 'مطعم الاختبار');
          await tester.tap(find.text('التالي'));
          await tester.pump();
          final fields = find.byType(TextFormField);
          await tester.enterText(fields.at(0), '07701234567');
          await tester.enterText(fields.at(1), 'Example123');
          await tester.enterText(fields.at(2), 'Example123');
          await tester.tap(find.text('التالي'));
          await tester.pump();
          await tester.ensureVisible(find.text('بغداد').first);
          await tester.tap(find.text('بغداد').first);
          await tester.pump();
          await tester.tap(find.text('التالي'));
          await tester.pump();
          await tester.ensureVisible(find.text('المنصور').first);
          await tester.tap(find.text('المنصور').first);
          await tester.tap(find.text('التالي'));
          await tester.pump();
          expect(find.byType(RegistrationLocationMap), findsOneWidget);
        }
        final errors = <String>[];
        Object? error;
        while ((error = tester.takeException()) != null) {
          errors.add(error.toString());
        }
        await tester.pumpWidget(const SizedBox());
        auth.close();
        orders.close();
        expect(errors, isEmpty, reason: errors.join('\n'));
      });
    }
  }
}
