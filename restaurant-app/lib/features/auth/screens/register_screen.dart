import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import 'package:geolocator/geolocator.dart';
import 'package:restaurant_app/features/auth/widgets/registration_location_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/home/screens/home_screen.dart';
import 'package:dio/dio.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  int _currentStep = 0;
  final int _totalSteps = 6; // 6 خطوات منفصلة
  final _formKey = GlobalKey<FormState>();

  // Data State
  String? _selectedBusinessType;
  File? _logoFile;
  String? _uploadedImageUrl;
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();
  final _customBusinessTypeController = TextEditingController();

  // Governorates & Zones State
  List<dynamic> _supportedGovernorates = [];
  Map<String, dynamic>? _selectedGovernorate;
  String? _selectedGovId;
  List<dynamic> _restaurantZones = [];
  String? _selectedZoneId;
  LatLng? _selectedLocation;

  List<String> _businessTypes = ['مطعم', 'مكتبة', 'بقالة', 'ماركت'];

  // قائمة بكافة المحافظات العراقية الـ 18 الافتراضية (موزعة لمنع تجاور النجف وكربلاء)
  final List<Map<String, String>> _allIraqiGovernorates = [
    {'name': 'بغداد', 'code': 'BG'},
    {'name': 'البصرة', 'code': 'BS'},
    {'name': 'أربيل', 'code': 'AR'},
    {'name': 'النجف', 'code': 'NJ'},
    {'name': 'نينوى', 'code': 'NK'},
    {'name': 'بابل', 'code': 'BB'},
    {'name': 'كربلاء', 'code': 'KR'},
    {'name': 'ذي قار', 'code': 'DQ'},
    {'name': 'الأنبار', 'code': 'AN'},
    {'name': 'ديالى', 'code': 'DY'},
    {'name': 'كركوك', 'code': 'KK'},
    {'name': 'صلاح الدين', 'code': 'SL'},
    {'name': 'القادسية', 'code': 'QD'},
    {'name': 'واسط', 'code': 'WS'},
    {'name': 'ميسان', 'code': 'MY'},
    {'name': 'دهوك', 'code': 'DH'},
    {'name': 'المثنى', 'code': 'MT'},
    {'name': 'السليمانية', 'code': 'SL2'},
  ];

  // Loading States
  bool _loadingTypes = true;
  bool _loadingGovs = true;
  bool _loadingZones = false;
  bool _uploadingLogo = false;
  bool _submitting = false;

  // Map Controller
  LatLng _mapCenter = const LatLng(33.3152, 44.3661);

  @override
  void initState() {
    super.initState();
    _loadPublicData();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    _customBusinessTypeController.dispose();
    super.dispose();
  }

  /// خوارزمية ترتيب المحافظات: المحافظات المدعومة في البداية مع ضمان تفريق النجف وكربلاء دائماً
  List<Map<String, dynamic>> get _orderedGovernorates {
    final List<Map<String, dynamic>> supportedList = [];
    final List<Map<String, dynamic>> unsupportedList = [];

    // 1. تجميع المحافظات المدعومة المجلوبة من الخادم
    for (var sGov in _supportedGovernorates) {
      final String gName = (sGov['name'] ?? '').toString();
      final String gCode = (sGov['code'] ?? '').toString();
      final String gId = (sGov['id'] ?? '').toString();

      supportedList.add({
        'name': gName,
        'code': gCode,
        'id': gId,
        'isSupported': true,
        'raw': sGov,
      });
    }

    // 2. تجميع باقي المحافظات غير المدعومة
    for (var g in _allIraqiGovernorates) {
      final gName = g['name']!;
      final gCode = g['code']!;

      final isAlreadySupported = supportedList.any((s) {
        final sName = s['name'].toString();
        final sCode = s['code'].toString();
        return (sCode.isNotEmpty &&
                sCode.toUpperCase() == gCode.toUpperCase()) ||
            sName.contains(gName) ||
            gName.contains(sName);
      });

      if (!isAlreadySupported) {
        unsupportedList.add({
          'name': gName,
          'code': gCode,
          'id': null,
          'isSupported': false,
          'raw': null,
        });
      }
    }

    final combined = [...supportedList, ...unsupportedList];

    // خوارزمية فحص وتفريق النجف وكربلاء لضمان عدم ظهورهما متتاليين أبداً
    for (int i = 0; i < combined.length - 1; i++) {
      final currentName = combined[i]['name'].toString();
      final nextName = combined[i + 1]['name'].toString();

      final isNajafKarbalaCombo =
          (currentName.contains('النجف') && nextName.contains('كربلاء')) ||
              (currentName.contains('كربلاء') && nextName.contains('النجف'));

      if (isNajafKarbalaCombo && i + 2 < combined.length) {
        final temp = combined[i + 1];
        combined[i + 1] = combined[i + 2];
        combined[i + 2] = temp;
      }
    }

    return combined;
  }

  Future<void> _loadPublicData() async {
    final apiService = context.read<ApiService>();

    // 1. جلب مجالات العمل التجاري
    try {
      final settings = await apiService.getPublicSettings();
      if (settings['businessTypes'] != null &&
          settings['businessTypes'] is List) {
        setState(() {
          _businessTypes = List<String>.from(settings['businessTypes']);
        });
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load business types: $e');
    }
    if (!_businessTypes.contains('أخرى')) {
      _businessTypes.add('أخرى');
    }
    setState(() => _loadingTypes = false);

    // 2. جلب المحافظات المدعومة من لوحة التحكم
    try {
      final govs = await apiService.getPublicGovernorates();
      setState(() {
        _supportedGovernorates = govs;
        _loadingGovs = false;
      });
      // لا يتم تحديد أي محافظة تلقائياً — يترك التحديد اليدوي الصريح للمستخدم
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load public governorates: $e');
      setState(() => _loadingGovs = false);
    }
  }

  /// اختيار المحافظة وجلب مناطق المطاعم التابعة لها
  Future<void> _selectGovernorate(Map<String, dynamic> govData) async {
    final String gId = govData['id'].toString();
    setState(() {
      _selectedGovernorate = govData;
      _selectedGovId = gId;
      _selectedZoneId = null;
      _restaurantZones = [];
    });

    if (govData['lat'] != null && govData['lng'] != null) {
      final double lat = (govData['lat'] as num).toDouble();
      final double lng = (govData['lng'] as num).toDouble();
      _mapCenter = LatLng(lat, lng);
    }

    await _fetchZonesForGov(gId);
  }

  /// جلب مناطق المطاعم الخاصة بالمحافظة المختارة
  Future<void> _fetchZonesForGov(String govId) async {
    setState(() => _loadingZones = true);
    final apiService = context.read<ApiService>();
    try {
      final zones =
          await apiService.getPublicRestaurantZones(governorateId: govId);
      setState(() {
        _restaurantZones = zones;
      });
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to fetch restaurant zones: $e');
    }
    setState(() => _loadingZones = false);
  }

  // Picking Logo
  Future<void> _pickImage(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final picked = await picker.pickImage(source: source, imageQuality: 70);
      if (picked == null) return;
      if (!mounted) return;

      setState(() {
        _logoFile = File(picked.path);
        _uploadingLogo = true;
      });

      final apiService = context.read<ApiService>();
      final result = await apiService.uploadLogo(picked.path);
      if (!mounted) return;

      setState(() {
        _uploadedImageUrl = result['url'];
        _uploadingLogo = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _uploadingLogo = false);
      _showErrorSnackBar('فشل رفع الشعار، يرجى المحاولة لاحقاً');
    }
  }

  // Form Submitting
  Future<void> _submitRegistration() async {
    final String finalBusinessType;
    if (_selectedBusinessType == null) {
      _showErrorSnackBar('يرجى اختيار نوع العمل أولاً');
      return;
    }
    if (_selectedBusinessType == 'أخرى') {
      final customType = _customBusinessTypeController.text.trim();
      if (customType.isEmpty) {
        _showErrorSnackBar('يرجى كتابة نوع تجارتك في الحقل الخاص بها');
        return;
      }
      finalBusinessType = customType;
    } else {
      finalBusinessType = _selectedBusinessType!;
    }

    if (_nameController.text.trim().isEmpty ||
        _phoneController.text.trim().isEmpty ||
        _passwordController.text.isEmpty) {
      _showErrorSnackBar('يرجى ملء جميع الحقول المطلوبة');
      return;
    }
    if (_passwordController.text != _confirmPasswordController.text) {
      _showErrorSnackBar('كلمتا المرور غير متطابقتين');
      return;
    }
    if (_selectedGovId == null) {
      _showErrorSnackBar('يرجى اختيار المحافظة المدعومة أولاً');
      return;
    }
    if (_selectedLocation == null) {
      _showErrorSnackBar('يرجى تحديد موقعك الدقيق على الخريطة');
      return;
    }

    setState(() => _submitting = true);
    try {
      final apiService = context.read<ApiService>();

      if (kDebugMode) debugPrint('Starting restaurant registration request');

      // 1. Register restaurant
      final regRes = await apiService.registerRestaurant(
        name: _nameController.text.trim(),
        phone: _phoneController.text.trim(),
        password: _passwordController.text,
        lat: _selectedLocation!.latitude,
        lng: _selectedLocation!.longitude,
        businessType: finalBusinessType,
        imageUrl: _uploadedImageUrl,
        restaurantZoneId: _selectedZoneId,
        governorateId: _selectedGovId,
      );

      if (kDebugMode) debugPrint('Restaurant registration request succeeded');
      if (!mounted) return;
      setState(() => _submitting = false);

      final isSupported = regRes['isGovernorateSupported'] ?? true;
      if (!isSupported) {
        if (mounted) {
          _showUnsupportedGovDialog(
            title: regRes['unsupportedGovPartnerTitle'] ??
                'منطقتك غير مدعومة حالياً',
            sub: regRes['unsupportedGovPartnerSub'] ??
                'أهلاً بك في زون دليفري! تم تسجيل طلب متجرك بنجاح. خدمة التوصيل غير متوفرة في محافظتك حالياً وسوف تتوفر قريباً جداً. سيتم تفعيل حسابك والتواصل معك فور انطلاق الخدمة!',
          );
        }
        return;
      }

      // 2. Login synchronously for supported governorates
      await apiService.login(
        phone: _phoneController.text.trim(),
        password: _passwordController.text,
      );

      // 3. Fetch profile and update local cache
      final userProfile = await apiService.getProfile();
      await apiService.saveCachedUser(userProfile);

      // 4. Update AuthBloc state
      if (mounted) {
        context.read<AuthBloc>().add(AuthCheckRequested());
      }

      // 5. Navigate directly to HomeScreen and clear navigation stack
      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const HomeScreen()),
          (route) => false,
        );
      }
    } catch (e, stacktrace) {
      if (!mounted) return;
      setState(() => _submitting = false);
      if (kDebugMode) {
        debugPrint('Restaurant registration failed: $e');
        debugPrintStack(stackTrace: stacktrace);
      }
      String errMsg =
          'فشل تسجيل المطعم. يرجى التأكد من اتصال الإنترنت ورقم الهاتف.';
      if (e is DioException) {
        if (e.response?.data != null && e.response?.data['message'] != null) {
          errMsg = e.response!.data['message'].toString();
          if (errMsg.contains('Phone already registered') ||
              errMsg.contains('registered')) {
            errMsg = 'رقم الهاتف هذا مسجل بالفعل لمتجر آخر';
          }
        }
      }
      _showErrorSnackBar(errMsg);
    }
  }

  void _showUnsupportedGovDialog({required String title, required String sub}) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
              fontWeight: FontWeight.bold,
              fontFamily: 'Cairo',
              fontSize: 18,
              color: Color(0xFF1E293B)),
        ),
        content: Text(
          sub,
          textAlign: TextAlign.center,
          style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 14,
              height: 1.6,
              color: Color(0xFF64748B)),
        ),
        actions: [
          Center(
            child: ElevatedButton(
              onPressed: () {
                Navigator.of(ctx).pop();
                Navigator.of(context).pop();
              },
              style: ElevatedButton.styleFrom(
                padding:
                    const EdgeInsets.symmetric(horizontal: 32, vertical: 12),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
              child: const Text('العودة لشاشة الدخول',
                  style: TextStyle(
                      fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
            ),
          )
        ],
      ),
    );
  }

  void _showErrorSnackBar(String message, {bool openSettings = false}) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        action: openSettings
            ? SnackBarAction(
                label: 'الإعدادات',
                onPressed: () {
                  Geolocator.openAppSettings();
                })
            : null,
        content: Text(message,
            textAlign: TextAlign.center,
            style: const TextStyle(
                fontFamily: 'Cairo',
                fontWeight: FontWeight.bold,
                fontSize: 13)),
        backgroundColor: Colors.redAccent,
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
        margin: const EdgeInsets.only(bottom: 95, left: 16, right: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  void _nextStep() {
    if (_currentStep == 0) {
      if (_selectedBusinessType == null) {
        _showErrorSnackBar('يرجى اختيار نوع العمل أولاً للمتابعة');
        return;
      }
      if (_selectedBusinessType == 'أخرى' &&
          _customBusinessTypeController.text.trim().isEmpty) {
        _showErrorSnackBar('يرجى كتابة نوع تجارتك للمتابعة');
        return;
      }
    }
    if (_currentStep == 1 && _nameController.text.trim().isEmpty) {
      _showErrorSnackBar('يرجى إدخال اسم العمل للمتابعة');
      return;
    }
    if (_currentStep == 2) {
      if (!_formKey.currentState!.validate()) return;
      if (_passwordController.text != _confirmPasswordController.text) {
        _showErrorSnackBar('كلمتا المرور غير متطابقتين');
        return;
      }
    }
    // الخطوة 4 (Index 3): اختيار المحافظة
    if (_currentStep == 3) {
      if (_selectedGovId == null) {
        _showErrorSnackBar('يرجى اختيار المحافظة المدعومة للمتابعة');
        return;
      }
      // التأكد من تحميل المناطق مجدداً عند الانتقال للخطوة التالية
      if (_restaurantZones.isEmpty && !_loadingZones) {
        _fetchZonesForGov(_selectedGovId!);
      }
    }
    // الخطوة 5 (Index 4): اختيار المنطقة
    if (_currentStep == 4) {
      if (_selectedZoneId == null && _restaurantZones.isNotEmpty) {
        _showErrorSnackBar('يرجى اختيار منطقة مطعمك للمتابعة');
        return;
      }
      setState(() => _currentStep++);
      return;
    }
    // الخطوة 6 (Index 5): تحديد الموقع على الخريطة وإرسال الطلب
    if (_currentStep == 5) {
      if (_selectedLocation == null) {
        _showErrorSnackBar('يرجى اختيار موقع متجرك على الخريطة لإكمال التسجيل');
        return;
      }
      _submitRegistration();
      return;
    }
    setState(() => _currentStep++);
  }

  void _prevStep() {
    setState(() => _currentStep--);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final primaryColor = theme.primaryColor;

    if (_currentStep == 5) {
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, result) {
          if (!didPop && !_submitting) _prevStep();
        },
        child: Scaffold(
          body: RegistrationLocationMap(
            initialCenter: _selectedLocation ?? _mapCenter,
            selectedLocation: _selectedLocation,
            submitting: _submitting,
            searchHints: _restaurantZones
                .map((zone) => zone['name']?.toString() ?? '')
                .where((name) => name.isNotEmpty)
                .toList(),
            onSelected: (point) => setState(() => _selectedLocation = point),
            onBack: _prevStep,
            onSubmit: _nextStep,
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('تسجيل حساب جديد',
            style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 20),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Step Indicator Header
            _buildStepIndicator(primaryColor),

            // Step Content
            Expanded(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding: const EdgeInsets.all(24),
                child: _buildCurrentStepContent(primaryColor),
              ),
            ),

            // Bottom Action Navigation Bar
            _buildBottomActionBar(primaryColor),
          ],
        ),
      ),
    );
  }

  Widget _buildStepIndicator(Color primaryColor) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 20),
      color: Colors.white,
      child: Row(
        children: List.generate(_totalSteps, (index) {
          final isActive = index <= _currentStep;
          final isCurrent = index == _currentStep;
          return Expanded(
            child: Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isCurrent
                        ? primaryColor
                        : isActive
                            ? primaryColor.withValues(alpha: 0.8)
                            : const Color(0xFFE2E8F0),
                    border: isCurrent
                        ? Border.all(color: Colors.white, width: 2)
                        : null,
                    boxShadow: isCurrent
                        ? [
                            BoxShadow(
                                color: primaryColor.withValues(alpha: 0.3),
                                blurRadius: 6,
                                offset: const Offset(0, 3))
                          ]
                        : null,
                  ),
                  child: Center(
                    child: Text(
                      '${index + 1}',
                      style: TextStyle(
                        color:
                            isActive ? Colors.white : const Color(0xFF94A3B8),
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        fontFamily: 'Cairo',
                      ),
                    ),
                  ),
                ),
                if (index < _totalSteps - 1)
                  Expanded(
                    child: Container(
                      height: 3,
                      color: index < _currentStep
                          ? primaryColor
                          : const Color(0xFFE2E8F0),
                    ),
                  ),
              ],
            ),
          );
        }),
      ),
    );
  }

  Widget _buildBottomActionBar(Color primaryColor) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, -4),
          )
        ],
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          if (_currentStep > 0)
            Expanded(
              child: OutlinedButton(
                onPressed: _prevStep,
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  side: BorderSide(color: primaryColor),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16)),
                ),
                child: Text('السابق',
                    style: TextStyle(
                        color: primaryColor,
                        fontWeight: FontWeight.bold,
                        fontFamily: 'Cairo')),
              ),
            )
          else
            const Spacer(),
          const SizedBox(width: 16),
          Expanded(
            child: ElevatedButton(
              onPressed: _submitting ? null : _nextStep,
              style: ElevatedButton.styleFrom(
                backgroundColor: primaryColor,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16)),
              ),
              child: _submitting
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(
                          strokeWidth: 2,
                          valueColor: AlwaysStoppedAnimation(Colors.white)),
                    )
                  : Text(
                      _currentStep == _totalSteps - 1
                          ? 'إرسال طلب التسجيل'
                          : 'التالي',
                      style: const TextStyle(
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                          fontFamily: 'Cairo'),
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCurrentStepContent(Color primaryColor) {
    switch (_currentStep) {
      case 0:
        return _buildStepBusinessType(primaryColor);
      case 1:
        return _buildStepLogoUpload(primaryColor);
      case 2:
        return _buildStepCredentials(primaryColor);
      case 3:
        // الخطوة 4: صفحة اختيار المحافظة المنفصلة (المدعومة دائماً في البداية جنب بعض بالأعلى)
        return _buildStepGovernorateSelection(primaryColor);
      case 4:
        // الخطوة 5: صفحة اختيار المنطقة المنفصلة
        return _buildStepZoneSelection(primaryColor);
      case 5:
        // الخطوة 6: صفحة تحديد الموقع على الخريطة المنفصلة
        return const SizedBox.shrink();
      default:
        return const SizedBox();
    }
  }

  // STEP 1: Business Type Selection
  Widget _buildStepBusinessType(Color primaryColor) {
    if (_loadingTypes) {
      return const Center(
          child: Padding(
        padding: EdgeInsets.all(40.0),
        child: CircularProgressIndicator(),
      ));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'ما هو نوع عملك الرئيسي؟',
          style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: Color(0xFF1E293B),
              fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 8),
        const Text(
          'اختر المجال التجاري الذي يتبع له متجرك من القائمة أدناه.',
          style: TextStyle(
              fontSize: 13, color: Color(0xFF64748B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 24),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 3,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
            childAspectRatio:
                1 / MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 3.0),
          ),
          itemCount: _businessTypes.length,
          itemBuilder: (context, index) {
            final type = _businessTypes[index];
            final isSelected = _selectedBusinessType == type;
            return InkWell(
              onTap: () => setState(() => _selectedBusinessType = type),
              borderRadius: BorderRadius.circular(16),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                decoration: BoxDecoration(
                  color: isSelected
                      ? primaryColor.withValues(alpha: 0.08)
                      : Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: isSelected ? primaryColor : const Color(0xFFE2E8F0),
                    width: isSelected ? 2 : 1,
                  ),
                  boxShadow: isSelected
                      ? [
                          BoxShadow(
                              color: primaryColor.withValues(alpha: 0.1),
                              blurRadius: 8,
                              offset: const Offset(0, 3))
                        ]
                      : [
                          const BoxShadow(
                              color: Color(0x04000000),
                              blurRadius: 4,
                              offset: Offset(0, 2))
                        ],
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color:
                            isSelected ? primaryColor : const Color(0xFFF1F5F9),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        _getIconForType(type),
                        color:
                            isSelected ? Colors.white : const Color(0xFF475569),
                        size: 20,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      type,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                        color:
                            isSelected ? primaryColor : const Color(0xFF1E293B),
                        fontFamily: 'Cairo',
                      ),
                    )
                  ],
                ),
              ),
            );
          },
        ),
        if (_selectedBusinessType == 'أخرى') ...[
          const SizedBox(height: 20),
          TextFormField(
            controller: _customBusinessTypeController,
            textDirection: TextDirection.rtl,
            style: const TextStyle(
                fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            decoration: InputDecoration(
              labelText: 'اكتب نوع تجارتك',
              hintText: 'مثال: كوفي شوب، مخبز، حلويات...',
              hintStyle: const TextStyle(
                  fontSize: 13,
                  color: Color(0xFF94A3B8),
                  fontWeight: FontWeight.normal,
                  fontFamily: 'Cairo'),
              prefixIcon:
                  const Icon(Icons.edit_note_rounded, color: Color(0xFF64748B)),
              filled: true,
              fillColor: Colors.white,
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: const BorderSide(color: Color(0xFFCBD5E1)),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: BorderSide(color: primaryColor, width: 2),
              ),
            ),
          ),
        ],
      ],
    );
  }

  IconData _getIconForType(String type) {
    if (type.contains('مطعم')) return Icons.restaurant_rounded;
    if (type.contains('مكتب')) return Icons.menu_book_rounded;
    if (type.contains('بقالة')) return Icons.shopping_basket_rounded;
    if (type.contains('ماركت')) return Icons.storefront_rounded;
    if (type.contains('صيدلية')) return Icons.local_pharmacy_rounded;
    if (type.contains('أخرى') || type.contains('اخري')) {
      return Icons.edit_note_rounded;
    }
    return Icons.store_rounded;
  }

  // STEP 2: Logo Upload + Business Name
  Widget _buildStepLogoUpload(Color primaryColor) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'شعار واسم العمل',
          style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: Color(0xFF1E293B),
              fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 20),
        TextFormField(
          controller: _nameController,
          textDirection: TextDirection.rtl,
          style:
              const TextStyle(fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
          decoration: InputDecoration(
            labelText: 'اسم المحل أو العمل التجاري',
            hintText: 'أدخل اسم المحل أو المطعم',
            hintStyle: const TextStyle(
              color: Color(0xFF94A3B8),
              fontWeight: FontWeight.w500,
              fontFamily: 'Cairo',
              fontSize: 13.5,
            ),
            prefixIcon: Icon(Icons.storefront_rounded, color: primaryColor),
            floatingLabelBehavior: FloatingLabelBehavior.auto,
            filled: true,
            fillColor: const Color(0xFFF8FAFC),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(14),
              borderSide: BorderSide(color: primaryColor, width: 2),
            ),
          ),
          validator: (v) =>
              (v == null || v.trim().isEmpty) ? 'يرجى إدخال اسم العمل' : null,
        ),
        const SizedBox(height: 28),
        const Text(
          'شعار العمل',
          style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.bold,
              color: Color(0xFF374151),
              fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 14),
        Center(
          child: Column(
            children: [
              Stack(
                alignment: Alignment.bottomRight,
                children: [
                  Container(
                    width: 130,
                    height: 130,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                      border:
                          Border.all(color: const Color(0xFFE2E8F0), width: 3),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.06),
                          blurRadius: 14,
                          offset: const Offset(0, 4),
                        )
                      ],
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(65),
                      child: _logoFile != null
                          ? Image.file(_logoFile!, fit: BoxFit.cover)
                          : Container(
                              color: const Color(0xFFF8FAFC),
                              child: const Icon(
                                  Icons.add_photo_alternate_rounded,
                                  size: 48,
                                  color: Color(0xFFCBD5E1)),
                            ),
                    ),
                  ),
                  if (_uploadingLogo)
                    Positioned.fill(
                      child: Container(
                        decoration: const BoxDecoration(
                          color: Colors.black38,
                          shape: BoxShape.circle,
                        ),
                        child: const Center(
                            child:
                                CircularProgressIndicator(color: Colors.white)),
                      ),
                    ),
                  InkWell(
                    onTap: _showImagePickerOptions,
                    child: Container(
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        color: primaryColor,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2),
                      ),
                      child: const Icon(Icons.camera_alt_rounded,
                          color: Colors.white, size: 17),
                    ),
                  )
                ],
              ),
              const SizedBox(height: 12),
              if (_uploadedImageUrl != null)
                const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(Icons.check_circle_rounded,
                        color: Colors.green, size: 16),
                    SizedBox(width: 6),
                    Text('تم رفع الشعار بنجاح',
                        style: TextStyle(
                            color: Colors.green,
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                            fontFamily: 'Cairo')),
                  ],
                )
              else
                TextButton.icon(
                  onPressed: _showImagePickerOptions,
                  icon:
                      Icon(Icons.upload_rounded, size: 16, color: primaryColor),
                  label: Text('انقر لرفع الشعار (اختياري)',
                      style: TextStyle(
                          color: primaryColor,
                          fontSize: 13,
                          fontFamily: 'Cairo')),
                ),
            ],
          ),
        ),
      ],
    );
  }

  void _showImagePickerOptions() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.photo_library_rounded),
              title: const Text('اختيار من معرض الصور',
                  style: TextStyle(fontFamily: 'Cairo')),
              onTap: () {
                Navigator.of(context).pop();
                _pickImage(ImageSource.gallery);
              },
            ),
            if (defaultTargetPlatform != TargetPlatform.windows) ListTile(
              leading: const Icon(Icons.camera_alt_rounded),
              title: const Text('التقاط صورة بالكاميرا',
                  style: TextStyle(fontFamily: 'Cairo')),
              onTap: () {
                Navigator.of(context).pop();
                _pickImage(ImageSource.camera);
              },
            ),
          ],
        ),
      ),
    );
  }

  // STEP 3: Credentials Input
  Widget _buildStepCredentials(Color primaryColor) {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'أدخل معلومات الحساب والاتصال',
            style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: Color(0xFF1E293B),
                fontFamily: 'Cairo'),
          ),
          const SizedBox(height: 24),
          TextFormField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            style: const TextStyle(
                fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            decoration: const InputDecoration(
              labelText: 'رقم الهاتف',
              prefixIcon: Icon(Icons.phone_android_rounded),
            ),
            validator: (v) => (v == null || v.trim().isEmpty)
                ? 'يرجى إدخال رقم الهاتف'
                : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _passwordController,
            obscureText: true,
            style: const TextStyle(
                fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            decoration: const InputDecoration(
              labelText: 'كلمة المرور',
              prefixIcon: Icon(Icons.lock_outline_rounded),
            ),
            validator: (v) => (v == null || v.length < 6)
                ? 'كلمة المرور يجب أن لا تقل عن 6 رموز'
                : null,
          ),
          const SizedBox(height: 16),
          TextFormField(
            controller: _confirmPasswordController,
            obscureText: true,
            style: const TextStyle(
                fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            decoration: const InputDecoration(
              labelText: 'تأكيد كلمة المرور',
              prefixIcon: Icon(Icons.lock_outline_rounded),
            ),
            validator: (v) =>
                (v == null || v.isEmpty) ? 'يرجى تأكيد كلمة المرور' : null,
          ),
        ],
      ),
    );
  }

  Widget _buildLandmarkGraphic(String govName, bool isSelected) {
    String assetName = 'baghdad.png';
    if (govName.contains('صلاح الدين')) {
      assetName = 'salah_al_din.png';
    } else if (govName.contains('ذي قار')) {
      assetName = 'dhi_qar.png';
    } else if (govName.contains('البصرة') || govName.contains('البصره')) {
      assetName = 'basra.png';
    } else if (govName.contains('نينوى')) {
      assetName = 'nineveh.png';
    } else if (govName.contains('كربلاء')) {
      assetName = 'karbala.png';
    } else if (govName.contains('النجف')) {
      assetName = 'najaf.png';
    } else if (govName.contains('بابل')) {
      assetName = 'babil.png';
    } else if (govName.contains('ديالى')) {
      assetName = 'diyala.png';
    } else if (govName.contains('أربيل') || govName.contains('اربيل')) {
      assetName = 'erbil.png';
    } else if (govName.contains('الأنبار') || govName.contains('الانبار')) {
      assetName = 'anbar.png';
    } else if (govName.contains('واسط')) {
      assetName = 'wasit.png';
    } else if (govName.contains('كركوك')) {
      assetName = 'kirkuk.png';
    } else if (govName.contains('القادسية')) {
      assetName = 'qadisiyyah.png';
    } else if (govName.contains('ميسان')) {
      assetName = 'maysan.png';
    } else if (govName.contains('المثنى')) {
      assetName = 'muthanna.png';
    } else if (govName.contains('دهوك')) {
      assetName = 'dohuk.png';
    } else if (govName.contains('السليمانية')) {
      assetName = 'sulaymaniyah.png';
    }

    final assetPath = 'assets/images/governorates/$assetName';
    final bool isBaghdad = govName.contains('بغداد');

    return Container(
      width: isBaghdad ? 120 : 108,
      height: double.infinity,
      padding: isBaghdad
          ? const EdgeInsets.symmetric(horizontal: 4, vertical: 6)
          : EdgeInsets.zero,
      decoration: const BoxDecoration(
        color: Color(0xFFF8FAFC),
        borderRadius: BorderRadius.only(
          topLeft: Radius.circular(16),
          bottomLeft: Radius.circular(16),
        ),
      ),
      child: ClipRRect(
        borderRadius: const BorderRadius.only(
          topLeft: Radius.circular(16),
          bottomLeft: Radius.circular(16),
        ),
        child: Image.asset(
          assetPath,
          fit: isBaghdad ? BoxFit.contain : BoxFit.cover,
          alignment: Alignment.center,
          errorBuilder: (context, error, stackTrace) => Container(
            color: const Color(0xFFF1F5F9),
            child: const Icon(
              Icons.location_city_rounded,
              color: Color(0xFF94A3B8),
            ),
          ),
        ),
      ),
    );
  }

  // ──── STEP 4: صفحة اختيار المحافظة المنفصلة (طابق الصورة 100%) ────
  Widget _buildStepGovernorateSelection(Color primaryColor) {
    final orderedGovs = _orderedGovernorates;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // 1. الترويسة مع أيقونة الخريطة
        const Row(
          children: [
            Icon(Icons.map_rounded, color: Color(0xFF0F172A), size: 26),
            SizedBox(width: 8),
            Expanded(
                child: Text(
              'اختر المحافظة',
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w900,
                color: Color(0xFF0F172A),
                fontFamily: 'Cairo',
              ),
            )),
          ],
        ),
        const SizedBox(height: 6),
        const Text(
          'تظهر المحافظات العراقية المدعومة في البداية بالأعلى، اختر المحافظة الخاصة بموقعك.',
          style: TextStyle(
            fontSize: 13,
            color: Color(0xFF64748B),
            fontFamily: 'Cairo',
            height: 1.5,
          ),
        ),
        const SizedBox(height: 20),

        if (_loadingGovs)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(40.0),
              child: CircularProgressIndicator(),
            ),
          )
        else
          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: orderedGovs.length,
            separatorBuilder: (context, index) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final item = orderedGovs[index];
              final govName = item['name'].toString();
              final isSupported = item['isSupported'] == true;
              final isSelected =
                  isSupported && _selectedGovId == item['id']?.toString();

              return InkWell(
                onTap: isSupported
                    ? () => _selectGovernorate(
                        item['raw'] ?? {'id': item['id'], 'name': govName})
                    : () {
                        _showErrorSnackBar(
                            'محافظة $govName غير مدعومة حالياً وسوف تتوفر قريباً جداً 🚚');
                      },
                borderRadius: BorderRadius.circular(16),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  height: 76,
                  decoration: BoxDecoration(
                    color: isSelected
                        ? primaryColor.withValues(alpha: 0.04)
                        : Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color:
                          isSelected ? primaryColor : const Color(0xFFE2E8F0),
                      width: isSelected ? 2.5 : 1,
                    ),
                    boxShadow: isSelected
                        ? [
                            BoxShadow(
                              color: primaryColor.withValues(alpha: 0.18),
                              blurRadius: 12,
                              offset: const Offset(0, 4),
                            )
                          ]
                        : [
                            const BoxShadow(
                              color: Color(0x06000000),
                              blurRadius: 6,
                              offset: Offset(0, 2),
                            )
                          ],
                  ),
                  child: Directionality(
                    textDirection: TextDirection.ltr,
                    child: Row(
                      children: [
                        // أ. الجانب الأيسر للكارت: صورة المعلم الشهير
                        _buildLandmarkGraphic(govName, isSelected),
                        const SizedBox(width: 14),

                        // ب. المنتصف: اسم المحافظة مع كلمة "قريباً" على يسار نهاية الاسم
                        Expanded(
                          child: Directionality(
                            textDirection: TextDirection.rtl,
                            child: Align(
                              alignment: Alignment.centerRight,
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                crossAxisAlignment: CrossAxisAlignment.center,
                                children: [
                                  Flexible(
                                      child: Text(
                                    govName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 16.5,
                                      fontWeight: FontWeight.w900,
                                      color: isSelected
                                          ? primaryColor
                                          : isSupported
                                              ? const Color(0xFF0F172A)
                                              : const Color(0xFF475569),
                                      fontFamily: 'Cairo',
                                    ),
                                  )),
                                  if (!isSupported) ...[
                                    const SizedBox(width: 8),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF1F5F9),
                                        borderRadius: BorderRadius.circular(10),
                                        border: Border.all(
                                          color: const Color(0xFFCBD5E1),
                                          width: 0.8,
                                        ),
                                      ),
                                      child: const Text(
                                        'قريباً',
                                        style: TextStyle(
                                          fontSize: 10,
                                          fontWeight: FontWeight.bold,
                                          color: Color(0xFF64748B),
                                          fontFamily: 'Cairo',
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ),

                        // جـ. الجانب الأيمن للكارت: أيقونة الموقع مع مباعدة واضحة
                        Padding(
                          padding: const EdgeInsets.only(right: 22, left: 10),
                          child: Icon(
                            isSelected
                                ? Icons.check_circle_rounded
                                : Icons.location_on_rounded,
                            size: 22,
                            color: isSelected
                                ? primaryColor
                                : isSupported
                                    ? primaryColor
                                    : const Color(0xFF94A3B8),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
      ],
    );
  }

  // ──── STEP 5: صفحة اختيار منطقة المطعم المنفصلة ────
  Widget _buildStepZoneSelection(Color primaryColor) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(Icons.store_mall_directory_rounded,
                color: primaryColor, size: 24),
            const SizedBox(width: 8),
            Expanded(
                child: Text(
              'اختر منطقة المطعم (${_selectedGovernorate?['name'] ?? ''})',
              style: const TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF1E293B),
                  fontFamily: 'Cairo'),
            )),
          ],
        ),
        const SizedBox(height: 6),
        const Text(
          'اختر منطقة المطعم المخصصة لتحديد أسعار وسقف التوصيل المعتمد لحسابك.',
          style: TextStyle(
              fontSize: 13, color: Color(0xFF64748B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 24),
        if (_loadingZones)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(30),
              child: CircularProgressIndicator(),
            ),
          )
        else if (_restaurantZones.isEmpty)
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFBEB),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: const Color(0xFFFCD34D)),
            ),
            child: Column(
              children: [
                const Row(
                  children: [
                    Icon(Icons.info_outline_rounded,
                        size: 24, color: Color(0xFFD97706)),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'لا توجد منطقة مخصصة مسبقاً لهذه المحافظة. سيتم اعتماد نطاق المحافظة كاملاً لمتجرك.',
                        style: TextStyle(
                            color: Color(0xFFB45309),
                            fontFamily: 'Cairo',
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            height: 1.5),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                ElevatedButton.icon(
                  onPressed: () {
                    if (_selectedGovId != null) {
                      _fetchZonesForGov(_selectedGovId!);
                    }
                  },
                  icon: const Icon(Icons.refresh_rounded, size: 18),
                  label: const Text('إعادة المحاولة / تحديث القائمة',
                      style: TextStyle(
                          fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
                )
              ],
            ),
          )
        else
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              childAspectRatio: 2.2,
            ),
            itemCount: _restaurantZones.length,
            itemBuilder: (context, index) {
              final zone = _restaurantZones[index];
              final zId = zone['id'].toString();
              final isSelected = _selectedZoneId == zId;
              return InkWell(
                onTap: () => setState(() => _selectedZoneId = zId),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: isSelected ? primaryColor : Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color:
                          isSelected ? primaryColor : const Color(0xFFE2E8F0),
                      width: isSelected ? 2 : 1,
                    ),
                    boxShadow: isSelected
                        ? [
                            BoxShadow(
                                color: primaryColor.withValues(alpha: 0.2),
                                blurRadius: 6,
                                offset: const Offset(0, 3))
                          ]
                        : [
                            const BoxShadow(
                                color: Color(0x04000000),
                                blurRadius: 4,
                                offset: Offset(0, 2))
                          ],
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.location_city_rounded,
                        size: 18,
                        color: isSelected ? Colors.white : primaryColor,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          zone['name'].toString(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: isSelected
                                ? Colors.white
                                : const Color(0xFF1E293B),
                            fontFamily: 'Cairo',
                          ),
                        ),
                      ),
                      if (isSelected)
                        const Icon(Icons.check_circle_rounded,
                            color: Colors.white, size: 18),
                    ],
                  ),
                ),
              );
            },
          ),
      ],
    );
  }
}
