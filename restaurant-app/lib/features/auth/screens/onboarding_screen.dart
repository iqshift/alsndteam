import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/features/auth/screens/login_screen.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _pageController = PageController();
  int _currentPage = 0;
  List<dynamic> _screens = [
    {
      'title': 'أهلاً بك في منصة زون دليفري',
      'subtitle':
          'ركز على شغلك وخلي التوصيل علينا! أسرع شبكة توصيل فوري لربط مطعمك أو متجرك بأسطول من الكباتن المحترفين.',
      'imageUrl': '',
      'bgType': 'color',
      'bgColor': '#ffffff'
    },
    {
      'title': 'طلب كابتن بضغطة زر',
      'subtitle':
          'أدخل بيانات العميل، حدد منطقته وسعر التوصيل، وسيقوم أقرب كابتن متاح بتلبية طلبك فوراً.',
      'imageUrl': '',
      'bgType': 'color',
      'bgColor': '#ffffff'
    },
    {
      'title': 'محفظة ذكية وتتبع مباشر',
      'subtitle':
          'راقب رصيد محفظتك، واشحن حسابك عبر الأكواد، وتتبع مكان الكابتن على الخريطة في الوقت الفعلي.',
      'imageUrl': '',
      'bgType': 'color',
      'bgColor': '#ffffff'
    }
  ];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _fetchOnboardingData();
  }

  Future<void> _fetchOnboardingData() async {
    try {
      final apiService = context.read<ApiService>();
      final data = await apiService.getPublicSettings();
      if (data['onboarding'] != null && data['onboarding'] is List) {
        final List<dynamic> allScreens = data['onboarding'];
        final List<dynamic> activeScreens =
            allScreens.where((screen) => screen['enabled'] != false).toList();

        if (!mounted) return;
        setState(() {
          _screens = activeScreens;
        });

        if (activeScreens.isEmpty) {
          _finishOnboarding();
          return;
        }
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to fetch onboarding settings: $e');
      // استخدام البيانات الافتراضية في حال وجود أي خطأ بالاتصال
    }

    if (!mounted) return;
    setState(() {
      _loading = false;
    });
  }

  Future<void> _finishOnboarding() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('seen_onboarding', true);
    if (mounted) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
    }
  }

  Color _parseColor(String? hexColor) {
    if (hexColor == null || hexColor.isEmpty) return Colors.white;
    try {
      final cleanHex = hexColor.replaceAll('#', '');
      if (cleanHex.length == 6) {
        return Color(int.parse('FF$cleanHex', radix: 16));
      } else if (cleanHex.length == 8) {
        return Color(int.parse(cleanHex, radix: 16));
      }
    } catch (_) {}
    return Colors.white;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    if (_loading || _screens.isEmpty) {
      return const Scaffold(
        backgroundColor: Colors.white,
        body: Center(
          child: CircularProgressIndicator(),
        ),
      );
    }

    // جلب تفاصيل الصفحة الحالية لتحديد لون النص العام وعناصر التحكم الخارجية
    final currentScreen = _screens[_currentPage];
    final currentBgType = currentScreen['bgType'] ?? 'color';
    final currentBgColor = _parseColor(currentScreen['bgColor']);
    final bool currentIsDark =
        currentBgType == 'image' || currentBgColor.computeLuminance() < 0.5;

    final Color topControlColor = currentIsDark
        ? Colors.white.withValues(alpha: 0.9)
        : const Color(0xFF64748B);
    final Color activeDotColor =
        currentIsDark ? Colors.white : theme.primaryColor;
    final Color inactiveDotColor = currentIsDark
        ? Colors.white.withValues(alpha: 0.3)
        : const Color(0xFFE2E8F0);

    return Scaffold(
      body: Stack(
        children: [
          // Page View (خلفيات الصفحات الفردية)
          PageView.builder(
            controller: _pageController,
            itemCount: _screens.length,
            onPageChanged: (index) {
              setState(() {
                _currentPage = index;
              });
            },
            itemBuilder: (context, index) {
              final screen = _screens[index];
              final bgType = screen['bgType'] ?? 'color';
              final bgColorHex = screen['bgColor'] ?? '#ffffff';
              final imageUrl = screen['imageUrl'] ?? '';
              final title = screen['title'] ?? '';
              final subtitle = screen['subtitle'] ?? '';

              final Color pageBgColor = _parseColor(bgColorHex);
              final bool isDark =
                  bgType == 'image' || pageBgColor.computeLuminance() < 0.5;
              final Color titleColor =
                  isDark ? Colors.white : const Color(0xFF1E293B);
              final Color subtitleColor = isDark
                  ? Colors.white.withValues(alpha: 0.85)
                  : const Color(0xFF64748B);

              return Container(
                decoration: bgType == 'image' && imageUrl.isNotEmpty
                    ? BoxDecoration(
                        image: DecorationImage(
                          image: imageUrl.startsWith('/')
                              ? NetworkImage('https://teamsanad.com$imageUrl')
                              : NetworkImage(imageUrl) as ImageProvider,
                          fit: BoxFit.cover,
                        ),
                      )
                    : BoxDecoration(
                        color: pageBgColor,
                      ),
                child: Stack(
                  children: [
                    // تدرج ظلي خفيف لحماية النصوص إذا كانت الخلفية صورة
                    if (bgType == 'image')
                      Container(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [
                              Colors.black.withValues(alpha: 0.3),
                              Colors.black.withValues(alpha: 0.5),
                              Colors.black.withValues(alpha: 0.8),
                            ],
                          ),
                        ),
                      ),

                    // محتويات الصفحة الترحيبية
                    LayoutBuilder(
                        builder: (context, constraints) =>
                            SingleChildScrollView(
                              child: ConstrainedBox(
                                constraints: BoxConstraints(
                                    minHeight: constraints.maxHeight),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 32, vertical: 80),
                                  child: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      // صورة أو أيقونة توضيحية (تظهر فقط إذا لم تكن الخلفية صورة كاملة)
                                      if (bgType != 'image') ...[
                                        Container(
                                          height: 240,
                                          width: double.infinity,
                                          decoration: BoxDecoration(
                                            color: isDark
                                                ? Colors.white
                                                    .withValues(alpha: 0.1)
                                                : theme.primaryColor
                                                    .withValues(alpha: 0.05),
                                            borderRadius:
                                                BorderRadius.circular(30),
                                          ),
                                          child: Center(
                                            child: imageUrl.isNotEmpty
                                                ? ClipRRect(
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                            20),
                                                    child: Image.network(
                                                      imageUrl.startsWith('/')
                                                          ? 'https://teamsanad.com$imageUrl'
                                                          : imageUrl,
                                                      height: 180,
                                                      width: 180,
                                                      fit: BoxFit.contain,
                                                      errorBuilder:
                                                          (_, __, ___) => Icon(
                                                        index == 0
                                                            ? Icons
                                                                .rocket_launch_rounded
                                                            : index == 1
                                                                ? Icons
                                                                    .near_me_rounded
                                                                : Icons
                                                                    .account_balance_wallet_rounded,
                                                        size: 100,
                                                        color: isDark
                                                            ? Colors.white
                                                            : theme
                                                                .primaryColor,
                                                      ),
                                                    ),
                                                  )
                                                : Icon(
                                                    index == 0
                                                        ? Icons
                                                            .rocket_launch_rounded
                                                        : index == 1
                                                            ? Icons
                                                                .near_me_rounded
                                                            : Icons
                                                                .account_balance_wallet_rounded,
                                                    size: 100,
                                                    color: isDark
                                                        ? Colors.white
                                                        : theme.primaryColor,
                                                  ),
                                          ),
                                        ),
                                        const SizedBox(height: 40),
                                      ] else ...[
                                        // في حال كانت صورة خلفية نترك مساحة فارغة علوية
                                        const SizedBox(height: 120),
                                      ],

                                      // Title
                                      Text(
                                        title,
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 24,
                                          fontWeight: FontWeight.w900,
                                          color: titleColor,
                                        ),
                                      ),
                                      const SizedBox(height: 16),

                                      // Subtitle
                                      Text(
                                        subtitle,
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 15,
                                          color: subtitleColor,
                                          height: 1.6,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            )),
                  ],
                ),
              );
            },
          ),

          // Skip Button (عائم فوق الصفحات)
          Positioned(
            top: 16,
            left: 16,
            child: SafeArea(
              child: TextButton(
                onPressed: _finishOnboarding,
                child: Text(
                  'تخطي',
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                    color: topControlColor,
                  ),
                ),
              ),
            ),
          ),

          // Dots & Navigation (عائم فوق الصفحات بالأسفل)
          Positioned(
            bottom: 32,
            left: 32,
            right: 32,
            child: SafeArea(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  // Indicators
                  Row(
                    children: List.generate(
                      _screens.length,
                      (index) => Container(
                        margin: const EdgeInsets.only(right: 6),
                        height: 8,
                        width: _currentPage == index ? 24 : 8,
                        decoration: BoxDecoration(
                          color: _currentPage == index
                              ? activeDotColor
                              : inactiveDotColor,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                    ),
                  ),

                  // Action Button
                  ElevatedButton(
                    onPressed: () {
                      if (_currentPage < _screens.length - 1) {
                        _pageController.nextPage(
                          duration: const Duration(milliseconds: 300),
                          curve: Curves.easeInOut,
                        );
                      } else {
                        _finishOnboarding();
                      }
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor:
                          currentIsDark ? Colors.white : theme.primaryColor,
                      foregroundColor:
                          currentIsDark ? theme.primaryColor : Colors.white,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 24, vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Text(
                      _currentPage == _screens.length - 1
                          ? 'ابدأ الآن'
                          : 'التالي',
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
