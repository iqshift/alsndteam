import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/auth/screens/login_screen.dart';
import 'package:driver_app/features/home/screens/home_screen.dart';
import 'package:driver_app/core/services/update_service.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/startup_probe.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  late AnimationController _animController;
  late Animation<double> _fadeAnim;
  late Animation<double> _scaleAnim;

  @override
  void initState() {
    super.initState();
    StartupProbe.mark('splash_init');
    WidgetsBinding.instance.addPostFrameCallback((_) {
      StartupProbe.mark('splash_first_frame');
    });

    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    );

    _fadeAnim = CurvedAnimation(
      parent: _animController,
      curve: Curves.easeIn,
    );

    _scaleAnim = Tween<double>(begin: 0.85, end: 1.0).animate(
      CurvedAnimation(
        parent: _animController,
        curve: Curves.easeOutBack,
      ),
    );

    _animController.forward();
    _navigateToNext();
  }

  @override
  void dispose() {
    _animController.dispose();
    super.dispose();
  }

  void _navigateToNext() async {
    StartupProbe.mark('splash_wait_start');
    await Future.delayed(
        const Duration(seconds: 3)); // عرض الـ Splash Screen لمدة 3 ثوانٍ
    StartupProbe.mark('splash_wait_done');
    if (!mounted) return;

    final authBloc = context.read<AuthBloc>();
    while (authBloc.state is AuthInitial || authBloc.state is AuthLoading) {
      await Future.delayed(const Duration(milliseconds: 100));
      if (!mounted) return;
    }

    if (!mounted) return;

    bool hasActiveOrder = false;
    if (authBloc.state is AuthAuthenticated) {
      StartupProbe.mark('splash_orders_start');
      try {
        final apiService = RepositoryProvider.of<ApiService>(context);
        final orders = await apiService.getMyOrders();
        hasActiveOrder = orders
            .any((o) => !['delivered', 'cancelled'].contains(o['status']));
      } catch (_) {
        try {
          if (!mounted) return;
          final orders = await context.read<ApiService>().getCachedOrders();
          hasActiveOrder = orders.any((o) => [
                'assigned',
                'arrived_at_restaurant',
                'heading_to_customer'
              ].contains(o['status']));
        } catch (_) {}
      }
    }
    StartupProbe.mark('splash_orders_done');

    if (!mounted) return;
    StartupProbe.mark('update_check_start');
    await UpdateService.checkAndPromptUpdate(context,
        hasActiveOrder: hasActiveOrder);
    StartupProbe.mark('update_check_done');
    if (!mounted) return;

    if (authBloc.state is AuthAuthenticated) {
      StartupProbe.mark('navigate_home');
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
    } else {
      StartupProbe.mark('navigate_login');
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).primaryColor,
      body: SafeArea(
        child: Stack(
          children: [
            // 1. مسارات الشوارع ورادار تتبع الكباتن خلفيةً وفي أسفل الصفحة
            Positioned.fill(
              child: CustomPaint(
                painter: CaptainStreetTrackPainter(),
              ),
            ),

            // 2. محتويات شعار "زون كابتن" ومؤشر التحميل المرفوعة للأعلى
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
                        // صورة شعار "زون كابتن" المرفوعة
                        Image.asset(
                          'assets/images/logo.png',
                          width: 230,
                          height: 230,
                          fit: BoxFit.contain,
                        ),
                        const SizedBox(height: 32),

                        // مؤشر التحميل الناصع المرفوع أسفل الشعار مباشرة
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
    );
  }
}

class CaptainStreetTrackPainter extends CustomPainter {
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

    // مسار شارع الكابتن المنسق في الأسفل
    final mainRoad = Path();
    mainRoad.moveTo(0, height * 0.75);
    mainRoad.cubicTo(width * 0.35, height * 0.70, width * 0.65, height * 0.90,
        width, height * 0.85);

    canvas.drawPath(mainRoad, roadPaint);

    // خطوط متقطعة في الطريق الرئيسي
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

    // شبكة شوارع فرعية ورادار توصيل الكباتن
    final branchPath1 = Path()
      ..moveTo(width * 0.35, height * 0.70)
      ..lineTo(width * 0.35, height * 0.55)
      ..lineTo(width * 0.12, height * 0.45);
    final branchPath2 = Path()
      ..moveTo(width * 0.65, height * 0.90)
      ..lineTo(width * 0.65, height * 0.98);
    final branchPath3 = Path()
      ..moveTo(width * 0.78, height * 0.86)
      ..lineTo(width * 0.88, height * 0.65)
      ..lineTo(width, height * 0.65);

    canvas.drawPath(branchPath1, linePaint);
    canvas.drawPath(branchPath2, linePaint);
    canvas.drawPath(branchPath3, linePaint);

    // نقاط رادار توصيل الكباتن البيضاء
    final nodes = [
      Offset(width * 0.35, height * 0.70),
      Offset(width * 0.65, height * 0.90),
      Offset(width * 0.35, height * 0.55),
      Offset(width * 0.12, height * 0.45),
      Offset(width * 0.88, height * 0.65),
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
