import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/auth/screens/login_screen.dart';
import 'package:driver_app/features/home/screens/home_screen.dart';
import 'package:driver_app/core/services/update_service.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  @override
  void initState() {
    super.initState();
    _navigateToNext();
  }

  void _navigateToNext() async {
    await Future.delayed(const Duration(seconds: 1)); // عرض الشعار لثانية واحدة
    if (!mounted) return;

    final authBloc = context.read<AuthBloc>();
    int attempts = 0;
    // الانتظار حتى تنتهي العملية مع حد أقصى 3 ثوانٍ (30 محاولة) لضمان عدم التحويل الخاطئ عند الـ Hot Restart
    while ((authBloc.state is AuthInitial || authBloc.state is AuthLoading) && attempts < 30) {
      await Future.delayed(const Duration(milliseconds: 100));
      attempts++;
      if (!mounted) return;
    }

    if (!mounted) return;

    bool hasActiveOrder = false;
    if (authBloc.state is AuthAuthenticated) {
      try {
        final apiService = RepositoryProvider.of<ApiService>(context);
        final orders = await apiService.getMyOrders();
        hasActiveOrder = orders.any((o) => !['delivered', 'cancelled'].contains(o['status']));
      } catch (_) {
        // في حال انقطاع الإنترنت، نسترجع الحالة من التخزين المحلي لتفادي إعاقة السائق وهو في الطريق
        try {
          final prefs = await SharedPreferences.getInstance();
          hasActiveOrder = prefs.getBool('has_active_order') ?? false;
        } catch (_) {}
      }
    }

    // ─── فحص التحديث قبل الانتقال للشاشة التالية ───
    await UpdateService.checkAndPromptUpdate(context, hasActiveOrder: hasActiveOrder);
    if (!mounted) return;

    if (authBloc.state is AuthAuthenticated) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
    } else {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SizedBox.expand(
        child: Image.asset(
          'assets/images/splash.png',
          fit: BoxFit.cover,
        ),
      ),
    );
  }
}
