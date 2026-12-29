import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/widgets/internet_connection_guard.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/core/services/location_service.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/auth/screens/splash_screen.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:driver_app/features/wallet/bloc/wallet_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:driver_app/core/services/foreground_service.dart';
import 'package:driver_app/core/services/startup_probe.dart';
import 'package:driver_app/core/services/driver_theme_controller.dart';
import 'package:provider/provider.dart';

void main() async {
  StartupProbe.start();
  WidgetsFlutterBinding.ensureInitialized();
  StartupProbe.enableNativeLogging();
  StartupProbe.mark('flutter_binding_ready');

  // 0. تهيئة Foreground Service (يجب قبل أي شيء آخر)
  unawaited(DriverForegroundService.stop());

  // 1. قراءة اللون المحفوظ محلياً فورياً بدون شبكة
  final prefs = await SharedPreferences.getInstance();
  StartupProbe.mark('preferences_ready');
  String cachedHex = prefs.getString('cached_driver_theme_color') ?? '00A8A8';
  Color primaryColor = _parseThemeColor(cachedHex);

  final apiConstruction = Stopwatch()..start();
  final apiService = ApiService();
  StartupProbe.duration(
      'api_and_storage_object_construct', apiConstruction.elapsed);
  final socketService = SocketService();
  final locationService = LocationService();

  StartupProbe.mark('run_app');
  runApp(DriverApp(
    initialPrimaryColor: primaryColor,
    themeController: DriverThemeController(prefs),
    apiService: apiService,
    socketService: socketService,
    locationService: locationService,
  ));
}

Color _parseThemeColor(String? rawHex) {
  final hex = (rawHex ?? '').replaceAll('#', '').trim();
  final normalized = RegExp(r'^[0-9a-fA-F]{6}$').hasMatch(hex) ? hex : '00A8A8';
  return Color(int.parse('FF$normalized', radix: 16));
}

class DriverApp extends StatefulWidget {
  final Color initialPrimaryColor;
  final DriverThemeController themeController;
  final ApiService apiService;
  final SocketService socketService;
  final LocationService locationService;

  const DriverApp({
    super.key,
    required this.initialPrimaryColor,
    required this.themeController,
    required this.apiService,
    required this.socketService,
    required this.locationService,
  });

  @override
  State<DriverApp> createState() => _DriverAppState();
}

class _DriverAppState extends State<DriverApp> {
  late Color _primaryColor;
  final Connectivity _connectivity = Connectivity();
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();

  Future<bool> _checkTransport() async {
    final result = await _connectivity.checkConnectivity();
    return result.any((item) => item != ConnectivityResult.none);
  }

  @override
  void initState() {
    super.initState();
    _primaryColor = widget.initialPrimaryColor;
    unawaited(_refreshThemeAfterFirstFrame());
  }

  Future<void> _refreshThemeAfterFirstFrame() async {
    await StartupProbe.whenFirstUsefulFrame;
    StartupProbe.mark('settings_request_start');
    try {
      final settings = await widget.apiService
          .getPublicSettings()
          .timeout(const Duration(seconds: 3));
      final rawColor = settings['driverThemeColor'];
      if (rawColor == null) return;
      final hex = rawColor.toString().replaceAll('#', '');
      final color = _parseThemeColor(hex);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cached_driver_theme_color', hex);
      if (mounted && color != _primaryColor) {
        setState(() => _primaryColor = color);
      }
    } catch (_) {
      // The cached color remains usable when settings cannot be reached.
    } finally {
      StartupProbe.mark('settings_request_done');
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableProvider<DriverThemeController>.value(
      value: widget.themeController,
      child: MultiRepositoryProvider(
        providers: [
          RepositoryProvider.value(value: widget.apiService),
          RepositoryProvider.value(value: widget.socketService),
          RepositoryProvider.value(value: widget.locationService),
        ],
        child: MultiBlocProvider(
          providers: [
            BlocProvider(
              lazy: false,
              create: (context) => AuthBloc(
                apiService: context.read<ApiService>(),
                socketService: context.read<SocketService>(),
                locationService: context.read<LocationService>(),
              )..add(AuthCheckRequested()),
            ),
            BlocProvider(
              create: (context) => OrderBloc(
                apiService: context.read<ApiService>(),
                socketService: context.read<SocketService>(),
              ),
            ),
            BlocProvider(
              create: (context) => WalletBloc(
                apiService: context.read<ApiService>(),
              ),
            ),
          ],
          child: ValueListenableBuilder<ThemeMode>(
            valueListenable: widget.themeController,
            builder: (context, mode, _) => MaterialApp(
              title: 'كابتن السند',
              debugShowCheckedModeBanner: false,
              navigatorKey: _navigatorKey,
              themeMode: mode,
              darkTheme: _buildDarkTheme(_primaryColor),
              builder: (context, child) => InternetConnectionGuard(
                navigatorKey: _navigatorKey,
                connectionChanges: _connectivity.onConnectivityChanged.map(
                  (results) =>
                      results.any((item) => item != ConnectivityResult.none),
                ),
                checkTransport: _checkTransport,
                onRecovered: () {
                  if (context.read<AuthBloc>().state is AuthAuthenticated) {
                    context
                        .read<OrderBloc>()
                        .add(OrderLoadMyOrders(force: true));
                    context.read<WalletBloc>().add(WalletLoadBalance());
                  }
                },
                child: child ?? const SizedBox.shrink(),
              ),
              theme: ThemeData(
                useMaterial3: true,
                fontFamily: 'Cairo',
                primaryColor: _primaryColor,
                scaffoldBackgroundColor: const Color(0xFFF4F7FE),
                colorScheme: ColorScheme.light(
                  primary: _primaryColor,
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
                    borderSide: BorderSide(color: _primaryColor, width: 2),
                  ),
                  labelStyle:
                      const TextStyle(color: Color(0xFF64748B), fontSize: 14),
                ),
                elevatedButtonTheme: ElevatedButtonThemeData(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: _primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(
                        vertical: 12, horizontal: 20),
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
                textButtonTheme: TextButtonThemeData(
                  style: TextButton.styleFrom(
                    foregroundColor: _primaryColor,
                    textStyle: const TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.bold,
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
        ),
      ),
    );
  }
}

ThemeData _buildDarkTheme(Color primaryColor) {
  const background = DriverThemeController.darkBackground;
  const surface = DriverThemeController.darkSurface;
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    fontFamily: 'Cairo',
    primaryColor: primaryColor,
    scaffoldBackgroundColor: background,
    colorScheme: ColorScheme.dark(
      primary: primaryColor,
      secondary: const Color(0xFF39D6C8),
      surface: surface,
      onSurface: Colors.white,
      error: const Color(0xFFEF4444),
    ),
    cardColor: surface,
    cardTheme: CardThemeData(
      elevation: 0,
      color: surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: Colors.white.withValues(alpha: 0.08)),
      ),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: background,
      elevation: 0,
      centerTitle: true,
      iconTheme: IconThemeData(color: Colors.white),
      titleTextStyle: TextStyle(
        fontFamily: 'Cairo',
        color: Colors.white,
        fontSize: 18,
        fontWeight: FontWeight.bold,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
      labelStyle: const TextStyle(color: Color(0xFFB6C2D2)),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: primaryColor,
        foregroundColor: Colors.white,
        textStyle:
            const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold),
      ),
    ),
  );
}
