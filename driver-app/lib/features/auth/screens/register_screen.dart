import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/auth/screens/upload_photo_screen.dart';
import 'package:driver_app/features/auth/screens/login_screen.dart';
import 'package:driver_app/features/profile/widgets/driver_policy_bottom_sheet.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();
  bool _obscurePassword = true;
  bool _obscureConfirmPassword = true;
  bool _agreeToTerms = false;
  String _selectedVehicle = 'bike'; // 'bike' | 'car'

  List<dynamic> _governorates = [];
  String? _selectedGovernorateId;
  bool _isLoadingGovernorates = true;

  @override
  void initState() {
    super.initState();
    _loadGovernorates();
  }

  Future<void> _loadGovernorates() async {
    try {
      final list = await ApiService().getPublicGovernorates();
      if (mounted) {
        setState(() {
          _governorates = list;
          _isLoadingGovernorates = false;
          if (_governorates.isNotEmpty) {
            _selectedGovernorateId = _governorates.first['id']?.toString();
          }
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _isLoadingGovernorates = false);
      }
    }
  }

  void _openPolicyModal(bool isTerms) {
    DriverPolicyBottomSheet.show(context, isTerms: isTerms);
  }

  void _showError(String msg) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          msg,
          textAlign: TextAlign.center,
          style: const TextStyle(
              fontFamily: 'Cairo', fontWeight: FontWeight.bold, fontSize: 13),
        ),
        backgroundColor: Theme.of(context).colorScheme.error,
        behavior: SnackBarBehavior.floating,
        margin: const EdgeInsets.only(bottom: 24, left: 16, right: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  void _submitRegister() {
    if (!_formKey.currentState!.validate()) return;
    if (!_agreeToTerms) {
      _showError('يرجى الموافقة على شروط الاستخدام وسياسة الخصوصية');
      return;
    }
    if (_selectedGovernorateId == null || _selectedGovernorateId!.isEmpty) {
      _showError('يرجى اختيار المحافظة للاستمرار');
      return;
    }

    FocusScope.of(context).unfocus();
    SharedPreferences.getInstance()
        .then((prefs) => prefs.setString('driver_vehicle_type', _selectedVehicle));

    context.read<AuthBloc>().add(
          AuthRegisterRequested(
            name: _nameController.text.trim(),
            phone: _phoneController.text.trim(),
            password: _passwordController.text,
            governorateId: _selectedGovernorateId,
            vehicleType: _selectedVehicle,
          ),
        );
  }

  InputDecoration _restaurantStyleInput({
    required String label,
    required IconData icon,
    required Color primaryColor,
    required bool isDark,
    Widget? suffix,
  }) {
    return InputDecoration(
      counterText: '',
      labelText: label,
      labelStyle: TextStyle(
        fontFamily: 'Cairo',
        color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B),
      ),
      prefixIcon: Icon(icon,
          color: isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B)),
      suffixIcon: suffix,
      filled: true,
      fillColor: isDark ? const Color(0xFF1E293B) : Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: Colors.grey.withValues(alpha: 0.15)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(
          color: isDark
              ? const Color(0xFF334155)
              : Colors.grey.withValues(alpha: 0.18),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: primaryColor, width: 2),
      ),
    );
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: isDark ? const Color(0xFF0F172A) : const Color(0xFFF4F7FE),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: Icon(
            Icons.arrow_back_ios_new_rounded,
            size: 20,
            color: isDark ? Colors.white : const Color(0xFF1E293B),
          ),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthAuthenticated) {
            Navigator.pushAndRemoveUntil(
              context,
              MaterialPageRoute(builder: (_) => const UploadPhotoScreen()),
              (route) => false,
            );
          } else if (state is AuthError) {
            _showError(state.message);
          }
        },
        child: GestureDetector(
          onTap: () => FocusScope.of(context).unfocus(),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 4, 24, 28),
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'إنشاء حساب شريك توصيل',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w900,
                      color: isDark ? Colors.white : const Color(0xFF1E293B),
                      fontFamily: 'Cairo',
                    ),
                  ),
                        const SizedBox(height: 4),
                        Text(
                          'اختر مركبتك وأدخل بياناتك للبدء مباشرة',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 13,
                            color: isDark
                                ? const Color(0xFF94A3B8)
                                : const Color(0xFF64748B),
                            fontFamily: 'Cairo',
                          ),
                        ),
                        const SizedBox(height: 20),

                        // Vehicle Type (Bike top / Car bottom)
                        _buildVehicleOption(
                          id: 'bike',
                          title: 'دراجة',
                          subtitle: 'توصيل سريع للطلبات اليومية',
                          imagePath: 'assets/images/vehicle_bike.webp',
                          primaryColor: primaryColor,
                          isDark: isDark,
                        ),
                        const SizedBox(height: 10),
                        _buildVehicleOption(
                          id: 'car',
                          title: 'سيارة',
                          subtitle: 'للطلبات الكبيرة والخاصة',
                          imagePath: 'assets/images/vehicle_car.webp',
                          primaryColor: primaryColor,
                          isDark: isDark,
                        ),
                        const SizedBox(height: 16),

                        // Governorate
                        _isLoadingGovernorates
                            ? Container(
                                height: 56,
                                decoration: BoxDecoration(
                                  color: isDark
                                      ? const Color(0xFF1E293B)
                                      : Colors.white,
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(
                                      color:
                                          Colors.grey.withValues(alpha: 0.18)),
                                ),
                                child: const Center(
                                  child: SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                        strokeWidth: 2),
                                  ),
                                ),
                              )
                            : DropdownButtonFormField<String>(
                                initialValue: _selectedGovernorateId,
                                isExpanded: true,
                                dropdownColor: isDark
                                    ? const Color(0xFF1E293B)
                                    : Colors.white,
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontWeight: FontWeight.bold,
                                  color: isDark
                                      ? Colors.white
                                      : const Color(0xFF1E293B),
                                ),
                                decoration: _restaurantStyleInput(
                                  label: 'المحافظة',
                                  icon: Icons.location_city_rounded,
                                  primaryColor: primaryColor,
                                  isDark: isDark,
                                ),
                                items: _governorates
                                    .map((gov) => DropdownMenuItem<String>(
                                          value: gov['id']?.toString(),
                                          child: Text(
                                            gov['name']?.toString() ?? '',
                                            style: const TextStyle(
                                                fontFamily: 'Cairo',
                                                fontWeight: FontWeight.w600),
                                          ),
                                        ))
                                    .toList(),
                                onChanged: (val) => setState(
                                    () => _selectedGovernorateId = val),
                              ),
                        const SizedBox(height: 14),

                        // Full Name
                        TextFormField(
                          controller: _nameController,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
                            color: isDark
                                ? Colors.white
                                : const Color(0xFF1E293B),
                          ),
                          decoration: _restaurantStyleInput(
                            label: 'الاسم الكامل',
                            icon: Icons.person_outline_rounded,
                            primaryColor: primaryColor,
                            isDark: isDark,
                          ),
                          validator: (v) => (v == null || v.trim().length < 2)
                              ? 'يرجى إدخال الاسم الكامل'
                              : null,
                        ),
                        const SizedBox(height: 14),

                        // Phone
                        TextFormField(
                          controller: _phoneController,
                          keyboardType: TextInputType.phone,
                          textDirection: TextDirection.ltr,
                          textAlign: TextAlign.right,
                          maxLength: 11,
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly,
                            LengthLimitingTextInputFormatter(11),
                          ],
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
                            color: isDark
                                ? Colors.white
                                : const Color(0xFF1E293B),
                          ),
                          decoration: _restaurantStyleInput(
                            label: 'رقم الهاتف',
                            icon: Icons.phone_android_rounded,
                            primaryColor: primaryColor,
                            isDark: isDark,
                          ),
                          validator: (v) {
                            final phone = v?.trim() ?? '';
                            if (phone.isEmpty) return 'يرجى إدخال رقم الهاتف';
                            if (!phone.startsWith('07') || phone.length != 11) {
                              return 'رقم الهاتف يجب أن يبدأ بـ 07 ويتكون من 11 رقماً';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 14),

                        // Password
                        TextFormField(
                          controller: _passwordController,
                          obscureText: _obscurePassword,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
                            color: isDark
                                ? Colors.white
                                : const Color(0xFF1E293B),
                          ),
                          decoration: _restaurantStyleInput(
                            label: 'كلمة المرور',
                            icon: Icons.lock_outline_rounded,
                            primaryColor: primaryColor,
                            isDark: isDark,
                            suffix: IconButton(
                              icon: Icon(
                                _obscurePassword
                                    ? Icons.visibility_off_rounded
                                    : Icons.visibility_rounded,
                                color: const Color(0xFF94A3B8),
                              ),
                              onPressed: () => setState(
                                  () => _obscurePassword = !_obscurePassword),
                            ),
                          ),
                          validator: (v) => (v == null || v.length < 6)
                              ? 'كلمة المرور يجب أن لا تقل عن 6 رموز'
                              : null,
                        ),
                        const SizedBox(height: 14),

                        // Confirm Password
                        TextFormField(
                          controller: _confirmPasswordController,
                          obscureText: _obscureConfirmPassword,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
                            color: isDark
                                ? Colors.white
                                : const Color(0xFF1E293B),
                          ),
                          decoration: _restaurantStyleInput(
                            label: 'تأكيد كلمة المرور',
                            icon: Icons.lock_reset_rounded,
                            primaryColor: primaryColor,
                            isDark: isDark,
                            suffix: IconButton(
                              icon: Icon(
                                _obscureConfirmPassword
                                    ? Icons.visibility_off_rounded
                                    : Icons.visibility_rounded,
                                color: const Color(0xFF94A3B8),
                              ),
                              onPressed: () => setState(() =>
                                  _obscureConfirmPassword =
                                      !_obscureConfirmPassword),
                            ),
                          ),
                          validator: (v) => v != _passwordController.text
                              ? 'كلمتا المرور غير متطابقتين'
                              : null,
                        ),
                        const SizedBox(height: 16),

                        // Terms
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            SizedBox(
                              width: 24,
                              height: 24,
                              child: Checkbox(
                                value: _agreeToTerms,
                                activeColor: primaryColor,
                                shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(6)),
                                onChanged: (val) =>
                                    setState(() => _agreeToTerms = val ?? false),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Wrap(
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  Text(
                                    'أوافق على ',
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      color: isDark
                                          ? const Color(0xFF94A3B8)
                                          : const Color(0xFF64748B),
                                    ),
                                  ),
                                  GestureDetector(
                                    onTap: () => _openPolicyModal(true),
                                    child: Text(
                                      'شروط الاستخدام',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                        color: primaryColor,
                                        decoration: TextDecoration.underline,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    ' و ',
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 12,
                                      color: isDark
                                          ? const Color(0xFF94A3B8)
                                          : const Color(0xFF64748B),
                                    ),
                                  ),
                                  GestureDetector(
                                    onTap: () => _openPolicyModal(false),
                                    child: Text(
                                      'سياسة الخصوصية',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                        color: primaryColor,
                                        decoration: TextDecoration.underline,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 24),

                        // Submit Button (مطابق لتطبيق المطعم)
                        BlocBuilder<AuthBloc, AuthState>(
                          builder: (context, state) {
                            final isLoading = state is AuthLoading;
                            return ElevatedButton(
                              onPressed: isLoading ? null : _submitRegister,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: primaryColor,
                                foregroundColor: Colors.white,
                                elevation: 0,
                                minimumSize: const Size.fromHeight(56),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(16),
                                ),
                              ),
                              child: isLoading
                                  ? const SizedBox(
                                      height: 24,
                                      width: 24,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.5,
                                        valueColor:
                                            AlwaysStoppedAnimation<Color>(
                                                Colors.white),
                                      ),
                                    )
                                  : const Text(
                                      'إنشاء الحساب',
                                      style: TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.bold,
                                        fontFamily: 'Cairo',
                                      ),
                                    ),
                            );
                          },
                        ),
                        const SizedBox(height: 16),

                        Wrap(
                          alignment: WrapAlignment.center,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              'لديك حساب بالفعل؟',
                              style: TextStyle(
                                fontFamily: 'Cairo',
                                fontSize: 13.5,
                                color: isDark
                                    ? const Color(0xFF94A3B8)
                                    : const Color(0xFF64748B),
                              ),
                            ),
                            TextButton(
                              onPressed: () {
                                Navigator.pushReplacement(
                                  context,
                                  MaterialPageRoute(
                                      builder: (_) => const LoginScreen()),
                                );
                              },
                              child: Text(
                                'تسجيل الدخول',
                                style: TextStyle(
                                  fontFamily: 'Cairo',
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.bold,
                                  color: primaryColor,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
  }

  Widget _buildVehicleOption({
    required String id,
    required String title,
    required String subtitle,
    required String imagePath,
    required Color primaryColor,
    required bool isDark,
  }) {
    final isSelected = _selectedVehicle == id;

    return GestureDetector(
      onTap: () {
        HapticFeedback.selectionClick();
        setState(() => _selectedVehicle = id);
      },
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOutCubic,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: isSelected
              ? primaryColor.withValues(alpha: 0.08)
              : (isDark ? const Color(0xFF1E293B) : Colors.white),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isSelected
                ? primaryColor
                : (isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0)),
            width: isSelected ? 2 : 1.2,
          ),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 84,
              height: 60,
              child: AnimatedScale(
                scale: isSelected ? 1.05 : 0.96,
                duration: const Duration(milliseconds: 200),
                child: Image.asset(
                  imagePath,
                  fit: BoxFit.contain,
                  cacheWidth: 280,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: isSelected
                          ? primaryColor
                          : (isDark ? Colors.white : const Color(0xFF0F172A)),
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      color: isDark
                          ? const Color(0xFF94A3B8)
                          : const Color(0xFF64748B),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                color: isSelected ? primaryColor : Colors.transparent,
                shape: BoxShape.circle,
                border: Border.all(
                  color: isSelected ? primaryColor : const Color(0xFFCBD5E1),
                  width: 1.8,
                ),
              ),
              child: isSelected
                  ? const Icon(Icons.check_rounded,
                      size: 14, color: Colors.white)
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}
