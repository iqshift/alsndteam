import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/core/config/constants.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/features/auth/widgets/registration_location_map.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';
import 'package:url_launcher/url_launcher.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  Map<String, dynamic>? _profile;
  bool _openingLocation = false;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    try {
      final apiService = context.read<ApiService>();
      final profile = await apiService.getProfile();
      if (!mounted) return;
      setState(() {
        _profile = profile;
      });
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load restaurant profile: $e');
    }
  }

  Future<void> _handleUpdateLocation() async {
    if (_openingLocation) return;
    _openingLocation = true;
    final api = context.read<ApiService>();
    Map<String, dynamic> profile;
    try {
      profile = await api.getProfile();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          duration: Duration(seconds: 3),
          content:
              Text('تعذر تحميل الموقع المحفوظ. تحقق من الاتصال وأعد المحاولة.'),
        ));
      }
      return;
    } finally {
      _openingLocation = false;
    }
    if (!mounted) return;
    setState(() => _profile = profile);
    final lat = double.tryParse(profile['lat']?.toString() ?? '');
    final lng = double.tryParse(profile['lng']?.toString() ?? '');
    LatLng? selected = lat != null &&
            lng != null &&
            lat.isFinite &&
            lng.isFinite &&
            lat.abs() <= 90 &&
            lng.abs() <= 180
        ? LatLng(lat, lng)
        : null;
    final center = selected ?? const LatLng(33.3152, 44.3661);
    var saving = false;
    final orderState = context.read<OrderBloc>().state;
    final searchHints = orderState is OrderReady
        ? orderState.zones
            .map((zone) => zone['name']?.toString() ?? '')
            .where((name) => name.isNotEmpty)
            .toList()
        : <String>[];
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(
      builder: (routeContext) => StatefulBuilder(
        builder: (context, update) => PopScope(
          canPop: !saving,
          child: Scaffold(
            body: RegistrationLocationMap(
              initialCenter: center,
              selectedLocation: selected,
              submitting: saving,
              searchHints: searchHints,
              submitLabel: 'تأكيد الموقع وحفظ التحديث',
              onSelected: (point) => update(() => selected = point),
              onBack: () => Navigator.of(routeContext).pop(),
              onSubmit: () async {
                if (saving || selected == null) return;
                final point = selected!;
                update(() => saving = true);
                try {
                  await api.updateLocation(
                      lat: point.latitude, lng: point.longitude);
                  if (routeContext.mounted) {
                    Navigator.of(routeContext).pop(true);
                  }
                } catch (_) {
                  if (!routeContext.mounted) return;
                  update(() => saving = false);
                  ScaffoldMessenger.of(context)
                    ..hideCurrentSnackBar()
                    ..showSnackBar(const SnackBar(
                      duration: Duration(seconds: 3),
                      persist: false,
                      content: Text(
                          'تعذر حفظ الموقع. تحقق من الاتصال وأعد المحاولة.'),
                    ));
                }
              },
            ),
          ),
        ),
      ),
    ));
    if (!mounted || saved != true) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(
        duration: Duration(seconds: 3),
        persist: false,
        content: Text('تم تحديث موقع العمل بنجاح'),
      ));
    await _loadProfile();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        physics: const BouncingScrollPhysics(),
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Restaurant Profile Card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFE2E8F0)),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.02),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Container(
                    width: 60,
                    height: 60,
                    decoration: BoxDecoration(
                      color: theme.primaryColor.withValues(alpha: 0.1),
                      shape: BoxShape.circle,
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(30),
                      child: _profile?['imageUrl'] != null &&
                              _profile!['imageUrl'].toString().isNotEmpty
                          ? Image.network(
                              AppConstants.formatImageUrl(
                                  _profile!['imageUrl'].toString()),
                              fit: BoxFit.cover,
                              errorBuilder: (context, error, stackTrace) =>
                                  _buildAvatarPlaceholder(),
                            )
                          : _buildAvatarPlaceholder(),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _profile?['name'] ?? 'جاري التحميل...',
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF1E293B),
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _profile?['phone'] ?? '',
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 13,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Settings Header
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 4, vertical: 8),
              child: Text(
                'عن المنصة والسياسات',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF64748B),
                ),
              ),
            ),

            // Options List
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  _buildOptionTile(
                    icon: Icons.article_outlined,
                    title: 'شروط وأحكام الاستخدام',
                    subtitle: 'شروط استخدام المنصة والحقوق والواجبات',
                    onTap: () => _navigateToContent(context, true),
                  ),
                  const Divider(height: 1, color: Color(0xFFF1F5F9)),
                  _buildOptionTile(
                    icon: Icons.privacy_tip_outlined,
                    title: 'سياسة الخصوصية',
                    subtitle: 'كيفية حماية واستخدام بياناتك الشخصية',
                    onTap: () => _navigateToContent(context, false),
                  ),
                  const Divider(height: 1, color: Color(0xFFF1F5F9)),
                  _buildOptionTile(
                    icon: Icons.my_location_rounded,
                    title: 'تحديث موقع العمل',
                    subtitle: 'تثبيت موقعك الجغرافي الحالي كموقع للنشاط',
                    onTap: () => _handleUpdateLocation(),
                  ),
                  const Divider(height: 1, color: Color(0xFFF1F5F9)),
                  _buildOptionTile(
                    icon: Icons.delete_forever_outlined,
                    title: 'طلب حذف الحساب',
                    subtitle: 'تقديم طلب لإلغاء وتصفير بيانات حسابك نهائياً',
                    onTap: () => _handleDeleteAccount(),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 32),

            // Logout Button
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () {
                  context.read<AuthBloc>().add(AuthLogoutRequested());
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFFEF2F2),
                  foregroundColor: const Color(0xFFEF4444),
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: const BorderSide(color: Color(0xFFFEE2E2)),
                  ),
                ),
                icon: const Icon(Icons.logout_rounded, size: 20),
                label: const Text(
                  'تسجيل الخروج من الحساب',
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildAvatarPlaceholder() {
    return Center(
      child: Text(
        _profile?['name'] != null && _profile!['name'].toString().isNotEmpty
            ? _profile!['name'].toString().substring(0, 1).toUpperCase()
            : 'R',
        style: TextStyle(
          color: Theme.of(context).primaryColor,
          fontWeight: FontWeight.w900,
          fontSize: 22,
          fontFamily: 'Cairo',
        ),
      ),
    );
  }

  void _handleDeleteAccount() async {
    final uri = Uri.parse('${AppConstants.socketUrl}/delete-account');
    try {
      final launched =
          await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!launched) {
        await launchUrl(uri, mode: LaunchMode.platformDefault);
      }
    } catch (e) {
      if (kDebugMode) {
        debugPrint('Failed to open delete account externally: $e');
      }
      try {
        await launchUrl(uri, mode: LaunchMode.inAppWebView);
      } catch (fallbackError) {
        if (kDebugMode) {
          debugPrint('Failed to open delete account fallback: $fallbackError');
        }
      }
    }
  }

  Widget _buildOptionTile({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      leading: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(icon, color: const Color(0xFF475569), size: 22),
      ),
      title: Text(
        title,
        style: const TextStyle(
          fontFamily: 'Cairo',
          fontSize: 14,
          fontWeight: FontWeight.bold,
          color: Color(0xFF1E293B),
        ),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(
          fontFamily: 'Cairo',
          fontSize: 11,
          color: Color(0xFF94A3B8),
        ),
      ),
      trailing: const Icon(Icons.arrow_forward_ios_rounded,
          color: Color(0xFF94A3B8), size: 14),
      onTap: onTap,
    );
  }

  void _navigateToContent(BuildContext context, bool isTerms) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => SettingsContentScreen(isTerms: isTerms),
      ),
    );
  }
}

