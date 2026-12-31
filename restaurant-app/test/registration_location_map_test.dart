import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/features/auth/widgets/registration_location_map.dart';

void main() {
  for (final platform in [TargetPlatform.android, TargetPlatform.iOS]) {
    testWidgets('manual selection and permission message on $platform',
        (tester) async {
      debugDefaultTargetPlatformOverride = platform;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      tester.view.physicalSize = const Size(360, 740);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final locationCalls = <MethodCall>[];
      const channel = MethodChannel('flutter.baseflow.com/geolocator');
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel,
          (call) async {
        locationCalls.add(call);
        if (call.method == 'checkPermission') return 2;
        return false;
      });
      addTearDown(() => tester.binding.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, null));
      LatLng? selected;
      var submitted = false;
      await tester.pumpWidget(MaterialApp(
          home: Scaffold(
              body: StatefulBuilder(
        builder: (context, setState) => RegistrationLocationMap(
          initialCenter: const LatLng(33.3152, 44.3661),
          selectedLocation: selected,
          submitting: false,
          onSelected: (point) => setState(() => selected = point),
          onBack: () {},
          onSubmit: () => submitted = true,
        ),
      ))));
      expect(find.byType(RegistrationLocationMap), findsOneWidget);
      expect(tester.getSize(find.byType(RegistrationLocationMap)),
          const Size(360, 740));
      expect(find.text('رجوع'),
          platform == TargetPlatform.iOS ? findsOneWidget : findsNothing);
      expect(locationCalls, isEmpty);
      await tester.tapAt(const Offset(180, 360));
      await tester.pump(const Duration(milliseconds: 400));
      expect(selected, isNotNull);
      expect(locationCalls, isEmpty);
      await tester.tap(find.text('تأكيد الموقع وإرسال طلب التسجيل'));
      expect(submitted, isTrue);
      await tester.tap(find.byTooltip('تحديد موقعي تلقائياً'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.text('الإعدادات'), findsOneWidget);
      await tester.pump(const Duration(seconds: 3));
      await tester.pump(const Duration(milliseconds: 300));
      expect(find.byType(SnackBar), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      debugDefaultTargetPlatformOverride = null;
    });
  }
}
