import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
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

    FocusScope.of(context).unfocus();
    context.read<OrderBloc>().add(OrderSubmit(
          customerPhone: 'لا يوجد',
          customerAddress: 'لا يوجد',
          nearestLandmark: notes.isNotEmpty ? notes : 'لا يوجد',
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
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.xl,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header with clear typographic hierarchy & negative space
          const Text(
            'طلب سائق مباشر',
            textAlign: TextAlign.start,
            style: AppTypography.pageTitle,
          ),
          const SizedBox(height: AppSpacing.xxs),
          const Text(
            'اختر المركبة المناسبة ثم اسحب الشريط بالأسفل',
            textAlign: TextAlign.start,
            style: AppTypography.body,
          ),
          const SizedBox(height: AppSpacing.md),

          // Surface 1 Container grouping vehicle selection cleanly
          _buildVehicleOption(
            id: 'bike',
            title: 'دراجة',
            subtitle: 'توصيل سريع للطلبات العادية',
            imagePath: 'assets/images/vehicle_bike.webp',
            primaryColor: primaryColor,
          ),
          const SizedBox(height: AppSpacing.xs),
          _buildVehicleOption(
            id: 'car',
            title: 'سيارة',
            subtitle: 'للطلبات الكبيرة أو الحساسة',
            imagePath: 'assets/images/vehicle_car.webp',
            primaryColor: primaryColor,
          ),
          const SizedBox(height: AppSpacing.md),

          // Notes input (Surface 1 with consistent 12px radius & 1px border)
          TextField(
            controller: _notesController,
            minLines: 1,
            maxLines: 3,
            textInputAction: TextInputAction.done,
            style: const TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.ink1,
            ),
            decoration: InputDecoration(
              labelText: 'ملاحظات للسائق (اختياري)',
              hintText: 'اكتب أي ملاحظة مهمة حول الطلب...',
              prefixIcon: const Icon(
                Icons.sticky_note_2_outlined,
                size: 20,
                color: AppColors.ink3,
              ),
              filled: true,
              fillColor: AppColors.surface1,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: const BorderSide(color: AppColors.borderSubtle),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: const BorderSide(color: AppColors.borderSubtle),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppRadius.md),
                borderSide: BorderSide(color: primaryColor, width: 1.5),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Slide to confirm (keeps full screen visible while submitting)
          widget.isSubmitting
              ? Container(
                  height: 56,
                  decoration: BoxDecoration(
                    color: AppColors.surface2,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                    border: Border.all(color: AppColors.borderSubtle),
                  ),
                  child: const Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.5,
                          color: AppColors.ink1,
                        ),
                      ),
                      SizedBox(width: AppSpacing.sm),
                      Text(
                        'جاري إرسال الطلب للسائقين...',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.ink1,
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
        duration: const Duration(milliseconds: 180),
        curve: Curves.easeOutCubic,
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.sm,
        ),
        decoration: BoxDecoration(
          color: AppColors.surface1,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          border: Border.all(
            color: isSelected ? primaryColor : AppColors.borderSubtle,
            width: isSelected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            SizedBox(
              width: 88,
              height: 64,
              child: Image.asset(
                imagePath,
                fit: BoxFit.contain,
                cacheWidth: 280,
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: AppTypography.cardTitle.copyWith(
                      color: isSelected ? primaryColor : AppColors.ink1,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    subtitle,
                    style: AppTypography.caption.copyWith(fontSize: 12),
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            AnimatedContainer(
              duration: const Duration(milliseconds: 160),
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                color: isSelected ? primaryColor : AppColors.surface1,
                shape: BoxShape.circle,
                border: Border.all(
                  color: isSelected ? primaryColor : AppColors.borderStrong,
                  width: 1.5,
                ),
              ),
              child: isSelected
                  ? const Icon(Icons.check_rounded,
                      size: 16, color: Colors.white)
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}
