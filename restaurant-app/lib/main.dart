import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/socket_service.dart';
import 'package:restaurant_app/core/services/notification_service.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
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
            fontFamily: AppTypography.fontFamily,
            primaryColor: initialPrimaryColor,
            scaffoldBackgroundColor: AppColors.surface0,
            colorScheme: ColorScheme.light(
              primary: initialPrimaryColor,
              secondary: AppColors.success,
              error: AppColors.danger,
              surface: AppColors.surface1,
              outline: AppColors.borderSubtle,
            ),
            cardTheme: CardThemeData(
              elevation: 0,
              color: AppColors.surface1,
              margin: EdgeInsets.zero,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppRadius.lg),
                side: const BorderSide(color: AppColors.borderSubtle, width: 1),
              ),
            ),
            appBarTheme: const AppBarTheme(
              backgroundColor: AppColors.surface1,
              surfaceTintColor: Colors.transparent,
              elevation: 0,
              scrolledUnderElevation: 0,
              centerTitle: false,
              shape: Border(
                bottom: BorderSide(color: AppColors.borderSubtle, width: 1),
              ),
              iconTheme: IconThemeData(color: AppColors.ink1),
              titleTextStyle: AppTypography.pageTitle,
            ),
            inputDecorationTheme: InputDecorationTheme(
              filled: true,
              fillColor: AppColors.surface1,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: const BorderSide(color: AppColors.borderSubtle),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: const BorderSide(color: AppColors.borderSubtle),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: BorderSide(color: initialPrimaryColor, width: 1.5),
              ),
              labelStyle: const TextStyle(
                fontFamily: AppTypography.fontFamily,
                color: AppColors.ink3,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
              hintStyle: const TextStyle(
                fontFamily: AppTypography.fontFamily,
                color: AppColors.inkMuted,
                fontSize: 13,
              ),
            ),
            elevatedButtonTheme: ElevatedButtonThemeData(
              style: ElevatedButton.styleFrom(
                backgroundColor: initialPrimaryColor,
                foregroundColor: Colors.white,
                elevation: 0,
                minimumSize: const Size(0, 48),
                padding: const EdgeInsets.symmetric(
                  vertical: AppSpacing.sm,
                  horizontal: AppSpacing.md,
                ),
                alignment: Alignment.center,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                textStyle: const TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  height: 1.2,
                ),
              ),
            ),
            dividerTheme: const DividerThemeData(
              color: AppColors.borderSubtle,
              thickness: 1,
              space: 1,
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
