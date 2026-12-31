import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/services/socket_service.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';
import 'package:restaurant_app/features/home/screens/order_form_screen.dart';
import 'package:restaurant_app/features/home/screens/order_tracking_screen.dart';
import 'package:restaurant_app/features/home/screens/order_history_screen.dart';
import 'package:restaurant_app/features/home/screens/delivery_prices_screen.dart';
import 'package:restaurant_app/features/home/screens/settings_screen.dart';
import 'package:restaurant_app/core/config/constants.dart';

import 'package:url_launcher/url_launcher.dart';
import 'package:restaurant_app/features/auth/screens/login_screen.dart';
import 'package:restaurant_app/core/services/notification_service.dart';
import 'package:restaurant_app/core/widgets/whatsapp_icon.dart';
import 'package:restaurant_app/features/home/widgets/banner_carousel_widget.dart';
import 'package:restaurant_app/features/home/widgets/quick_order_card.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  Timer? _serviceRetry;
  bool _startingServices = false;
  bool _servicesReady = false;
  bool _openingNotification = false;
  bool _alwaysOnTop = false;
  bool _changingAlwaysOnTop = false;
  NotificationService? _notificationService;
  int _currentIndex = 0;
  final Set<int> _visitedTabs = {0};
  Map<String, dynamic>? _profile;
  StreamSubscription<Map<String, dynamic>>? _approveSub;
  StreamSubscription<Map<String, dynamic>>? _rejectSub;
  String _platformPhone = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _serviceRetry = Timer.periodic(const Duration(seconds: 30), (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) {
        _retryServices();
      }
    });
    _initSocket();
    context.read<OrderBloc>().add(OrderLoadZones());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _retryServices();
  }

  void _retryServices() {
    if (!mounted) return;
    if (!_servicesReady) {
      _initSocket();
    } else {
      final id = _profile?['id']?.toString();
      if (id != null &&
          context.read<ApiService>().isAuthenticated &&
          !context.read<ApiService>().isLoggingOut) {
        context.read<SocketService>().connect(id);
      }
      _notificationService?.syncToken();
    }
  }

  Future<void> _toggleAlwaysOnTop() async {
    if (_changingAlwaysOnTop) return;
    setState(() => _changingAlwaysOnTop = true);
    try {
      final changed = await const MethodChannel('restaurant_app/window')
          .invokeMethod<bool>('setAlwaysOnTop', !_alwaysOnTop);
      if (!mounted) return;
      if (changed == true) {
        setState(() => _alwaysOnTop = !_alwaysOnTop);
      } else {
        throw StateError('Could not change window priority');
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('تعذر تغيير تثبيت النافذة'),
        ));
      }
    } finally {
      if (mounted) setState(() => _changingAlwaysOnTop = false);
    }
  }

  void _initSocket() async {
    if (_startingServices || !mounted) return;
    _startingServices = true;
    final apiService = context.read<ApiService>();
    final socketService = context.read<SocketService>();
    try {
      if (!apiService.isAuthenticated || apiService.isLoggingOut) return;
      final profile = await apiService.getProfile();
      if (!mounted || !apiService.isAuthenticated || apiService.isLoggingOut) {
        return;
      }
      setState(() {
        _profile = profile;
      });
      socketService.connect(profile['id']);

      // تهيئة ومزامنة الإشعارات - تمرير userId مباشرة
      if (defaultTargetPlatform != TargetPlatform.windows) {
        final notificationService = _notificationService ??
            NotificationService(
              apiService,
              onNotificationOpened: _openNotification,
            );
        _notificationService = notificationService;
        await notificationService.init(userId: profile['id'].toString());
      }
      if (!mounted) return;

      // الاستماع لحدث تفعيل الحساب الفوري
      _approveSub ??= socketService.onAccountApproved.listen((data) {
        _showApprovalDialog();
      });

      // الاستماع لحدث رفض الحساب الفوري
      _rejectSub ??= socketService.onAccountRejected.listen((data) {
        _showRejectionDialog(
            data['reason']?.toString() ?? 'تم رفض طلبك من قبل الإدارة');
      });
      _servicesReady = defaultTargetPlatform == TargetPlatform.windows ||
          (_notificationService?.initialized ?? false);
      context.read<OrderBloc>().add(OrderLoadZones());
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to initialize home services: $e');
    } finally {
      _startingServices = false;
    }

    // جلب رقم هاتف الدعم الفني من إعدادات المنصة
    try {
      final settings = await apiService.getPublicSettings();
      if (!mounted) return;
      if (settings['platformPhone'] != null) {
        setState(() {
          _platformPhone = settings['platformPhone'].toString();
        });
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load platform support phone: $e');
    }
  }

  Future<void> _openNotification(Map<String, dynamic> data) async {
    if (!mounted || _openingNotification) return;
    final api = context.read<ApiService>();
    if (!api.isAuthenticated || api.isLoggingOut) return;
    if (data['type'] != 'order_status' && data['orderId'] == null) {
      _initSocket();
      return;
    }
    _openingNotification = true;
    try {
      final orders = await api.getMyOrders();
      if (!mounted || !api.isAuthenticated || api.isLoggingOut) return;
      context.read<OrderBloc>().add(OrderLoadHistory());
      final matches = orders.where((order) =>
          (data['orderId'] != null &&
              order['id'].toString() == data['orderId'].toString()) ||
          (data['orderNumber'] != null &&
              order['orderNumber'].toString() ==
                  data['orderNumber'].toString()));
      if (matches.isEmpty) {
        setState(() => _currentIndex = 1);
        return;
      }
      await Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => Scaffold(
                appBar: AppBar(title: const Text('تفاصيل الطلب')),
                body: SingleChildScrollView(
                    child: OrderTrackingScreen(
                        order: Map<String, dynamic>.from(matches.first))),
              )));
    } catch (_) {
      if (mounted) {
        setState(() => _currentIndex = 1);
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('تعذر تحميل الطلب. تحقق من الاتصال وحاول مجدداً.'),
          duration: Duration(seconds: 3),
        ));
      }
    } finally {
      _openingNotification = false;
    }
  }

  void _openSupportWhatsApp() async {
    final apiService = context.read<ApiService>();
    String phone = _platformPhone.trim();

    try {
      // 1. محاولة جلب رقم هاتف الدعم الخاص بالمحافظة من ملف المطعم
      final profile = await apiService.getProfile();
      if (profile['supportPhone'] != null &&
          profile['supportPhone'].toString().trim().isNotEmpty) {
        phone = profile['supportPhone'].toString().trim();
      } else {
        // 2. البديل الاحتياطي: جلب رقم هاتف منصة الدعم العام من الإعدادات
        final settings = await apiService.getPublicSettings();
        if (settings['platformPhone'] != null &&
            settings['platformPhone'].toString().trim().isNotEmpty) {
          phone = settings['platformPhone'].toString().trim();
        }
      }

      if (mounted && phone.isNotEmpty) {
        setState(() {
          _platformPhone = phone;
        });
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to resolve support phone: $e');
    }

    if (phone.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text(
              'رقم الدعم الفني غير متوفر حالياً في الإعدادات',
              textAlign: TextAlign.center,
              style:
                  TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold),
            ),
            backgroundColor: Colors.orange.shade800,
            behavior: SnackBarBehavior.floating,
            margin: const EdgeInsets.all(16),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        );
      }
      return;
    }
    String clean = phone.replaceAll(RegExp(r'\D'), '');
    if (clean.startsWith('0')) clean = clean.substring(1);
    if (!clean.startsWith('964')) clean = '964$clean';
    final Uri url = Uri.parse('https://wa.me/$clean');
    try {
      if (!await launchUrl(url, mode: LaunchMode.externalApplication)) {
        await launchUrl(url);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text(
              'تعذر فتح تطبيق الواتساب',
              textAlign: TextAlign.center,
              style:
                  TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold),
            ),
            backgroundColor: Colors.redAccent,
            behavior: SnackBarBehavior.floating,
            margin: const EdgeInsets.all(16),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _serviceRetry?.cancel();
    _notificationService?.dispose();
    _approveSub?.cancel();
    _rejectSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthUnauthenticated) {
          Navigator.pushAndRemoveUntil(
            context,
            MaterialPageRoute(builder: (_) => const LoginScreen()),
            (route) => false,
          );
        }
      },
      builder: (context, state) {
        Map<String, dynamic>? currentProfile;
        if (state is AuthAuthenticated) {
          currentProfile = state.user;
        } else {
          currentProfile = _profile;
        }

        // إذا كان الملف الشخصي لم يتم تحميله بعد، نعرض مؤشر تحميل دائري
        if (currentProfile == null) {
          return const Scaffold(
            body: Center(
              child: CircularProgressIndicator(),
            ),
          );
        }

        final isPending = currentProfile['status'] == 'pending';

        return Scaffold(
          appBar: AppBar(
            leadingWidth: 0,
            leading: const SizedBox.shrink(),
            title: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF5C6BC0).withValues(alpha: 0.3),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(19),
                    child: currentProfile['imageUrl'] != null &&
                            currentProfile['imageUrl'].toString().isNotEmpty
                        ? Image.network(
                            AppConstants.formatImageUrl(
                                currentProfile['imageUrl'].toString()),
                            fit: BoxFit.cover,
                            errorBuilder: (context, error, stackTrace) =>
                                _buildLogoPlaceholder(),
                          )
                        : _buildLogoPlaceholder(),
                  ),
                ),
                const SizedBox(width: 10),
                Flexible(child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      currentProfile['name'] ?? 'زون دليفري',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF1E293B),
                        fontFamily: 'Cairo',
                      ),
                    ),
                    Text(
                      isPending
                          ? 'بانتظار المراجعة'
                          : _currentIndex == 0
                              ? 'الرئيسية'
                              : _currentIndex == 1
                                  ? 'سجل الطلبات السابقة'
                                  : _currentIndex == 2
                                      ? 'دليل أسعار التوصيل'
                                      : 'إعدادات الحساب والسياسات',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: Color(0xFF64748B),
                        fontFamily: 'Cairo',
                      ),
                    ),
                  ],
                )),
              ],
            ),
            actions: [
              if (!kIsWeb && defaultTargetPlatform == TargetPlatform.windows)
                IconButton(
                  tooltip: _alwaysOnTop
                      ? 'إلغاء تثبيت النافذة'
                      : 'تثبيت النافذة فوق النوافذ الأخرى',
                  icon: Icon(_alwaysOnTop
                      ? Icons.push_pin
                      : Icons.push_pin_outlined),
                  color: _alwaysOnTop
                      ? const Color(0xFF00A8A8)
                      : const Color(0xFF64748B),
                  onPressed: _changingAlwaysOnTop ? null : _toggleAlwaysOnTop,
                ),
              // ── أيقونة واتساب الدعم الكبيرة وتحتها كلمة "الدعم" ──
              Padding(
                padding: const EdgeInsets.only(
                    left: 12, right: 8, top: 2, bottom: 2),
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: _openSupportWhatsApp,
                    borderRadius: BorderRadius.circular(12),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          WhatsAppIcon(size: 30),
                          SizedBox(height: 1),
                          Text(
                            'الدعم',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF128C7E),
                              fontFamily: 'Cairo',
                              height: 1.0,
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
          body: Column(
            children: [
              Expanded(
                child: IndexedStack(
                  index: _currentIndex,
                  children: [
                    _buildHomeTab(),
                    _visitedTabs.contains(1) ? const OrderHistoryScreen() : const SizedBox.shrink(),
                    _visitedTabs.contains(2) ? const DeliveryPricesScreen() : const SizedBox.shrink(),
                    _visitedTabs.contains(3) ? const SettingsScreen() : const SizedBox.shrink(),
                  ],
                ),
              ),
            ],
          ),
          floatingActionButton: (_currentIndex != 0)
              ? null
              : BlocBuilder<OrderBloc, OrderState>(
                  builder: (context, orderState) {
                    final hasActiveOrders = orderState is OrderReady &&
                        orderState.activeOrders.isNotEmpty;
                    if (!hasActiveOrders) return const SizedBox.shrink();
                    return FloatingActionButton.extended(
                      onPressed: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                              builder: (_) => const OrderFormScreen()),
                        );
                      },
                      backgroundColor: Theme.of(context).primaryColor,
                      elevation: 4,
                      icon: const Icon(Icons.add_circle_outline_rounded,
                          color: Colors.white),
                      label: const Text(
                        'طلب سائق آخر',
                        style: TextStyle(
                            color: Colors.white, fontWeight: FontWeight.bold),
                      ),
                    );
                  },
                ),
          bottomNavigationBar: Container(
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(
                top: BorderSide(color: Color(0xFFEAEAEA), width: 1),
              ),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                child: Row(
                  children: [
                    _buildNavItem(
                      index: 0,
                      icon: Icons.home_outlined,
                      activeIcon: Icons.home_rounded,
                      label: 'الرئيسية',
                    ),
                    _buildNavItem(
                      index: 1,
                      icon: Icons.receipt_long_outlined,
                      activeIcon: Icons.receipt_long_rounded,
                      label: 'الطلبات',
                    ),
                    _buildNavItem(
                      index: 2,
                      icon: Icons.payments_outlined,
                      activeIcon: Icons.payments_rounded,
                      label: 'الأسعار',
                    ),
                    _buildNavItem(
                      index: 3,
                      icon: Icons.settings_outlined,
                      activeIcon: Icons.settings_rounded,
                      label: 'الإعدادات',
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildNavItem({
    required int index,
    required IconData icon,
    required IconData activeIcon,
    required String label,
  }) {
    final isSelected = _currentIndex == index;
    final primaryColor = Theme.of(context).primaryColor;
    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          if (_currentIndex != index) {
            HapticFeedback.selectionClick();
            setState(() {
              _visitedTabs.add(index);
              _currentIndex = index;
            });
          }
        },
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeOutCubic,
              padding: EdgeInsets.symmetric(
                horizontal: isSelected ? 18 : 12,
                vertical: 6,
              ),
              decoration: BoxDecoration(
                color: isSelected
                    ? primaryColor.withValues(alpha: 0.12)
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Icon(
                isSelected ? activeIcon : icon,
                size: 22,
                color: isSelected ? primaryColor : const Color(0xFF94A3B8),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11,
                fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
                color: isSelected ? primaryColor : const Color(0xFF94A3B8),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showApprovalDialog() {
    if (!mounted) return;

    context.read<AuthBloc>().add(AuthCheckRequested());

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (BuildContext context) {
        return AlertDialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          contentPadding: const EdgeInsets.all(24),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 70,
                height: 70,
                decoration: const BoxDecoration(
                  color: Color(0xFFF0FDF4),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check_circle_rounded,
                  color: Color(0xFF16A34A),
                  size: 44,
                ),
              ),
              const SizedBox(height: 20),
              const Text(
                'مبروك!',
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF1E293B),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'تمت الموافقة على حسابك وتنشيطه من قبل الإدارة بنجاح. يمكنك الآن البدء بإرسال طلبات التوصيل للزبائن.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 14,
                  color: Color(0xFF64748B),
                  fontFamily: 'Cairo',
                  height: 1.5,
                ),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.of(context).pop();
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF16A34A),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: const Text(
                    'ابدأ العمل الآن',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: Colors.white,
                      fontFamily: 'Cairo',
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildHomeTab() {
    final authState = context.read<AuthBloc>().state;
    final isPending =
        authState is AuthAuthenticated && authState.user['status'] == 'pending';

    return BlocBuilder<OrderBloc, OrderState>(
      buildWhen: (previous, current) => current is! OrderSubmitted && current is! OrderSubmitting,
      builder: (context, state) {
        if (state is OrderLoading ||
            state is OrderSubmitting ||
            state is OrderSubmitted) {
          return Center(
            child: CircularProgressIndicator(
              valueColor:
                  AlwaysStoppedAnimation<Color>(Theme.of(context).primaryColor),
            ),
          );
        }
        if (state is OrderReady) {
          // قائمة جميع الطلبات النشطة
          if (state.activeOrders.isNotEmpty) {
            return Container(
              color: const Color(0xFFF0F2FA),
              child: RefreshIndicator(
                onRefresh: () async {
                  context.read<OrderBloc>().add(OrderLoadZones());
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(0, 8, 0, 100),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                      child: Row(
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: Color(0xFF10B981),
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            'الطلبات النشطة (${state.activeOrders.length})',
                            style: const TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ],
                      ),
                    ),
                    // بطاقات الطلبات
                    ...state.activeOrders
                        .map((order) => OrderTrackingScreen(order: order)),
                  ],
                ),
              ),
            );
          }

          // إذا كان حساب المطعم قيد المراجعة، نعرض كارت الانضمام المدمج الفاخر مباشرة تحت البانر بدون فراغ علوي كبير
          if (isPending) {
            return RefreshIndicator(
              onRefresh: () async {
                context.read<AuthBloc>().add(AuthCheckRequested());
                context.read<OrderBloc>().add(OrderLoadZones());
              },
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
                  child: Column(
                    children: [
                      // 1. شريط البانر العشرين بالأعلى
                      BannerCarouselWidget(
                          apiService: context.read<ApiService>()),
                      const SizedBox(height: 14),

                      // 2. كارت قيد المراجعة المدمج والأنيق
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: [
                            BoxShadow(
                              color: const Color(0xFF0F172A)
                                  .withValues(alpha: 0.04),
                              blurRadius: 16,
                              offset: const Offset(0, 4),
                            ),
                          ],
                          border: Border.all(
                              color: const Color(0xFFFFEDD5), width: 1.5),
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFFFF7ED),
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(
                                        color: const Color(0xFFFFEDD5)),
                                  ),
                                  child: const Icon(
                                    Icons.verified_user_rounded,
                                    size: 24,
                                    color: Color(0xFFD97706),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                const Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'حسابك قيد المراجعة',
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w900,
                                          color: Color(0xFF0F172A),
                                          fontFamily: 'Cairo',
                                        ),
                                      ),
                                      SizedBox(height: 2),
                                      Text(
                                        'يقوم فريق الإدارة بمراجعة الحساب وتفعيله قريباً',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: Color(0xFF64748B),
                                          fontFamily: 'Cairo',
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 10, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFFFFF7ED),
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(
                                        color: const Color(0xFFFFEDD5)),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Container(
                                        width: 6,
                                        height: 6,
                                        decoration: const BoxDecoration(
                                          color: Color(0xFFF59E0B),
                                          shape: BoxShape.circle,
                                        ),
                                      ),
                                      const SizedBox(width: 6),
                                      const Text(
                                        'قيد التدقيق',
                                        style: TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 11,
                                          fontWeight: FontWeight.bold,
                                          color: Color(0xFFD97706),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),

                            // شريط المراحل السريع والمدمج
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 12, vertical: 8),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF8FAFC),
                                borderRadius: BorderRadius.circular(14),
                                border:
                                    Border.all(color: const Color(0xFFF1F5F9)),
                              ),
                              child: Row(
                                children: [
                                  _buildStepProgressItem(
                                    icon: Icons.check_circle_rounded,
                                    title: 'التسجيل',
                                    isCompleted: true,
                                    isCurrent: false,
                                  ),
                                  Expanded(
                                    child: Container(
                                      height: 2,
                                      margin: const EdgeInsets.symmetric(
                                          horizontal: 4),
                                      color: const Color(0xFFF59E0B),
                                    ),
                                  ),
                                  _buildStepProgressItem(
                                    icon: Icons.timelapse_rounded,
                                    title: 'المراجعة',
                                    isCompleted: false,
                                    isCurrent: true,
                                  ),
                                  Expanded(
                                    child: Container(
                                      height: 2,
                                      margin: const EdgeInsets.symmetric(
                                          horizontal: 4),
                                      color: const Color(0xFFE2E8F0),
                                    ),
                                  ),
                                  _buildStepProgressItem(
                                    icon: Icons.rocket_launch_rounded,
                                    title: 'التفعيل',
                                    isCompleted: false,
                                    isCurrent: false,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          }

          // لا يوجد طلب نشط - عرض التصميم البسيط والنظيف بالكامل
          return RefreshIndicator(
            onRefresh: () async {
              context.read<AuthBloc>().add(AuthCheckRequested());
              context.read<OrderBloc>().add(OrderLoadZones());
            },
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              child: Column(
                children: [
                  BannerCarouselWidget(apiService: context.read<ApiService>()),
                  QuickOrderCard(zones: state.zones, isSubmitting: state.isSubmitting),
                ],
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: () async {
            context.read<OrderBloc>().add(OrderLoadZones());
          },
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Container(
              constraints: BoxConstraints(
                  minHeight: MediaQuery.of(context).size.height - 200),
              alignment: Alignment.center,
              padding: const EdgeInsets.all(32),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      shape: BoxShape.circle,
                      border: Border.all(
                          color: const Color(0xFFFCA5A5), width: 1.5),
                    ),
                    child: const Icon(Icons.error_outline_rounded,
                        size: 44, color: Color(0xFFEF4444)),
                  ),
                  const SizedBox(height: 20),
                  const Text(
                    'فشل تحميل الطلبات',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF1E293B),
                      fontFamily: 'Cairo',
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'يرجى التأكد من الاتصال بالإنترنت ثم الضغط على زر إعادة المحاولة',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13,
                      color: Color(0xFF64748B),
                      fontFamily: 'Cairo',
                    ),
                  ),
                  const SizedBox(height: 24),
                  ElevatedButton.icon(
                    onPressed: () {
                      context.read<OrderBloc>().add(OrderLoadZones());
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Theme.of(context).primaryColor,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 24, vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    icon: const Icon(Icons.refresh_rounded, size: 20),
                    label: const Text(
                      'إعادة المحاولة',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        fontFamily: 'Cairo',
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildLogoPlaceholder() {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF5C6BC0), Color(0xFF3F51B5)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(
        child: Text(
          _profile?['name'] != null && _profile!['name'].toString().isNotEmpty
              ? _profile!['name'].toString().substring(0, 1).toUpperCase()
              : 'R',
          style: const TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w900,
            fontSize: 15,
            fontFamily: 'Cairo',
          ),
        ),
      ),
    );
  }

  void _showRejectionDialog(String reason) {
    if (!mounted) return;
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Row(
          children: [
            Icon(Icons.cancel_rounded, color: Colors.red, size: 28),
            SizedBox(width: 8),
            Text(
              'تم رفض طلب التسجيل',
              style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontFamily: 'Cairo',
                  fontSize: 18),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'نأسف، لقد تم رفض طلب تسجيل حسابك من قبل الإدارة.',
              style: TextStyle(fontFamily: 'Cairo', fontSize: 14),
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.red.shade50,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: Colors.red.shade200),
              ),
              child: Text(
                'سبب الرفض: $reason',
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  color: Color(0xFFC53030),
                  fontSize: 13,
                ),
              ),
            ),
          ],
        ),
        actions: [
          Center(
            child: ElevatedButton(
              onPressed: () {
                Navigator.of(ctx).pop();
                context.read<AuthBloc>().add(AuthLogoutRequested());
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.red,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text(
                'العودة لشاشة الدخول',
                style: TextStyle(
                    fontFamily: 'Cairo',
                    color: Colors.white,
                    fontWeight: FontWeight.bold),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStepProgressItem({
    required IconData icon,
    required String title,
    required bool isCompleted,
    required bool isCurrent,
  }) {
    final color = isCompleted
        ? const Color(0xFF10B981)
        : isCurrent
            ? const Color(0xFFF59E0B)
            : const Color(0xFF94A3B8);

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 20, color: color),
        const SizedBox(height: 4),
        Text(
          title,
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 11,
            fontWeight:
                isCurrent || isCompleted ? FontWeight.bold : FontWeight.w500,
            color: color,
          ),
        ),
      ],
    );
  }
}

class RectangleStreetRoadPainter extends CustomPainter {
  final Color roadColor;
  final Color dashColor;
  RectangleStreetRoadPainter(
      {required this.roadColor, required this.dashColor});

  @override
  void paint(Canvas canvas, Size size) {
    final width = size.width;
    final height = size.height;

    // 1. مسار الشارع المستطيلي الإحاطي منحني الزوايا
    final rectPath = Path();
    final RRect rrect = RRect.fromRectAndRadius(
      Rect.fromLTWH(14, 14, width - 28, height - 28),
      const Radius.circular(28),
    );
    rectPath.addRRect(rrect);

    // رسم هيكل الشارع المستطيلي العريض
    final outerRoadPaint = Paint()
      ..color = roadColor.withValues(alpha: 0.15)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 38
      ..strokeCap = StrokeCap.round;

    canvas.drawPath(rectPath, outerRoadPaint);

    final innerRoadPaint = Paint()
      ..color = roadColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 24
      ..strokeCap = StrokeCap.round;

    canvas.drawPath(rectPath, innerRoadPaint);

    // 2. خط الشارع المتقطع الأبيض الناصع المحيط بالمستطيل بالكامل
    final dashPaint = Paint()
      ..color = dashColor
      ..strokeWidth = 3.0
      ..style = PaintingStyle.stroke;

    const dashWidth = 8.0;
    const dashSpace = 6.0;

    for (var pathMetric in rectPath.computeMetrics()) {
      double distance = 0.0;
      while (distance < pathMetric.length) {
        canvas.drawPath(
          pathMetric.extractPath(distance, distance + dashWidth),
          dashPaint,
        );
        distance += dashWidth + dashSpace;
      }
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
