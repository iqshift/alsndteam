import 'dart:async';
import 'package:flutter/material.dart';
import 'package:driver_app/core/utils/price_formatter.dart';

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

  @override
  void initState() {
    super.initState();
    final durationSecs = (widget.order['decisionDuration'] as num?)?.toInt() ?? 30;
    _countdown = durationSecs;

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
            widget.onReject();
          }
        });
      }
    });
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

  @override
  void dispose() {
    _controller.dispose();
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final type = widget.order['businessType']?.toString();
    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      elevation: 16,
      backgroundColor: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF59E0B).withOpacity(0.08),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.notification_important_rounded,
                  color: Color(0xFFF59E0B),
                  size: 44,
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'طلب جديد متاح!',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w900,
                color: Color(0xFF1E293B),
              ),
            ),
            const SizedBox(height: 20),
            _buildInfoRow(
              Icons.storefront_rounded,
              _getStoreLabel(type),
              widget.order['restaurantName'] ?? 'غير معروف',
              iconColor: const Color(0xFF5C73FF),
            ),
            const SizedBox(height: 10),
            _buildInfoRow(
              Icons.location_on_rounded,
              'المنطقة',
              widget.order['customerAddress'] ?? 'غير محدد',
              iconColor: const Color(0xFFEF4444),
            ),
          const SizedBox(height: 10),
          _buildInfoRow(
            Icons.payments_rounded,
            'سعر التوصيل',
            PriceFormatter.formatWithCurrency(widget.order['deliveryPrice']),
            iconColor: const Color(0xFF10B981),
          ),
          const SizedBox(height: 24),
          // Countdown Progress bar
          AnimatedBuilder(
            animation: _animation,
            builder: (context, child) {
              final color = _countdown > 10 ? const Color(0xFF5C73FF) : const Color(0xFFEF4444);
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
                  Text(
                    'متبقي $_countdown ثانية لاتخاذ القرار',
                    style: TextStyle(
                      color: color,
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              );
            },
          ),
          const SizedBox(height: 24),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  onPressed: widget.onAccept,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF10B981),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    elevation: 0,
                  ),
                  child: const Text(
                    'قبول الطلب',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton(
                  onPressed: widget.onReject,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: const Color(0xFFEF4444),
                    side: const BorderSide(color: Color(0xFFEF4444)),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: const Text(
                    'تخطي',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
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

  Widget _buildInfoRow(IconData icon, String label, String value, {required Color iconColor}) {
    return Row(
      children: [
        Container(
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: iconColor.withOpacity(0.08),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(icon, size: 18, color: iconColor),
        ),
        const SizedBox(width: 10),
        Text(
          '$label: ',
          style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 13, fontWeight: FontWeight.w600),
        ),
        Expanded(
          child: Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5, color: Color(0xFF1E293B)),
          ),
        ),
      ],
    );
  }
}
