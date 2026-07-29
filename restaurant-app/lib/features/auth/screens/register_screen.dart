import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import 'package:geolocator/geolocator.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/config/constants.dart';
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
  final int _totalSteps = 5;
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
  
  List<dynamic> _restaurantZones = [];
  String? _selectedZoneId;
  LatLng? _selectedLocation;
  
  List<String> _businessTypes = ['مطعم', 'مكتبة', 'بقالة', 'ماركت'];

  // Loading States
  bool _loadingTypes = true;
  bool _loadingZones = true;
  bool _uploadingLogo = false;
  bool _fetchingLocation = false;
  bool _submitting = false;

  // Map Controller
  final MapController _mapController = MapController();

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

  Future<void> _loadPublicData() async {
    final apiService = context.read<ApiService>();
    
    // Load Business Types from settings
    try {
      final settings = await apiService.getPublicSettings();
      if (settings['businessTypes'] != null && settings['businessTypes'] is List) {
        setState(() {
          _businessTypes = List<String>.from(settings['businessTypes']);
        });
      }
    } catch (_) {}
    if (!_businessTypes.contains('أخرى')) {
      _businessTypes.add('أخرى');
    }
    setState(() => _loadingTypes = false);

    // Load Restaurant Zones
    try {
      final zones = await apiService.getPublicRestaurantZones();
      setState(() {
        _restaurantZones = zones;
      });
    } catch (_) {}
    setState(() => _loadingZones = false);
  }

  // Picking Logo
  Future<void> _pickImage(ImageSource source) async {
    try {
      final picker = ImagePicker();
      final picked = await picker.pickImage(source: source, imageQuality: 70);
      if (picked == null) return;

      setState(() {
        _logoFile = File(picked.path);
        _uploadingLogo = true;
      });

      final apiService = context.read<ApiService>();
      final result = await apiService.uploadLogo(picked.path);
      
      setState(() {
        _uploadedImageUrl = result['url'];
        _uploadingLogo = false;
      });
    } catch (e) {
      setState(() => _uploadingLogo = false);
      _showErrorSnackBar('فشل رفع الشعار، يرجى المحاولة لاحقاً');
    }
  }

  // Requesting GPS Location
  Future<void> _getCurrentLocation() async {
    setState(() => _fetchingLocation = true);
    try {
      final locationPermission = await Permission.locationWhenInUse.request();
      if (locationPermission.isGranted) {
        final position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 10),
        );
        final loc = LatLng(position.latitude, position.longitude);
        setState(() {
          _selectedLocation = loc;
          _fetchingLocation = false;
        });
        _mapController.move(loc, 16.0);
        _showSuccessSnackBar('تم تحديد إحداثيات موقعك بنجاح');
      } else {
        setState(() => _fetchingLocation = false);
        _showErrorSnackBar('إذن الموقع الجغرافي تم رفضه');
      }
    } catch (e) {
      setState(() => _fetchingLocation = false);
      _showErrorSnackBar('فشل جلب الموقع الجغرافي، تأكد من تشغيل الـ GPS');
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
    if (_selectedZoneId == null) {
      _showErrorSnackBar('يرجى تحديد منطقة المطعم');
      return;
    }
    if (_selectedLocation == null) {
      _showErrorSnackBar('يرجى تحديد موقعك الدقيق على الخريطة');
      return;
    }

    setState(() => _submitting = true);
    try {
      final apiService = context.read<ApiService>();
      
      print('DEBUG_SUBMIT: Starting registerRestaurant request...');
      print('DEBUG_SUBMIT: Params -> name: ${_nameController.text.trim()}, phone: ${_phoneController.text.trim()}, lat: ${_selectedLocation!.latitude}, lng: ${_selectedLocation!.longitude}, zone: $_selectedZoneId, type: $finalBusinessType');
      
      // 1. Register restaurant
      await apiService.registerRestaurant(
        name: _nameController.text.trim(),
        phone: _phoneController.text.trim(),
        password: _passwordController.text,
        lat: _selectedLocation!.latitude,
        lng: _selectedLocation!.longitude,
        businessType: finalBusinessType,
        imageUrl: _uploadedImageUrl,
        restaurantZoneId: _selectedZoneId,
      );
      
      print('DEBUG_SUBMIT: registerRestaurant SUCCESS! Starting login...');

      // 2. Login synchronously
      await apiService.login(
        phone: _phoneController.text.trim(),
        password: _passwordController.text,
      );
      
      print('DEBUG_SUBMIT: login SUCCESS! Fetching profile...');

      // 3. Fetch profile and update local cache
      final userProfile = await apiService.getProfile();
      await apiService.saveCachedUser(userProfile);
      
      print('DEBUG_SUBMIT: profile SUCCESS! Updating AuthBloc...');

      // 4. Update AuthBloc state
      if (mounted) {
        context.read<AuthBloc>().add(AuthCheckRequested());
      }

      setState(() => _submitting = false);
      
      print('DEBUG_SUBMIT: AuthBloc updated. Navigating to HomeScreen...');
      
      // 5. Navigate directly to HomeScreen and clear navigation stack
      if (mounted) {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => HomeScreen()),
          (route) => false,
        );
      }
    } catch (e, stacktrace) {
      setState(() => _submitting = false);
      print('REGISTER_ERROR_DETAILS: $e');
      print('REGISTER_STACKTRACE: $stacktrace');
      String errMsg = 'فشل تسجيل المطعم. يرجى التأكد من اتصال الإنترنت ورقم الهاتف.';
      if (e is DioException) {
        if (e.response?.data != null && e.response?.data['message'] != null) {
          errMsg = e.response!.data['message'].toString();
          if (errMsg.contains('Phone already registered') || errMsg.contains('registered')) {
            errMsg = 'رقم الهاتف هذا مسجل بالفعل لمتجر آخر';
          }
        }
      }
      _showErrorSnackBar(errMsg);
    }
  }





  void _showSuccessDialog() {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'تم تقديم الطلب بنجاح! 🎉',
          textAlign: TextAlign.center,
          style: TextStyle(fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
        ),
        content: const Text(
          'لقد تم إرسال طلب تسجيل حسابك بنجاح إلى الإدارة. يرجى الانتظار حتى تتم مراجعته والموافقة عليه لتتمكن من تسجيل الدخول.',
          textAlign: TextAlign.center,
          style: TextStyle(fontFamily: 'Cairo'),
        ),
        actions: [
          Center(
            child: ElevatedButton(
              onPressed: () {
                Navigator.of(ctx).pop(); // close dialog
                Navigator.of(context).pop(); // return to login screen
              },
              style: ElevatedButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 12),
              ),
              child: const Text('العودة لشاشة الدخول'),
            ),
          )
        ],
      ),
    );
  }

  void _showErrorSnackBar(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
        backgroundColor: Colors.redAccent,
        behavior: SnackBarBehavior.floating,
        margin: const EdgeInsets.all(16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  void _showSuccessSnackBar(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
        backgroundColor: Colors.green,
        behavior: SnackBarBehavior.floating,
        margin: const EdgeInsets.all(16),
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
      if (_selectedBusinessType == 'أخرى' && _customBusinessTypeController.text.trim().isEmpty) {
        _showErrorSnackBar('يرجى كتابة نوع تجارتك للمتابعة');
        return;
      }
    }
    // Step 1: check name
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
    // Step 3: check zone
    if (_currentStep == 3 && _selectedZoneId == null) {
      _showErrorSnackBar('يرجى اختيار منطقة عملك للمتابعة');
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

    return Scaffold(
      appBar: AppBar(
        title: const Text('تسجيل حساب جديد'),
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
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 24),
      color: Colors.white,
      child: Row(
        children: List.generate(_totalSteps, (index) {
          final isActive = index <= _currentStep;
          final isCurrent = index == _currentStep;
          return Expanded(
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isCurrent
                        ? primaryColor
                        : isActive
                            ? primaryColor.withOpacity(0.8)
                            : const Color(0xFFE2E8F0),
                    border: isCurrent ? Border.all(color: Colors.white, width: 2) : null,
                    boxShadow: isCurrent
                        ? [BoxShadow(color: primaryColor.withOpacity(0.3), blurRadius: 8, offset: const Offset(0, 4))]
                        : null,
                  ),
                  child: Center(
                    child: Text(
                      '${index + 1}',
                      style: TextStyle(
                        color: isActive ? Colors.white : const Color(0xFF94A3B8),
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ),
                if (index < _totalSteps - 1)
                  Expanded(
                    child: Container(
                      height: 3,
                      color: index < _currentStep ? primaryColor : const Color(0xFFE2E8F0),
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
            color: Colors.black.withOpacity(0.03),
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
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                child: Text('السابق', style: TextStyle(color: primaryColor, fontWeight: FontWeight.bold)),
              ),
            )
          else
            const Spacer(),
          const SizedBox(width: 16),
          Expanded(
            child: ElevatedButton(
              onPressed: _submitting 
                  ? null 
                  : (_currentStep == _totalSteps - 1 ? _submitRegistration : _nextStep),
              style: ElevatedButton.styleFrom(
                backgroundColor: primaryColor,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ),
              child: _submitting
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.white)),
                    )
                  : Text(
                      _currentStep == _totalSteps - 1 ? 'تقديم الطلب' : 'التالي',
                      style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.white),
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
        return _buildStepZoneSelection(primaryColor);
      case 4:
        return _buildStepMapLocation(primaryColor);
      default:
        return const SizedBox();
    }
  }

  // STEP 1: Business Type Selection
  Widget _buildStepBusinessType(Color primaryColor) {
    if (_loadingTypes) {
      return const Center(child: Padding(
        padding: EdgeInsets.all(40.0),
        child: CircularProgressIndicator(),
      ));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'ما هو نوع عملك الرئيسي؟',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
        ),
        const SizedBox(height: 8),
        const Text(
          'اختر المجال التجاري الذي يتبع له متجرك من القائمة أدناه.',
          style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
        ),
        const SizedBox(height: 24),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 3,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
            childAspectRatio: 1.0,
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
                  color: isSelected ? primaryColor.withOpacity(0.08) : Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: isSelected ? primaryColor : const Color(0xFFE2E8F0),
                    width: isSelected ? 2 : 1,
                  ),
                  boxShadow: isSelected
                      ? [BoxShadow(color: primaryColor.withOpacity(0.1), blurRadius: 8, offset: const Offset(0, 3))]
                      : [const BoxShadow(color: Color(0x04000000), blurRadius: 4, offset: Offset(0, 2))],
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: isSelected ? primaryColor : const Color(0xFFF1F5F9),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        _getIconForType(type),
                        color: isSelected ? Colors.white : const Color(0xFF475569),
                        size: 20,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      type,
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                        color: isSelected ? primaryColor : const Color(0xFF1E293B),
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
            style: const TextStyle(fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            decoration: InputDecoration(
              labelText: 'اكتب نوع تجارتك',
              hintText: 'مثال: كوفي شوب، مخبز، حلويات...',
              hintStyle: const TextStyle(fontSize: 13, color: Color(0xFF94A3B8), fontWeight: FontWeight.normal),
              prefixIcon: const Icon(Icons.edit_note_rounded, color: Color(0xFF64748B)),
              filled: true,
              fillColor: Colors.white,
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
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
    if (type.contains('أخرى') || type.contains('اخري')) return Icons.edit_note_rounded;
    return Icons.store_rounded;
  }

  // STEP 2: Logo Upload + Business Name
  Widget _buildStepLogoUpload(Color primaryColor) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'شعار واسم العمل',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
        ),
        const SizedBox(height: 6),
        const Text(
          'الشعار والاسم سيظهران لعملائك وللسائقين لتحديد هويتك التجارية.',
          style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
        ),
        const SizedBox(height: 28),

        // ── حقل اسم العمل ──
        TextFormField(
          controller: _nameController,
          textDirection: TextDirection.rtl,
          style: const TextStyle(fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
          decoration: InputDecoration(
            labelText: 'اسم العمل التجاري',
            hintText: 'مثال: مطعم الشيف، بقالة النور...',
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
          validator: (v) => (v == null || v.trim().isEmpty) ? 'يرجى إدخال اسم العمل' : null,
        ),
        const SizedBox(height: 28),

        // ── الشعار ──
        const Text(
          'شعار العمل',
          style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF374151)),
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
                      border: Border.all(color: const Color(0xFFE2E8F0), width: 3),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withOpacity(0.06),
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
                              child: const Icon(Icons.add_photo_alternate_rounded, size: 48, color: Color(0xFFCBD5E1)),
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
                        child: const Center(child: CircularProgressIndicator(color: Colors.white)),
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
                      child: const Icon(Icons.camera_alt_rounded, color: Colors.white, size: 17),
                    ),
                  )
                ],
              ),
              const SizedBox(height: 12),
              if (_uploadedImageUrl != null)
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.check_circle_rounded, color: Colors.green, size: 16),
                    const SizedBox(width: 6),
                    const Text('تم رفع الشعار بنجاح', style: TextStyle(color: Colors.green, fontWeight: FontWeight.bold, fontSize: 13, fontFamily: 'Cairo')),
                  ],
                )
              else
                TextButton.icon(
                  onPressed: _showImagePickerOptions,
                  icon: Icon(Icons.upload_rounded, size: 16, color: primaryColor),
                  label: Text('انقر لرفع الشعار (اختياري)', style: TextStyle(color: primaryColor, fontSize: 13, fontFamily: 'Cairo')),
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
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.photo_library_rounded),
              title: const Text('اختيار من معرض الصور', style: TextStyle(fontFamily: 'Cairo')),
              onTap: () {
                Navigator.of(context).pop();
                _pickImage(ImageSource.gallery);
              },
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt_rounded),
              title: const Text('التقاط صورة بالكاميرا', style: TextStyle(fontFamily: 'Cairo')),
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
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
          ),
          const SizedBox(height: 24),
          
          // Phone input
          TextFormField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(
              labelText: 'رقم الهاتف',
              prefixIcon: Icon(Icons.phone_android_rounded),
            ),
            validator: (v) => (v == null || v.trim().isEmpty) ? 'يرجى إدخال رقم الهاتف' : null,
          ),
          const SizedBox(height: 16),
          
          // Password input
          TextFormField(
            controller: _passwordController,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'كلمة المرور',
              prefixIcon: Icon(Icons.lock_outline_rounded),
            ),
            validator: (v) => (v == null || v.length < 6) ? 'كلمة المرور يجب أن لا تقل عن 6 رموز' : null,
          ),
          const SizedBox(height: 16),
          
          // Confirm Password input
          TextFormField(
            controller: _confirmPasswordController,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'تأكيد كلمة المرور',
              prefixIcon: Icon(Icons.lock_outline_rounded),
            ),
            validator: (v) => (v == null || v.isEmpty) ? 'يرجى تأكيد كلمة المرور' : null,
          ),
        ],
      ),
    );
  }

  // STEP 4: Zone Selection (منفصلة)
  Widget _buildStepZoneSelection(Color primaryColor) {
    if (_loadingZones) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(40),
          child: Column(
            children: [
              CircularProgressIndicator(),
              SizedBox(height: 16),
              Text('جارٍ تحميل المناطق...', style: TextStyle(color: Color(0xFF64748B), fontFamily: 'Cairo')),
            ],
          ),
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // العنوان
        const Text(
          'اختر منطقة عملك',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFF1E293B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 6),
        const Text(
          'ستُحدد أسعار التوصيل بناءً على المنطقة التي تختارها.',
          style: TextStyle(fontSize: 13, color: Color(0xFF64748B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 24),

        // كروت المناطق
        if (_restaurantZones.isEmpty)
          Center(
            child: Container(
              padding: const EdgeInsets.all(24),
              child: const Column(
                children: [
                  Icon(Icons.location_off_rounded, size: 48, color: Color(0xFFCBD5E1)),
                  SizedBox(height: 12),
                  Text('لا توجد مناطق متاحة حالياً', style: TextStyle(color: Color(0xFF94A3B8), fontFamily: 'Cairo')),
                ],
              ),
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
              return GestureDetector(
                onTap: () => setState(() => _selectedZoneId = zId),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                  decoration: BoxDecoration(
                    color: isSelected ? primaryColor : Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isSelected ? primaryColor : const Color(0xFFE2E8F0),
                      width: isSelected ? 2 : 1,
                    ),
                    boxShadow: isSelected
                        ? [BoxShadow(color: primaryColor.withOpacity(0.2), blurRadius: 6, offset: const Offset(0, 3))]
                        : [const BoxShadow(color: Color(0x05000000), blurRadius: 4, offset: Offset(0, 2))],
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: isSelected ? Colors.white.withOpacity(0.2) : const Color(0xFFF1F5F9),
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          Icons.location_city_rounded,
                          size: 16,
                          color: isSelected ? Colors.white : primaryColor,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          zone['name'].toString(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: isSelected ? Colors.white : const Color(0xFF1E293B),
                            fontFamily: 'Cairo',
                          ),
                        ),
                      ),
                      if (isSelected)
                        const Icon(
                          Icons.check_circle_rounded,
                          color: Colors.white,
                          size: 16,
                        ),
                    ],
                  ),
                ),
              );
            },
          ),

        const SizedBox(height: 16),

        if (_selectedZoneId == null)
          Container(
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFBEB),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFFCD34D)),
            ),
            child: const Row(
              children: [
                Icon(Icons.info_outline_rounded, size: 16, color: Color(0xFFD97706)),
                SizedBox(width: 8),
                Text('يرجى اختيار منطقتك للمتابعة', style: TextStyle(fontSize: 12, color: Color(0xFFD97706), fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
              ],
            ),
          ),

      ],
    );
  }

  // STEP 5: Map Location (منفصلة)
  Widget _buildStepMapLocation(Color primaryColor) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // العنوان
        const Text(
          'تحديد موقعك الجغرافي',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Color(0xFF1E293B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 6),
        const Text(
          'حدد موقع متجرك بدقة بالنقر على الخريطة أدناه، أو استخدم زر تحديد الموقع التلقائي.',
          style: TextStyle(fontSize: 13, color: Color(0xFF64748B), fontFamily: 'Cairo'),
        ),
        const SizedBox(height: 20),

        // الخريطة (في الأعلى)
        ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: Container(
            height: 300,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: const Color(0xFFE2E8F0), width: 1.5),
            ),
            child: FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: _selectedLocation ?? const LatLng(33.3152, 44.3661),
                initialZoom: 13.0,
                onTap: (tapPosition, point) {
                  setState(() => _selectedLocation = point);
                },
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.alsnd.restaurant',
                ),
                if (_selectedLocation != null)
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: _selectedLocation!,
                        width: 44,
                        height: 44,
                        alignment: Alignment.center,
                        child: const Icon(Icons.location_on_rounded, color: Colors.red, size: 44),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),

        // زر GPS (في الأسفل)
        SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: _fetchingLocation ? null : _getCurrentLocation,
            icon: _fetchingLocation
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.white)))
                : const Icon(Icons.my_location_rounded, size: 20),
            label: Text(
              _fetchingLocation ? 'جارٍ تحديد الموقع...' : '📍 تحديد موقعي تلقائياً (GPS)',
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, fontFamily: 'Cairo'),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.blue.shade600,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 15),
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
        ),
        const SizedBox(height: 16),

        // حالة الموقع
        if (_selectedLocation != null)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: Colors.green.withOpacity(0.07),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.green.withOpacity(0.25)),
            ),
            child: Row(
              children: [
                const Icon(Icons.check_circle_rounded, color: Colors.green, size: 18),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'تم تحديد الموقع بنجاح ✓\n(${_selectedLocation!.latitude.toStringAsFixed(5)}, ${_selectedLocation!.longitude.toStringAsFixed(5)})',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Color(0xFF15803D), fontFamily: 'Cairo', height: 1.5),
                  ),
                ),
              ],
            ),
          )
        else
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFBEB),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFFCD34D)),
            ),
            child: const Row(
              children: [
                Icon(Icons.touch_app_rounded, size: 18, color: Color(0xFFD97706)),
                SizedBox(width: 10),
                Text('انقر على الخريطة لتحديد موقعك', style: TextStyle(fontSize: 12, color: Color(0xFFD97706), fontFamily: 'Cairo', fontWeight: FontWeight.bold)),
              ],
            ),
          ),
      ],
    );
  }

}

