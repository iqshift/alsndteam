import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/auth/screens/login_screen.dart';
import 'package:restaurant_app/features/auth/screens/onboarding_screen.dart';
import 'package:restaurant_app/features/home/screens/home_screen.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  bool _navigated = false;
  bool _minTimeElapsed = false;
  late AnimationController _animController;
  late Animation<double> _fadeAnim;
  late Animation<double> _scaleAnim;

  @override
  void initState() {
    super.initState();

    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 350),
    );

    _fadeAnim = CurvedAnimation(
      parent: _animController,
      curve: Curves.easeOut,
    );

    _scaleAnim = Tween<double>(begin: 0.92, end: 1.0).animate(
      CurvedAnimation(
        parent: _animController,
        curve: Curves.easeOutCubic,
      ),
    );

    _animController.forward();
    _startFastCheck();
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  void _startFastCheck() async {
    // مدة قصيرة جداً لعرض الشعار بسلاسة بدون أي تعطيل للإقلاع
    await Future.delayed(const Duration(milliseconds: 300));
    if (!mounted) return;
    _minTimeElapsed = true;

    final authState = context.read<AuthBloc>().state;
    if (authState is AuthAuthenticated ||
        authState is AuthUnauthenticated ||
        authState is AuthError) {
      _checkStateAndNavigate(authState);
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
        if (_minTimeElapsed &&
            (state is AuthAuthenticated ||
                state is AuthUnauthenticated ||
                state is AuthError)) {
          _checkStateAndNavigate(state);
        }
      },
      child: Scaffold(
        backgroundColor:
            const Color(0xFF00A8A8), // خلفية الفيروزي المخصصة #00A8A8
        body: SafeArea(
          child: Stack(
            children: [
              // 1. مسارات الشوارع الرقمية والخطوط المتقطعة الجميلة خلفيةً وفي أسفل الصفحة
              Positioned.fill(
                child: CustomPaint(
                  painter: SplashStreetTrackPainter(),
                ),
              ),

              // 2. محتويات الشعار والاسم ومؤشر التحميل المرفوعة إلى الجزء العلوي من الشاشة
              Align(
                alignment: const Alignment(0, -0.45),
                child: SingleChildScrollView(
                  child: FadeTransition(
                    opacity: _fadeAnim,
                    child: ScaleTransition(
                      scale: _scaleAnim,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          // صورة الشعار
                          Image.asset(
                            'assets/images/logo.png',
                            width: 180,
                            height: 180,
                            fit: BoxFit.contain,
                            cacheWidth: 360,
                          ),
                          const SizedBox(height: 4),
                          // كلمة "دليفري" أسفل الشعار بالخط الأبيض الأنيق
                          const Text(
                            'دليفري',
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 32,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              letterSpacing: 2,
                              height: 1.1,
                            ),
                          ),
                          const SizedBox(height: 36),

                          // اللودينغ الأنيق المرفوع مباشرة أسفل اسم زون دليفري
                          const SizedBox(
                            width: 28,
                            height: 28,
                            child: CircularProgressIndicator(
                              valueColor:
                                  AlwaysStoppedAnimation<Color>(Colors.white),
                              strokeWidth: 2.8,
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'جاري التحميل...',
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 13,
                              color: Colors.white70,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class SplashStreetTrackPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final width = size.width;
    final height = size.height;

    final roadPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.18)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 36
      ..strokeCap = StrokeCap.round;

    final linePaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.35)
      ..strokeWidth = 2.0
      ..style = PaintingStyle.stroke;

    final nodePaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.fill;

    // مسار شارع رئيسي ممتد ومزدوج في أسفل الـ Splash Screen
    final mainRoad = Path();
    mainRoad.moveTo(0, height * 0.72);
    mainRoad.cubicTo(width * 0.35, height * 0.68, width * 0.65, height * 0.88,
        width, height * 0.82);

    canvas.drawPath(mainRoad, roadPaint);

    // خطوط متقطعة في الشارع الرئيسي
    final dashPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.9)
      ..strokeWidth = 2.8
      ..style = PaintingStyle.stroke;

    const dashWidth = 8.0;
    const dashSpace = 6.0;

    for (var pathMetric in mainRoad.computeMetrics()) {
      double distance = 0.0;
      while (distance < pathMetric.length) {
        canvas.drawPath(
          pathMetric.extractPath(distance, distance + dashWidth),
          dashPaint,
        );
        distance += dashWidth + dashSpace;
      }
    }

    // شبكة الشوارع المتفرعة العلوية
    final branchPath1 = Path()
      ..moveTo(width * 0.35, height * 0.68)
      ..lineTo(width * 0.35, height * 0.52)
      ..lineTo(width * 0.1, height * 0.42);
    final branchPath2 = Path()
      ..moveTo(width * 0.65, height * 0.88)
      ..lineTo(width * 0.65, height * 0.96);
    final branchPath3 = Path()
      ..moveTo(width * 0.78, height * 0.83)
      ..lineTo(width * 0.90, height * 0.60)
      ..lineTo(width, height * 0.60);

    canvas.drawPath(branchPath1, linePaint);
    canvas.drawPath(branchPath2, linePaint);
    canvas.drawPath(branchPath3, linePaint);

    // نقاط التلاقي الدائرية البيضاء الناصعة
    final nodes = [
      Offset(width * 0.35, height * 0.68),
      Offset(width * 0.65, height * 0.88),
      Offset(width * 0.35, height * 0.52),
      Offset(width * 0.1, height * 0.42),
      Offset(width * 0.90, height * 0.60),
    ];

    for (var n in nodes) {
      canvas.drawCircle(n, 4.0, nodePaint);
      canvas.drawCircle(
          n,
          7.0,
          Paint()
            ..color = Colors.white.withValues(alpha: 0.35)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.2);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
