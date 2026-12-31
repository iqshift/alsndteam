import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/widgets/slide_to_confirm_button.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';

class OrderFormScreen extends StatefulWidget {
  const OrderFormScreen({super.key});

  @override
  State<OrderFormScreen> createState() => _OrderFormScreenState();
}

class _OrderFormScreenState extends State<OrderFormScreen> {
  final _notesController = TextEditingController();
  String _selectedVehicle = 'bike'; // 'bike' | 'car'

  @override
  void initState() {
    super.initState();
    final orderState = context.read<OrderBloc>().state;
    if (orderState is! OrderReady || orderState.zones.isEmpty) {
      context.read<OrderBloc>().add(OrderLoadZones());
    }
  }

  @override
  void dispose() {
    _notesController.dispose();
    super.dispose();
  }

  String? _resolveDefaultZoneId(List<dynamic> zones) {
    if (zones.isEmpty) return null;
    final neighborhoods = zones.where((z) => z['isGroup'] != true).toList();
    final target = neighborhoods.isNotEmpty ? neighborhoods.first : zones.first;
    return target['id']?.toString();
  }

  bool _submitQuickOrder(BuildContext context, List<dynamic> zones) {
    final authState = context.read<AuthBloc>().state;
    final isPending =
        authState is AuthAuthenticated && authState.user['status'] == 'pending';

    if (isPending) {
      _showPendingAlert(context);
      return false;
    }

    final defaultZoneId = _resolveDefaultZoneId(zones);
    if (defaultZoneId == null || defaultZoneId.isEmpty) {
      context.read<OrderBloc>().add(OrderLoadZones());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text(
            'جاري تحميل البيانات، يرجى المحاولة بعد لحظة',
            textAlign: TextAlign.center,
            style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold),
          ),
          backgroundColor: Colors.amber.shade800,
          behavior: SnackBarBehavior.floating,
          margin: const EdgeInsets.all(16),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      );
      return false;
    }

    final notes = _notesController.text.trim();
    final vehicleLabel = _selectedVehicle == 'car' ? 'سيارة' : 'دراجة';
    final combinedNotes = notes.isNotEmpty
        ? 'المركبة: $vehicleLabel | $notes'
        : 'المركبة: $vehicleLabel';

    FocusScope.of(context).unfocus();
    context.read<OrderBloc>().add(OrderSubmit(
          customerPhone: 'لا يوجد',
          customerAddress: 'لا يوجد',
          nearestLandmark: combinedNotes,
          orderValue: 0,
          zoneId: defaultZoneId,
          vehicleType: _selectedVehicle,
        ));
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;

    return Scaffold(
      backgroundColor: const Color(0xFFF4F7FE),
      appBar: AppBar(
        title: const Text('طلب سائق'),
        elevation: 0,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 20),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: BlocListener<OrderBloc, OrderState>(
        listener: (context, state) {
          if (state is OrderSubmitted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: const Text(
                  'تم إرسال الطلب بنجاح! جاري البحث عن أقرب سائق...',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                      fontFamily: 'Cairo', fontWeight: FontWeight.bold),
                ),
                backgroundColor: Theme.of(context).colorScheme.secondary,
                behavior: SnackBarBehavior.floating,
                margin: const EdgeInsets.all(16),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14)),
              ),
            );
            Navigator.pop(context);
          } else if (state is OrderError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  state.message,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                      fontFamily: 'Cairo', fontWeight: FontWeight.bold),
                ),
                backgroundColor: Theme.of(context).colorScheme.error,
                behavior: SnackBarBehavior.floating,
                margin: const EdgeInsets.all(16),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14)),
              ),
            );
          }
        },
        child: BlocBuilder<OrderBloc, OrderState>(
          builder: (context, state) {
            final zones = state is OrderReady ? state.zones : [];
            final isSubmitting = state is OrderSubmitting ||
                (state is OrderReady && state.isSubmitting);

            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Vehicle Selection Section
                Expanded(
                  child: Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 20),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Text(
                            'اختر نوع المركبة',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w900,
                              fontFamily: 'Cairo',
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          const SizedBox(height: 6),
                          const Text(
                            'حدد وسيلة التوصيل المناسبة لطلبك ثم اسحب الشريط بالأسفل',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 13,
                              fontFamily: 'Cairo',
                              color: Color(0xFF64748B),
                            ),
                          ),
                          const SizedBox(height: 22),
                          _buildVehicleCard(
                            id: 'bike',
                            title: 'دراجة',
                            subtitle: 'توصيل سريع للطلبات اليومية والعادية',
                            imagePath: 'assets/images/vehicle_bike.webp',
                            primaryColor: primaryColor,
                            enabled: !isSubmitting,
                          ),
                          const SizedBox(height: 14),
                          _buildVehicleCard(
                            id: 'car',
                            title: 'سيارة',
                            subtitle: 'مناسبة للطلبات الكبيرة أو الحساسة',
                            imagePath: 'assets/images/vehicle_car.webp',
                            primaryColor: primaryColor,
                            enabled: !isSubmitting,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                // Bottom Bar: Notes field above Slide To Confirm
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.06),
                        blurRadius: 14,
                        offset: const Offset(0, -4),
                      ),
                    ],
                    border: const Border(
                      top: BorderSide(color: Color(0xFFF1F5F9), width: 1),
                    ),
                  ),
                  child: SafeArea(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextField(
                          controller: _notesController,
                          enabled: !isSubmitting,
                          minLines: 1,
                          maxLines: 3,
                          textInputAction: TextInputAction.done,
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF1E293B),
                          ),
                          decoration: InputDecoration(
                            labelText: 'ملاحظات (اختياري)',
                            hintText: 'أضف ملاحظة تظهر للسائق...',
                            prefixIcon:
                                const Icon(Icons.sticky_note_2_outlined),
                            filled: true,
                            fillColor: const Color(0xFFF8FAFC),
                            contentPadding: const EdgeInsets.symmetric(
                                horizontal: 14, vertical: 12),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide:
                                  const BorderSide(color: Color(0xFFE2E8F0)),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide:
                                  const BorderSide(color: Color(0xFFE2E8F0)),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                              borderSide:
                                  BorderSide(color: primaryColor, width: 1.8),
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        isSubmitting
                            ? Container(
                                height: 56,
                                decoration: BoxDecoration(
                                  color: const Color(0xFFEAEAEA),
                                  borderRadius: BorderRadius.circular(28),
                                ),
                                child: const Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.5,
                                        color: Color(0xFF1A1A1A),
                                      ),
                                    ),
                                    SizedBox(width: 12),
                                    Text(
                                      'جاري إرسال الطلب للسائقين...',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                        color: Color(0xFF1A1A1A),
                                      ),
                                    ),
                                  ],
                                ),
                              )
                            : SlideToConfirmButton(
                                label: _selectedVehicle == 'car'
                                    ? 'اسحب لطلب سيارة'
                                    : 'اسحب لطلب دراجة',
                                enabled: !isSubmitting,
                                onConfirmed: () =>
                                    _submitQuickOrder(context, zones),
                              ),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _buildVehicleCard({
    required String id,
    required String title,
    required String subtitle,
    required String imagePath,
    required Color primaryColor,
    required bool enabled,
  }) {
    final isSelected = _selectedVehicle == id;

    return GestureDetector(
      onTap: enabled
          ? () {
              HapticFeedback.selectionClick();
              setState(() => _selectedVehicle = id);
            }
          : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOutCubic,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: isSelected
              ? primaryColor.withValues(alpha: 0.06)
              : Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(
            color: isSelected ? primaryColor : const Color(0xFFE2E8F0),
            width: isSelected ? 2.2 : 1.2,
          ),
          boxShadow: [
            BoxShadow(
              color: isSelected
                  ? primaryColor.withValues(alpha: 0.14)
                  : Colors.black.withValues(alpha: 0.04),
              blurRadius: isSelected ? 18 : 10,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Row(
          children: [
            SizedBox(
              width: 112,
              height: 86,
              child: AnimatedScale(
                scale: isSelected ? 1.06 : 0.96,
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeOutCubic,
                child: Image.asset(
                  imagePath,
                  fit: BoxFit.contain,
                  cacheWidth: 320,
                ),
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                      color:
                          isSelected ? primaryColor : const Color(0xFF0F172A),
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 12,
                      height: 1.4,
                      color: Color(0xFF64748B),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              width: 26,
              height: 26,
              decoration: BoxDecoration(
                color: isSelected ? primaryColor : Colors.transparent,
                shape: BoxShape.circle,
                border: Border.all(
                  color: isSelected ? primaryColor : const Color(0xFFCBD5E1),
                  width: 2,
                ),
              ),
              child: isSelected
                  ? const Icon(
                      Icons.check_rounded,
                      size: 16,
                      color: Colors.white,
                    )
                  : null,
            ),
          ],
        ),
      ),
    );
  }

  void _showPendingAlert(BuildContext context) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 80,
                height: 80,
                decoration: const BoxDecoration(
                  color: Color(0xFFFFF3E0),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.hourglass_empty_rounded,
                  size: 40,
                  color: Color(0xFFFF8F00),
                ),
              ),
              const SizedBox(height: 20),
              const Text(
                'الحساب قيد المراجعة',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF1E293B),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'عذراً، لا يمكنك إرسال طلبات جديدة حالياً لأن حسابك لا يزال قيد التدقيق والمراجعة من قبل الإدارة.\n\nسيتم التواصل معك وتفعيل الحساب في أقرب وقت ممكن لتتمكن من استخدام كافة ميزات التوصيل.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 14,
                  height: 1.7,
                  color: Color(0xFF64748B),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    backgroundColor: Theme.of(context).primaryColor,
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14)),
                  ),
                  child: const Text(
                    'حسناً، سأنتظر',
                    style: TextStyle(
                      fontWeight: FontWeight.bold,
                      fontFamily: 'Cairo',
                      color: Colors.white,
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
