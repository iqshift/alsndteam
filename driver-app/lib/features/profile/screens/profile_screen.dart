import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/notification_service.dart';
import 'package:driver_app/core/utils/price_formatter.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:driver_app/features/profile/widgets/driver_policy_bottom_sheet.dart';
import 'package:url_launcher/url_launcher.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen>
    with WidgetsBindingObserver {
  Map<String, dynamic>? _profile;
  bool _uploadingPhoto = false;
  bool _batteryOptimizationIgnored = true;

  String _selectedPeriod = 'today'; // 'today', 'yesterday', 'week', 'month'
  bool _loadingStats = false;
  int _completedOrdersCount = 0;
  double _netEarnings = 0.0;

  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadProfileData();
    _loadStatsData(_selectedPeriod);
    _refreshBatteryStatus();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshBatteryStatus();
    }
  }

  Future<void> _refreshBatteryStatus() async {
    final ignored = await NotificationService.isBatteryOptimizationIgnored();
    if (mounted) {
      setState(() => _batteryOptimizationIgnored = ignored);
    }
  }

  Future<void> _loadProfileData() async {
    final apiService = context.read<ApiService>();
    try {
      final cached = await apiService.getCachedUser();
      if (cached != null && mounted) {
        setState(() {
          _profile = cached;
        });
      }
      final fresh = await apiService.getProfile();
      if (mounted) {
        setState(() {
          _profile = fresh;
        });
        await apiService.saveCachedUser(fresh);
      }
    } catch (_) {}
  }

  Future<void> _loadStatsData(String period) async {
    setState(() {
      _selectedPeriod = period;
      _loadingStats = true;
    });

    final apiService = context.read<ApiService>();
    try {
      final stats = await apiService.getDriverStats(period);
      if (mounted) {
        setState(() {
          _completedOrdersCount =
              int.tryParse(stats['completedOrdersCount']?.toString() ?? '0') ??
                  0;
          _netEarnings =
              double.tryParse(stats['netEarnings']?.toString() ?? '0') ?? 0.0;
          _loadingStats = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingStats = false);
      }
    }
  }

  Future<void> _pickAndUploadImage(ImageSource source) async {
    try {
      final pickedFile = await _picker.pickImage(
        source: source,
        maxWidth: 1000,
        maxHeight: 1000,
        imageQuality: 85,
      );

      if (pickedFile == null) return;

      setState(() => _uploadingPhoto = true);

      if (!mounted) return;
      final apiService = context.read<ApiService>();
      await apiService.updateProfilePhoto(pickedFile.path);

      // إعادة تحميل الملف الشخصي لتحديث الصورة فورياً
      final updatedProfile = await apiService.getProfile();
      await apiService.saveCachedUser(updatedProfile);

      if (mounted) {
        setState(() {
          _profile = updatedProfile;
          _uploadingPhoto = false;
        });

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text(
              'تم تحديث صورة الملف الشخصي بنجاح',
              textAlign: TextAlign.center,
              style: TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  color: Colors.white),
            ),
            backgroundColor: const Color(0xFF10B981),
            behavior: SnackBarBehavior.floating,
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _uploadingPhoto = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: const Text(
              'تعذر تحديث الصورة، يرجى المحاولة مرة أخرى',
              textAlign: TextAlign.center,
              style: TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  color: Colors.white),
            ),
            backgroundColor: const Color(0xFFEF4444),
            behavior: SnackBarBehavior.floating,
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        );
      }
    }
  }

  void _showImagePickerModal() {
    showModalBottomSheet(
      context: context,
      backgroundColor: Theme.of(context).cardColor,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 20, horizontal: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.grey.shade300,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                const SizedBox(height: 16),
                Text(
                  'تغيير صورة الملف الشخصي',
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: Theme.of(context).colorScheme.onSurface,
                  ),
                ),
                const SizedBox(height: 20),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    _buildPickerOption(
                      icon: Icons.photo_library_rounded,
                      label: 'معرض الصور',
                      color: const Color(0xFF3B82F6),
                      onTap: () {
                        Navigator.pop(context);
                        _pickAndUploadImage(ImageSource.gallery);
                      },
                    ),
                    _buildPickerOption(
                      icon: Icons.camera_alt_rounded,
                      label: 'الكاميرا',
                      color: Theme.of(context).primaryColor,
                      onTap: () {
                        Navigator.pop(context);
                        _pickAndUploadImage(ImageSource.camera);
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 10),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildPickerOption({
    required IconData icon,
    required String label,
    required Color color,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        children: [
          Container(
            width: 60,
            height: 60,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.1),
              shape: BoxShape.circle,
              border:
                  Border.all(color: color.withValues(alpha: 0.3), width: 1.5),
            ),
            child: Icon(icon, color: color, size: 28),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: Color(0xFF334155),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final primaryColor = theme.primaryColor;
    final surface0 = isDark ? const Color(0xFF0F172A) : const Color(0xFFF8FAFC);
    final surface1 = isDark ? const Color(0xFF1E293B) : const Color(0xFFFFFFFF);
    final surface2 = isDark ? const Color(0xFF0F172A) : const Color(0xFFF1F5F9);
    final borderSubtle =
        isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);
    final ink1 = isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A);
    final ink2 = isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569);
    final ink3 = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    final photoPath = _profile?['photo']?.toString();
    final String? photoUrl = (photoPath != null && photoPath.isNotEmpty)
        ? '${AppConstants.socketUrl}$photoPath'
        : null;

    return Scaffold(
      backgroundColor: surface0,
      appBar: AppBar(
        backgroundColor: surface1,
        surfaceTintColor: Colors.transparent,
        scrolledUnderElevation: 0,
        elevation: 0,
        centerTitle: false,
        shape: Border(bottom: BorderSide(color: borderSubtle, width: 1)),
        title: Text(
          'الملف الشخصي والتقارير',
          style: TextStyle(
            fontFamily: 'Cairo',
            fontWeight: FontWeight.w800,
            fontSize: 18,
            color: ink1,
          ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await _loadProfileData();
          await _loadStatsData(_selectedPeriod);
          await _refreshBatteryStatus();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // ─── كرت بطاقة الملف الشخصي (Surface 1 + 1px Border) ───
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: surface1,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: borderSubtle, width: 1),
                ),
                child: Row(
                  children: [
                    Stack(
                      alignment: Alignment.bottomLeft,
                      children: [
                        Container(
                          width: 72,
                          height: 72,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: surface2,
                            border: Border.all(color: borderSubtle, width: 1.5),
                          ),
                          child: ClipOval(
                            child: _uploadingPhoto
                                ? Container(
                                    color: surface1,
                                    child: Center(
                                      child: SizedBox(
                                        width: 24,
                                        height: 24,
                                        child: CircularProgressIndicator(
                                          color: primaryColor,
                                          strokeWidth: 2.5,
                                        ),
                                      ),
                                    ),
                                  )
                                : photoUrl != null
                                    ? Image.network(
                                        photoUrl,
                                        fit: BoxFit.cover,
                                        errorBuilder:
                                            (context, error, stackTrace) =>
                                                Icon(
                                          Icons.person_rounded,
                                          size: 36,
                                          color: primaryColor,
                                        ),
                                      )
                                    : Container(
                                        color:
                                            primaryColor.withValues(alpha: 0.1),
                                        child: Icon(
                                          Icons.person_rounded,
                                          size: 36,
                                          color: primaryColor,
                                        ),
                                      ),
                          ),
                        ),
                        // زر الكاميرا للتعديل (صلب بدون ظل)
                        GestureDetector(
                          onTap: _uploadingPhoto ? null : _showImagePickerModal,
                          child: Container(
                            width: 28,
                            height: 28,
                            decoration: BoxDecoration(
                              color: primaryColor,
                              shape: BoxShape.circle,
                              border: Border.all(color: surface1, width: 2),
                            ),
                            child: const Icon(
                              Icons.camera_alt_rounded,
                              color: Colors.white,
                              size: 14,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _profile?['name'] ?? 'شريك التوصيل',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: ink1,
                              height: 1.3,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              Icon(Icons.phone_rounded, size: 13, color: ink3),
                              const SizedBox(width: 4),
                              Text(
                                _profile?['phone'] ?? '',
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13,
                                  color: ink2,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 8, vertical: 4),
                            decoration: BoxDecoration(
                              color: const Color(0xFF10B981)
                                  .withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.check_circle_rounded,
                                    color: Color(0xFF10B981), size: 13),
                                SizedBox(width: 4),
                                Text(
                                  'حساب مفعل ونشط',
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: Color(0xFF047857),
                                  ),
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

              const SizedBox(height: 24),

              // ─── قسم التقارير المالية والإحصائيات ───
              Text(
                'تقارير الأداء والأرباح الصافية',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink1,
                  height: 1.3,
                ),
              ),
              const SizedBox(height: 12),

              // ─── أزرار الفلتر الزمني (Surface 2 + 12px Radius) ───
              Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: surface2,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: borderSubtle, width: 1),
                ),
                child: Row(
                  children: [
                    _buildPeriodFilterTab('اليوم', 'today', primaryColor),
                    _buildPeriodFilterTab('البارحة', 'yesterday', primaryColor),
                    _buildPeriodFilterTab('هذا الأسبوع', 'week', primaryColor),
                    _buildPeriodFilterTab('هذا الشهر', 'month', primaryColor),
                  ],
                ),
              ),

              const SizedBox(height: 16),

              // ─── كروت الإحصائيات (Surface 1 + 1px Border, 8pt Grid) ───
              if (_loadingStats)
                Container(
                  height: 136,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: surface1,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: borderSubtle),
                  ),
                  child: CircularProgressIndicator(color: primaryColor),
                )
              else
                Row(
                  children: [
                    // كارت الطلبات الناجحة
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: surface1,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderSubtle, width: 1),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: const Color(0xFF10B981)
                                    .withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(
                                Icons.check_circle_rounded,
                                color: Color(0xFF10B981),
                                size: 22,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Text(
                              '$_completedOrdersCount',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 22,
                                fontWeight: FontWeight.w800,
                                color: ink1,
                                height: 1.2,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'الطلبات الناجحة',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: ink3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(width: 8),

                    // كارت أرباح التوصيل الصافية للسائق
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: surface1,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderSubtle, width: 1),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: primaryColor.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(
                                Icons.account_balance_wallet_rounded,
                                color: primaryColor,
                                size: 22,
                              ),
                            ),
                            const SizedBox(height: 12),
                            FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                PriceFormatter.formatWithCurrency(_netEarnings),
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: primaryColor,
                                  height: 1.2,
                                ),
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'صافي الأرباح',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: ink3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              const SizedBox(height: 24),

              // ─── عنوان قسم الإعدادات والسياسات ───
              Text(
                'الإعدادات والسياسات',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ink1,
                  height: 1.3,
                ),
              ),
              const SizedBox(height: 12),

              // ─── قائمة الإعدادات والسياسات (Surface 1 + 1px Border) ───
              Container(
                decoration: BoxDecoration(
                  color: surface1,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: borderSubtle, width: 1),
                ),
                child: Column(
                  children: [
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 4),
                      onTap: () async {
                        await NotificationService
                            .requestBatteryOptimizationExemption();
                        await Future<void>.delayed(
                            const Duration(milliseconds: 500));
                        await _refreshBatteryStatus();
                      },
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: (_batteryOptimizationIgnored
                                  ? const Color(0xFF10B981)
                                  : const Color(0xFFF59E0B))
                              .withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(
                          Icons.battery_charging_full_rounded,
                          color: _batteryOptimizationIgnored
                              ? const Color(0xFF10B981)
                              : const Color(0xFFD97706),
                          size: 20,
                        ),
                      ),
                      title: Text(
                        'تجاهل تحسينات البطارية',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: ink1,
                        ),
                      ),
                      subtitle: Text(
                        _batteryOptimizationIgnored
                            ? 'مفعّل — الإشعارات والـ GPS يعملان بالخلفية'
                            : 'اضغط هنا لضمان وصول الطلبات عند قفل الشاشة',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11,
                          color: _batteryOptimizationIgnored
                              ? const Color(0xFF10B981)
                              : const Color(0xFFD97706),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      trailing: _batteryOptimizationIgnored
                          ? const Icon(Icons.check_circle_rounded,
                              size: 20, color: Color(0xFF10B981))
                          : Icon(Icons.arrow_forward_ios_rounded,
                              size: 16, color: ink3),
                    ),
                    Divider(height: 1, thickness: 1, color: borderSubtle),
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 4),
                      onTap: () => _showPolicyModal(true),
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: primaryColor.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(Icons.description_outlined,
                            color: primaryColor, size: 20),
                      ),
                      title: Text(
                        'شروط وأحكام الاستخدام',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: ink1,
                        ),
                      ),
                      trailing: Icon(Icons.arrow_forward_ios_rounded,
                          size: 16, color: ink3),
                    ),
                    Divider(height: 1, thickness: 1, color: borderSubtle),
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 4),
                      onTap: () => _showPolicyModal(false),
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: primaryColor.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(Icons.privacy_tip_outlined,
                            color: primaryColor, size: 20),
                      ),
                      title: Text(
                        'سياسة الخصوصية وحماية البيانات',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: ink1,
                        ),
                      ),
                      trailing: Icon(Icons.arrow_forward_ios_rounded,
                          size: 16, color: ink3),
                    ),
                    Divider(height: 1, thickness: 1, color: borderSubtle),
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 4),
                      onTap: () => _showDeleteAccountDialog(),
                      leading: Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: const Color(0xFFEF4444).withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(Icons.delete_forever_outlined,
                            color: Color(0xFFEF4444), size: 20),
                      ),
                      title: const Text(
                        'طلب حذف الحساب',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: Color(0xFFEF4444),
                        ),
                      ),
                      subtitle: Text(
                        'تقديم طلب لإلغاء وتصفير بيانات حسابك نهائياً',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 11,
                          color: ink3,
                        ),
                      ),
                      trailing: Icon(Icons.arrow_forward_ios_rounded,
                          size: 16, color: ink3),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),

              // ─── زر تسجيل الخروج (زر صلب متسق بدون ظل) ───
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton.icon(
                  onPressed: () {
                    final orders = context.read<OrderBloc>().state;
                    if (orders is OrderActive &&
                        orders.activeOrders.isNotEmpty) {
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
                          content: Text('أكمل الطلب الحالي قبل تسجيل الخروج')));
                      return;
                    }
                    context.read<AuthBloc>().add(AuthLogoutRequested());
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: isDark
                        ? const Color(0xFFEF4444).withValues(alpha: 0.15)
                        : const Color(0xFFFEF2F2),
                    foregroundColor: const Color(0xFFEF4444),
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                      side: BorderSide(
                        color: const Color(0xFFEF4444).withValues(alpha: 0.25),
                      ),
                    ),
                  ),
                  icon: const Icon(Icons.logout_rounded, size: 20),
                  label: const Text(
                    'تسجيل الخروج',
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.w700,
                      fontSize: 14,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }

  void _showDeleteAccountDialog() async {
    final uri = Uri.parse('https://teamsanad.com/delete-account');
    try {
      final launched =
          await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!launched) {
        await launchUrl(uri, mode: LaunchMode.platformDefault);
      }
    } catch (_) {
      try {
        await launchUrl(uri, mode: LaunchMode.inAppWebView);
      } catch (_) {}
    }
  }

  void _showPolicyModal(bool isTerms) {
    DriverPolicyBottomSheet.show(context, isTerms: isTerms);
  }

  Widget _buildPeriodFilterTab(
      String title, String periodKey, Color primaryColor) {
    final bool isSelected = _selectedPeriod == periodKey;
    return Expanded(
      child: GestureDetector(
        onTap: () => _loadStatsData(periodKey),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: isSelected ? primaryColor : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 11,
              fontWeight: isSelected ? FontWeight.w700 : FontWeight.w600,
              color: isSelected ? Colors.white : const Color(0xFF64748B),
            ),
          ),
        ),
      ),
    );
  }
}

