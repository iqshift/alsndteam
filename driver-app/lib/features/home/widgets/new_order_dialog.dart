import 'dart:async';
import 'package:flutter/material.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/core/services/new_order_sound_service.dart';

class NewOrderDialog extends StatefulWidget {
  final Map<String, dynamic> order;
  final VoidCallback onAccept;
  final VoidCallback onReject;

  const NewOrderDialog({
    super.key,
    required this.order,
    required this.onAccept,
    required this.onReject,
  });

  @override
  State<NewOrderDialog> createState() => _NewOrderDialogState();
}

class _NewOrderDialogState extends State<NewOrderDialog>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _animation;
  late int _countdown;
  Timer? _timer;
  late final String _orderSoundKey;
  bool _resolved = false;

  @override
  void initState() {
    super.initState();
    final durationSecs =
        (widget.order['decisionDuration'] as num?)?.toInt() ?? 30;
    _countdown = durationSecs;
    _orderSoundKey = (widget.order['id'] ?? widget.order['orderId'] ?? hashCode)
        .toString();
    NewOrderSoundService.instance.startForOrder(_orderSoundKey);

    _controller = AnimationController(
      duration: Duration(seconds: durationSecs),
      vsync: this,
    );
    _animation = Tween<double>(begin: 1, end: 0).animate(_controller);
    _controller.forward();

    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (mounted) {
        setState(() {
          _countdown--;
          if (_countdown <= 0) {
            timer.cancel();
            _reject();
          }
        });
      }
    });
  }

  void _accept() {
    if (_resolved) return;
    _resolved = true;
    _timer?.cancel();
    NewOrderSoundService.instance.stopForOrder(_orderSoundKey);
    widget.onAccept();
  }

  void _reject() {
    if (_resolved) return;
    _resolved = true;
    _timer?.cancel();
    NewOrderSoundService.instance.stopForOrder(_orderSoundKey);
    widget.onReject();
  }

  String _getStoreLabel(String? type) {
    if (type == null || type.isEmpty) return 'المطعم';
    if (type.contains('مطعم')) return 'المطعم';
    if (type.contains('بقالة')) return 'البقالة';
    if (type.contains('مكتبة')) return 'المكتبة';
    if (type.contains('ماركت')) return 'الماركت';
    if (type.contains('كوزمتك')) return 'الكوزمتك';
    if (type.contains('محل')) return 'المحل';
    return type;
  }

  IconData _getBusinessIcon(String? type) {
    if (type == null || type.isEmpty) return Icons.storefront_rounded;
    if (type.contains('مطعم')) return Icons.restaurant_rounded;
    if (type.contains('بقالة') || type.contains('ماركت')) {
      return Icons.shopping_basket_rounded;
    }
    if (type.contains('مكتبة')) return Icons.local_library_rounded;
    if (type.contains('كوزمتك')) return Icons.brush_rounded;
    return Icons.storefront_rounded;
  }

  @override
  void dispose() {
    _controller.dispose();
    _timer?.cancel();
    NewOrderSoundService.instance.stopForOrder(_orderSoundKey);
    super.dispose();
  }

  Widget _buildRestaurantAvatar(String? imagePath, String? type) {
    String? fullUrl;
    if (imagePath != null && imagePath.isNotEmpty) {
      if (imagePath.startsWith('http')) {
        fullUrl = imagePath;
      } else {
        fullUrl = '${AppConstants.socketUrl}$imagePath';
      }
    }

    return Container(
      width: 56,
      height: 56,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        border: Border.all(
            color: const Color(0xFF5C73FF).withValues(alpha: 0.3), width: 2),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: ClipOval(
        child: fullUrl != null
            ? Image.network(
                fullUrl,
                width: 56,
                height: 56,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => _buildDefaultAvatar(type),
              )
            : _buildDefaultAvatar(type),
      ),
    );
  }

  Widget _buildDefaultAvatar(String? type) {
    return Container(
      width: 56,
      height: 56,
      color: const Color(0xFF5C73FF).withValues(alpha: 0.1),
      child: Icon(
        _getBusinessIcon(type),
        size: 28,
        color: const Color(0xFF5C73FF),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final type = widget.order['businessType']?.toString();
    final restaurantName =
        widget.order['restaurantName']?.toString() ?? 'غير معروف';
    final restaurantImage = widget.order['restaurantImage']?.toString();
    final zoneName = (widget.order['zoneName'] ??
            widget.order['restaurantZoneName'] ??
            widget.order['zone']?['name'] ??
            widget.order['restaurantAddress'] ??
            '')
        .toString()
        .trim();
    final hasZone = zoneName.isNotEmpty && zoneName != 'لا يوجد';

    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      elevation: 16,
      backgroundColor: Theme.of(context).cardColor,
      child: Padding(
        padding: const EdgeInsets.all(22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: _buildRestaurantAvatar(restaurantImage, type),
            ),
            const SizedBox(height: 12),
            Text(
              restaurantName,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w900,
                color: Theme.of(context).colorScheme.onSurface,
                fontFamily: 'Cairo',
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'طلب جديد متاح لـ ${_getStoreLabel(type)}',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12,
                color: Color(0xFF64748B),
                fontWeight: FontWeight.w600,
                fontFamily: 'Cairo',
              ),
            ),
            if (hasZone) ...[
              const SizedBox(height: 10),
              Center(
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                  decoration: BoxDecoration(
                    color:
                        Theme.of(context).primaryColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.location_on_rounded,
                          size: 15, color: Theme.of(context).primaryColor),
                      const SizedBox(width: 4),
                      Text(
                        zoneName,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: Theme.of(context).primaryColor,
                          fontFamily: 'Cairo',
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 16),
            if (((widget.order['nearestLandmark']?.toString().trim() ?? '')
                    .replaceFirst(
                        RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
                    .trim())
                .isNotEmpty &&
                ((widget.order['nearestLandmark']?.toString().trim() ?? '')
                    .replaceFirst(
                        RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
                    .trim()) !=
                    'لا يوجد') ...[
              _buildInfoRow(
                Icons.sticky_note_2_rounded,
                'ملاحظات',
                (widget.order['nearestLandmark']?.toString().trim() ?? '')
                    .replaceFirst(
                        RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
                    .trim(),
                iconColor: const Color(0xFFF59E0B),
              ),
              const SizedBox(height: 20),
            ],

            // Countdown Progress bar
            AnimatedBuilder(
              animation: _animation,
              builder: (context, child) {
                final color = _countdown > 10
                    ? const Color(0xFF5C73FF)
                    : const Color(0xFFEF4444);
                return Column(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: LinearProgressIndicator(
                        value: _animation.value,
                        minHeight: 6,
                        backgroundColor: const Color(0xFFF1F5F9),
                        valueColor: AlwaysStoppedAnimation<Color>(color),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.hourglass_bottom_rounded,
                            size: 14, color: color),
                        const SizedBox(width: 4),
                        Text(
                          'متبقي $_countdown ثانية لاتخاذ القرار',
                          style: TextStyle(
                            color: color,
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ],
                );
              },
            ),
            const SizedBox(height: 20),

            // Action Buttons (Accept / Skip)
            Row(
              children: [
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: _accept,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF10B981),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                      elevation: 0,
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.check_circle_rounded, size: 20),
                        SizedBox(width: 6),
                        Text(
                          'قبول الطلب',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 1,
                  child: OutlinedButton(
                    onPressed: _reject,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFFEF4444),
                      side: const BorderSide(
                          color: Color(0xFFEF4444), width: 1.5),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.close_rounded, size: 18),
                        SizedBox(width: 4),
                        Text(
                          'تخطي',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoRow(IconData icon, String label, String value,
      {required Color iconColor}) {
    return Row(
      children: [
        Container(
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: iconColor.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(icon, size: 16, color: iconColor),
        ),
        const SizedBox(width: 10),
        Text(
          '$label: ',
          style: const TextStyle(
            color: Color(0xFF64748B),
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
          ),
        ),
        Expanded(
          child: Text(
            value,
            style: const TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 13.5,
              color: Color(0xFF1E293B),
            ),
          ),
        ),
      ],
    );
  }
}
