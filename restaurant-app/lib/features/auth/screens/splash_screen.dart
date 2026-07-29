import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/auth/screens/login_screen.dart';
import 'package:restaurant_app/features/auth/screens/onboarding_screen.dart';
import 'package:restaurant_app/features/home/screens/home_screen.dart';
import 'package:restaurant_app/core/services/notification_service.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  bool _navigated = false;

  @override
  void initState() {
    super.initState();
    NotificationService.requestPermissionExplicitly();
    _startCheck();
  }

  void _startCheck() async {
    // الانتظار القصير لبدء التحقق وتمرير المستخدم فورياً
    await Future.delayed(const Duration(milliseconds: 200));
    if (!mounted) return;

    final authBloc = context.read<AuthBloc>();
    
    // إذا كانت الحالة محددة بالفعل (Authenticated أو Unauthenticated) ننتقل فوراً
    if (authBloc.state is AuthAuthenticated ||
        authBloc.state is AuthUnauthenticated ||
        authBloc.state is AuthError) {
      _checkStateAndNavigate(authBloc.state);
      return;
    }

    int attempts = 0;
    // الانتظار حتى استقرار حالة المصادقة (حد أقصى 2.5 ثانية) لمنع الانتقال الخاطئ لشاشة الدخول
    while ((authBloc.state is AuthInitial || authBloc.state is AuthLoading) && attempts < 25) {
      await Future.delayed(const Duration(milliseconds: 100));
      attempts++;
      if (!mounted) return;
    }

    if (mounted) {
      _checkStateAndNavigate(authBloc.state);
    }
  }

  void _checkStateAndNavigate(AuthState state) async {
    if (_navigated || !mounted) return;

    if (state is AuthAuthenticated) {
      _navigated = true;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
    } else if (state is AuthUnauthenticated || state is AuthError) {
      _navigated = true;
      
      final prefs = await SharedPreferences.getInstance();
      final seenOnboarding = prefs.getBool('seen_onboarding') ?? false;

      if (!mounted) return;
      if (!seenOnboarding) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const OnboardingScreen()),
        );
      } else {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const LoginScreen()),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<AuthBloc, AuthState>(
      listener: (context, state) {
        _checkStateAndNavigate(state);
      },
      child: Scaffold(
        body: SizedBox.expand(
          child: Image.asset(
            'assets/images/splash.png',
            fit: BoxFit.cover,
          ),
        ),
      ),
    );
  }
}