class SettingsContentScreen extends StatefulWidget {
  final bool isTerms;
  const SettingsContentScreen({super.key, required this.isTerms});

  @override
  State<SettingsContentScreen> createState() => _SettingsContentScreenState();
}

class _SettingsContentScreenState extends State<SettingsContentScreen> {
  String _content = '';
  bool _loading = true;
  String _platformName = '';

  @override
  void initState() {
    super.initState();
    _fetchContent();
  }

  Future<void> _fetchContent() async {
    try {
      final apiService = context.read<ApiService>();
      final data = await apiService.getPublicSettings();
      if (!mounted) return;
      setState(() {
        _content = widget.isTerms
            ? (data['restaurantTermsOfService'] ?? data['termsOfUse'] ?? '')
            : (data['restaurantPrivacyPolicy'] ?? data['privacyPolicy'] ?? '');
        _platformName = data['platformName'] ?? 'منصة التوصيل';
      });
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to fetch policy content: $e');
    }
    if (!mounted) return;
    setState(() {
      _loading = false;
    });
  }

  String _cleanHtml(String html) {
    // Strip simple tags and format linebreaks cleanly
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
    final title = widget.isTerms ? 'شروط وأحكام الاستخدام' : 'سياسة الخصوصية';

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        title: Text(
          title,
          style: const TextStyle(
            fontFamily: 'Cairo',
            fontWeight: FontWeight.bold,
            fontSize: 16,
          ),
        ),
        elevation: 0,
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF1E293B),
        shape: const Border(bottom: BorderSide(color: Color(0xFFE2E8F0))),
      ),
      body: _loading
          ? Center(
              child: CircularProgressIndicator(
                valueColor: AlwaysStoppedAnimation<Color>(
                    Theme.of(context).primaryColor),
              ),
            )
          : SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 30),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Logo/Header info
                  Center(
                    child: Column(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Theme.of(context)
                                .primaryColor
                                .withValues(alpha: 0.1),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            widget.isTerms
                                ? Icons.gavel_rounded
                                : Icons.security_rounded,
                            size: 36,
                            color: Theme.of(context).primaryColor,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          _platformName,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 32),

                  // Main Text Content
                  _content.isNotEmpty
                      ? SelectableText(
                          _cleanHtml(_content),
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            color: Color(0xFF334155),
                            height: 1.8,
                          ),
                        )
                      : const Center(
                          child: Padding(
                            padding: EdgeInsets.all(40),
                            child: Text(
                              'لا يوجد محتوى متوفر حالياً.',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13,
                                color: Color(0xFF94A3B8),
                                fontStyle: FontStyle.italic,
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
