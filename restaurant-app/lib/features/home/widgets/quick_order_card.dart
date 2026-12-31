import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/widgets/slide_to_confirm_button.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';

class QuickOrderCard extends StatefulWidget {
  final List<dynamic> zones;
  final bool isSubmitting;

  const QuickOrderCard({
    super.key,
    required this.zones,
    this.isSubmitting = false,
  });

  @override
  State<QuickOrderCard> createState() => _QuickOrderCardState();
}

class _QuickOrderCardState extends State<QuickOrderCard> {
  final _notesController = TextEditingController();
  String _selectedVehicle = 'bike'; // 'bike' | 'car'

  @override
  void dispose() {
    _notesController.dispose();
    super.dispose();
  }

  String? _resolveDefaultZoneId() {
    if (widget.zones.isEmpty) return null;
    final neighborhoods =
        widget.zones.where((z) => z['isGroup'] != true).toList();
    final target =
        neighborhoods.isNotEmpty ? neighborhoods.first : widget.zones.first;
    return target['id']?.toString();
  }

  bool _submit() {
    final defaultZoneId = _resolveDefaultZoneId();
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
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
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
    _notesController.clear();
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'طلب سائق مباشر',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 17,
              fontWeight: FontWeight.w900,
              color: Color(0xFF0F172A),
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'اختر المركبة المناسبة ثم اسحب الشريط بالأسفل',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12,
              color: Color(0xFF64748B),
            ),
          ),
          const SizedBox(height: 14),

          // Bike (top) / Car (bottom) Selector
          _buildVehicleOption(
            id: 'bike',
            title: 'دراجة',
            subtitle: 'توصيل سريع للطلبات العادية',
            imagePath: 'assets/images/vehicle_bike.webp',
            primaryColor: primaryColor,
          ),
          const SizedBox(height: 10),
          _buildVehicleOption(
            id: 'car',
            title: 'سيارة',
            subtitle: 'للطلبات الكبيرة أو الحساسة',
            imagePath: 'assets/images/vehicle_car.webp',
            primaryColor: primaryColor,
          ),
          const SizedBox(height: 14),

          // Notes input above Slide button
          TextField(
            controller: _notesController,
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
              prefixIcon: const Icon(Icons.sticky_note_2_outlined, size: 20),
              filled: true,
              fillColor: const Color(0xFFF8FAFC),
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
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
                borderSide: BorderSide(color: primaryColor, width: 1.8),
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Slide to confirm (keeps full screen visible while submitting)
          widget.isSubmitting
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
                  onConfirmed: _submit,
                ),
        ],
      ),
    );
  }

  Widget _buildVehicleOption({
    required String id,
    required String title,
    required String subtitle,
    required String imagePath,
    required Color primaryColor,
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
              ? primaryColor.withValues(alpha: 0.06)
              : Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: isSelected ? primaryColor : const Color(0xFFE2E8F0),
            width: isSelected ? 2 : 1.2,
          ),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 92,
              height: 68,
              child: AnimatedScale(
                scale: isSelected ? 1.06 : 0.96,
                duration: const Duration(milliseconds: 200),
                child: Image.asset(
                  imagePath,
                  fit: BoxFit.contain,
                  cacheWidth: 300,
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
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color:
                          isSelected ? primaryColor : const Color(0xFF1E293B),
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 11.5,
                      color: Color(0xFF64748B),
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