class _DriverPolicyBottomSheet extends StatefulWidget {
  final bool isTerms;
  final Color primaryColor;

  const _DriverPolicyBottomSheet({
    required this.isTerms,
    required this.primaryColor,
  });

  @override
  State<_DriverPolicyBottomSheet> createState() =>
      _DriverPolicyBottomSheetState();
}

class _DriverPolicyBottomSheetState extends State<_DriverPolicyBottomSheet> {
  bool _loading = true;
  String _content = '';

  @override
  void initState() {
    super.initState();
    _fetchPolicy();
  }

  Future<void> _fetchPolicy() async {
    try {
      final apiService = context.read<ApiService>();
      final data = await apiService.getPublicSettings();
      setState(() {
        _content = widget.isTerms
            ? (data['driverTermsOfService'] ?? data['termsOfUse'] ?? '')
            : (data['driverPrivacyPolicy'] ?? data['privacyPolicy'] ?? '');
      });
    } catch (_) {}
    setState(() => _loading = false);
  }

  String _cleanHtml(String html) {
    return html
        .replaceAll(RegExp(r'<br\s*/?>'), '\n')
        .replaceAll(RegExp(r'</p>'), '\n\n')
        .replaceAll(RegExp(r'</li>'), '\n')
        .replaceAll(RegExp(r'<[^>]*>'), '')
        .replaceAll('&nbsp;', ' ')
        .replaceAll('&quot;', '"')
        .replaceAll('&amp;', '&')
        .trim();
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.isTerms
        ? 'شروط وأحكام استخدام السائق'
        : 'سياسة الخصوصية للكباتن';

    return Container(
      height: MediaQuery.of(context).size.height * 0.75,
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  fontFamily: 'Cairo',
                  color: Color(0xFF0F172A),
                ),
              ),
              IconButton(
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const Divider(),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: SelectableText(
                      _cleanHtml(_content),
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontFamily: 'Cairo',
                        height: 1.7,
                        color: Color(0xFF334155),
                      ),
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}
