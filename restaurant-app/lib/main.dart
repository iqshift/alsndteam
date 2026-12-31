import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/socket_service.dart';
import 'package:restaurant_app/core/services/notification_service.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/auth/screens/splash_screen.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';

import 'package:shared_preferences/shared_preferences.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // تهيئة Firebase في الخلفية بدون تعطيل رسم أول فريم
  if (defaultTargetPlatform != TargetPlatform.windows) {
    Future<void>(() async {
      try {
        await initializeNotificationFirebase();
      } catch (e) {
        if (kDebugMode) debugPrint('Firebase background init failed: $e');
      }
    });
  }

  final prefs = await SharedPreferences.getInstance();
  // 1. قراءة اللون المحفوظ محلياً فورياً بدون انتظار (افتراضياً #00A8A8)
  Color primaryColor = _parseThemeColor(
    prefs.getString('cached_restaurant_theme_color'),
  );

  final apiService = ApiService();
  final socketService = SocketService();

  // مزامنة لون الثيم في الخلفية بدون تعطيل إقلاع التطبيق
  Future<void>(() async {
    try {
      final settings = await apiService
          .getPublicSettings()
          .timeout(const Duration(seconds: 4));
      if (settings['restaurantThemeColor'] != null) {
        final hexColor =
            settings['restaurantThemeColor'].toString().replaceAll('#', '');
        await prefs.setString('cached_restaurant_theme_color', hexColor);
      }
    } catch (e) {
      if (kDebugMode) {
        debugPrint('Failed to sync restaurant theme settings: $e');
      }
    }
  });

  runApp(RestaurantApp(
    initialPrimaryColor: primaryColor,
    apiService: apiService,
    socketService: socketService,
  ));
}

Color _parseThemeColor(String? rawHex) {
  const fallback = Color(0xFF00A8A8);
  final clean = rawHex?.replaceAll('#', '').trim();
  if (clean == null || clean.isEmpty) return fallback;
  try {
    if (clean.length == 6) {
      return Color(int.parse('FF$clean', radix: 16));
    }
    if (clean.length == 8) {
      return Color(int.parse(clean, radix: 16));
    }
  } catch (e) {
    if (kDebugMode) debugPrint('Invalid cached theme color: $rawHex');
  }
  return fallback;
}

class RestaurantApp extends StatelessWidget {
  final Color initialPrimaryColor;
  final ApiService apiService;
  final SocketService socketService;

  const RestaurantApp({
    super.key,
    required this.initialPrimaryColor,
    required this.apiService,
    required this.socketService,
  });

  @override
  Widget build(BuildContext context) {
    return MultiRepositoryProvider(
      providers: [
        RepositoryProvider.value(value: apiService),
        RepositoryProvider.value(value: socketService),
      ],
      child: MultiBlocProvider(
        providers: [
          BlocProvider(
            create: (context) => AuthBloc(
              apiService: context.read<ApiService>(),
              socketService: context.read<SocketService>(),
            )..add(AuthCheckRequested()),
          ),
          BlocProvider(
            create: (context) => OrderBloc(
              apiService: context.read<ApiService>(),
              socketService: context.read<SocketService>(),
            ),
          ),
        ],
        child: MaterialApp(
          title: 'زون دليفري',
          debugShowCheckedModeBanner: false,
          theme: ThemeData(
            useMaterial3: true,
            fontFamily: 'Cairo',
            primaryColor: initialPrimaryColor,
            scaffoldBackgroundColor: const Color(0xFFF4F7FE),
            colorScheme: ColorScheme.light(
              primary: initialPrimaryColor,
              secondary: const Color(0xFF10B981),
              error: const Color(0xFFEF4444),
              surface: Colors.white,
            ),
            cardTheme: CardThemeData(
              elevation: 0,
              color: Colors.white,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(20),
                side: BorderSide(
                    color: Colors.grey.withValues(alpha: 0.08), width: 1),
              ),
            ),
            appBarTheme: const AppBarTheme(
              backgroundColor: Colors.white,
              elevation: 0,
              centerTitle: true,
              iconTheme: IconThemeData(color: Color(0xFF1E293B)),
              titleTextStyle: TextStyle(
                fontFamily: 'Cairo',
                color: Color(0xFF1E293B),
                fontSize: 18,
                fontWeight: FontWeight.bold,
              ),
            ),
            inputDecorationTheme: InputDecorationTheme(
              filled: true,
              fillColor: Colors.white,
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide:
                    BorderSide(color: Colors.grey.withValues(alpha: 0.15)),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide:
                    BorderSide(color: Colors.grey.withValues(alpha: 0.15)),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: BorderSide(color: initialPrimaryColor, width: 2),
              ),
              labelStyle:
                  const TextStyle(color: Color(0xFF64748B), fontSize: 14),
            ),
            elevatedButtonTheme: ElevatedButtonThemeData(
              style: ElevatedButton.styleFrom(
                backgroundColor: initialPrimaryColor,
                foregroundColor: Colors.white,
                elevation: 0,
                padding:
                    const EdgeInsets.symmetric(vertical: 12, horizontal: 20),
                alignment: Alignment.center,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                textStyle: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  height: 1.2,
                ),
              ),
            ),
          ),
          locale: const Locale('ar', 'AE'),
          supportedLocales: const [
            Locale('ar', 'AE'),
          ],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: const SplashScreen(),
        ),
      ),
    );
  }
}
