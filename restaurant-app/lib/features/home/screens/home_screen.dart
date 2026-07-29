import 'dart:async';
import 'package:flutter/material.dart';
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

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _currentIndex = 0;
  Map<String, dynamic>? _profile;
  StreamSubscription<Map<String, dynamic>>? _approveSub;
  StreamSubscription<Map<String, dynamic>>? _rejectSub;
  String _platformPhone = '';

  @override
  void initState() {
    super.initState();
    NotificationService.requestPermissionExplicitly();
    _initSocket();
    context.read<OrderBloc>().add(OrderLoadZones());
  }

  void _initSocket() async {
    final apiService = context.read<ApiService>();
    final socketService = context.read<SocketService>();
    try {
      final profile = await apiService.getProfile();
      setState(() {
        _profile = profile;
      });
      socketService.connect(profile['id']);

      // تهيئة ومزامنة الإشعارات - تمرير userId مباشرة
      final notificationService = NotificationService(apiService);
      await notificationService.init(userId: profile['id'].toString());

      // الاستماع لحدث تفعيل الحساب الفوري
      _approveSub = socketService.onAccountApproved.listen((data) {
        _showApprovalDialog();
      });

      // الاستماع لحدث رفض الحساب الفوري
      _rejectSub = socketService.onAccountRejected.listen((data) {
        _showRejectionDialog(
            data['reason']?.toString() ?? 'تم رفض طلبك من قبل الإدارة');
      });
    } catch (_) {}

    // جلب رقم هاتف الدعم الفني من إعدادات المنصة
    try {
      final settings = await apiService.getPublicSettings();
      if (settings['platformPhone'] != null) {
        setState(() {
          _platformPhone = settings['platformPhone'].toString();
        });
      }
    } catch (_) {}
  }

  void _openSupportWhatsApp() async {
    final apiService = context.read<ApiService>();
    String phone = _platformPhone.trim();

    try {
      // جلب رقم هاتف منصة الدعم الفني مباشرة وبشكل لحظي عند الضغط
      final settings = await apiService.getPublicSettings();
      if (settings['platformPhone'] != null &&
          settings['platformPhone'].toString().trim().isNotEmpty) {
        phone = settings['platformPhone'].toString().trim();
        if (mounted) {
          setState(() {
            _platformPhone = phone;
          });
        }
      }
    } catch (_) {}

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
                        color: const Color(0xFF5C6BC0).withOpacity(0.3),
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
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      currentProfile['name'] ?? 'تيم السند',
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
                      style: const TextStyle(
                        fontSize: 11,
                        color: Color(0xFF64748B),
                        fontFamily: 'Cairo',
                      ),
                    ),
                  ],
                ),
              ],
            ),
            actions: [
              // ── أيقونة واتساب الدعم الكبيرة وتحتها كلمة "الدعم" ──
              Padding(
                padding: const EdgeInsets.only(left: 12, right: 8, top: 2, bottom: 2),
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: _openSupportWhatsApp,
                    borderRadius: BorderRadius.circular(12),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: const [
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
                    const OrderHistoryScreen(),
                    const DeliveryPricesScreen(),
                    const SettingsScreen(),
                  ],
                ),
              ),
            ],
          ),
          floatingActionButton: (_currentIndex != 0)
              ? null
              : FloatingActionButton.extended(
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
                    'طلب سائق جديد',
                    style: TextStyle(
                        color: Colors.white, fontWeight: FontWeight.bold),
                  ),
                ),
          bottomNavigationBar: Container(
            decoration: BoxDecoration(
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withOpacity(0.04),
                  blurRadius: 20,
                  offset: const Offset(0, -4),
                ),
              ],
            ),
            child: BottomNavigationBar(
              currentIndex: _currentIndex,
              onTap: (index) => setState(() => _currentIndex = index),
              selectedItemColor: Theme.of(context).primaryColor,
              unselectedItemColor: const Color(0xFF94A3B8),
              selectedLabelStyle:
                  const TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
              unselectedLabelStyle:
                  const TextStyle(fontWeight: FontWeight.w500, fontSize: 12),
              backgroundColor: Colors.white,
              elevation: 0,
              type: BottomNavigationBarType.fixed,
              items: const [
                BottomNavigationBarItem(
                  icon: Icon(Icons.dashboard_outlined),
                  activeIcon: Icon(Icons.dashboard_rounded),
                  label: 'الرئيسية',
                ),
                BottomNavigationBarItem(
                  icon: Icon(Icons.history_toggle_off_rounded),
                  activeIcon: Icon(Icons.history_rounded),
                  label: 'سجل الطلبات',
                ),
                BottomNavigationBarItem(
                  icon: Icon(Icons.delivery_dining_outlined),
                  activeIcon: Icon(Icons.delivery_dining_rounded),
                  label: 'أسعار التوصيل',
                ),
                BottomNavigationBarItem(
                  icon: Icon(Icons.settings_outlined),
                  activeIcon: Icon(Icons.settings_rounded),
                  label: 'الإعدادات',
                ),
              ],
            ),
          ),
        );
      },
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
                'مبروك! 🎉',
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
    final businessType = authState is AuthAuthenticated
        ? authState.user['businessType']?.toString()
        : null;

    return BlocBuilder<OrderBloc, OrderState>(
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
                    // رأس الصفحة
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFF5C6BC0).withOpacity(0.1),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Icon(Icons.radar_rounded,
                                color: Color(0xFF5C6BC0), size: 18),
                          ),
                          const SizedBox(width: 10),
                          const Text(
                            'الطلبات النشطة',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E293B),
                              fontFamily: 'Cairo',
                            ),
                          ),
                          const Spacer(),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 4),
                            decoration: BoxDecoration(
                              color: const Color(0xFF5C6BC0).withOpacity(0.1),
                              borderRadius: BorderRadius.circular(20),
                            ),
                            child: Text(
                              '${state.activeOrders.length} طلب',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF5C6BC0),
                                fontFamily: 'Cairo',
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    // بطاقات الطلبات النشطة
                    ...state.activeOrders
                        .map((order) => OrderTrackingScreen(order: order)),
                  ],
                ),
              ),
            );
          }

          // لا يوجد طلب نشط
          return RefreshIndicator(
            onRefresh: () async {
              context.read<AuthBloc>().add(AuthCheckRequested());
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
                    Image.asset(
                      'assets/images/logo.png',
                      height: 180,
                      width: 180,
                      fit: BoxFit.contain,
                    ),
                    const SizedBox(height: 32),
                    Text(
                      isPending
                          ? 'حسابك قيد المراجعة والتدقيق ⌛'
                          : 'لا يوجد طلب نشط حالياً',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1E293B),
                        fontFamily: 'Cairo',
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      isPending
                          ? 'لقد تم تقديم معلومات ${businessType == 'مطعم' ? 'مطعمك' : businessType == 'بقالة' ? 'بقالتك' : businessType == 'مكتبة' ? 'مكتبتك' : businessType == 'ماركت' ? 'متجرك' : 'نشاطك التجاري'} بنجاح. حسابك الآن في حالة المراجعة بانتظار موافقة الإدارة لتتمكن من إرسال وتوصيل طلباتك للزبائن.'
                          : 'اضغط على زر "طلب سائق جديد" أسفل الشاشة لإرسال طلب شحن وتوصيل فوري',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13.5,
                        color: Color(0xFF64748B),
                        fontFamily: 'Cairo',
                        height: 1.6,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }

        return Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline_rounded,
                  size: 48, color: Colors.red),
              const SizedBox(height: 16),
              const Text(
                'فشل تحميل الطلبات',
                style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF1E293B)),
              ),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                onPressed: () {
                  context.read<OrderBloc>().add(OrderLoadZones());
                },
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('إعادة المحاولة'),
              ),
            ],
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

  void _showPendingAlert() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Row(
          children: [
            Icon(Icons.warning_amber_rounded,
                color: Color(0xFFD97706), size: 28),
            SizedBox(width: 10),
            Text(
              'الحساب قيد المراجعة',
              style: TextStyle(
                fontWeight: FontWeight.bold,
                fontFamily: 'Cairo',
                fontSize: 18,
              ),
            ),
          ],
        ),
        content: const Text(
          'حسابك قيد المراجعة حالياً من قبل الإدارة. يرجى الانتظار لحين تفعيل الحساب لتتمكن من إرسال طلبات جديدة وتتبع السائقين.',
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 14,
            height: 1.5,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text(
              'حسناً',
              style: TextStyle(
                fontFamily: 'Cairo',
                fontWeight: FontWeight.bold,
                fontSize: 15,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
