import 'dart:async';
import 'package:flutter/material.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/core/services/new_order_sound_service.dart';

class PendingOrderCard extends StatefulWidget {
  final Map<String, dynamic> order;
  final bool enabled;
  final VoidCallback onAccept;
  final VoidCallback onReject;

  const PendingOrderCard({
    super.key,
    required this.order,
    this.enabled = true,
    required this.onAccept,
    required this.onReject,
  });

  @override
  State<PendingOrderCard> createState() => _PendingOrderCardState();
}

class _PendingOrderCardState extends State<PendingOrderCard>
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
    final broadcastAt =
        DateTime.tryParse(widget.order['broadcastAt']?.toString() ?? '');
    final remaining = broadcastAt == null
        ? durationSecs
        : broadcastAt
            .add(Duration(seconds: durationSecs))
            .difference(DateTime.now())
            .inSeconds;
    _countdown = remaining.clamp(0, durationSecs);
    _orderSoundKey =
        (widget.order['id'] ?? widget.order['orderId'] ?? hashCode).toString();
    if (_countdown > 0 && widget.enabled) {
      NewOrderSoundService.instance.startForOrder(_orderSoundKey);
    }

    _controller = AnimationController(
      duration: Duration(seconds: durationSecs),
      vsync: this,
    );
    _animation = Tween<double>(begin: 1, end: 0).animate(_controller);
    if (durationSecs > 0) {
      _controller.forward(from: 1 - _countdown / durationSecs);
    }

    if (_countdown <= 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && widget.enabled) _reject();
      });
    }

    if (_countdown > 0) {
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (!mounted) return;
        setState(() {
          _countdown = (_countdown - 1).clamp(0, durationSecs);
        });
        if (_countdown == 0) {
          timer.cancel();
          _reject();
        }
      });
    }
  }

  void _accept() {
    if (_resolved || !widget.enabled) return;
    _resolved = true;
    _timer?.cancel();
    NewOrderSoundService.instance.stopForOrder(_orderSoundKey);
    widget.onAccept();
  }

  void _reject() {
    if (_resolved || !widget.enabled) return;
    _resolved = true;
    _timer?.cancel();
    NewOrderSoundService.instance.stopForOrder(_orderSoundKey);
    widget.onReject();
  }

  @override
  void didUpdateWidget(covariant PendingOrderCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!oldWidget.enabled && widget.enabled && _resolved) {
      _resolved = false;
    }
    if (!oldWidget.enabled && widget.enabled && _countdown == 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _reject();
      });
    }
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

  Widget _buildRestaurantAvatar(String? imagePath, String name, String? type) {
    String? fullUrl;
    if (imagePath != null && imagePath.isNotEmpty) {
      if (imagePath.startsWith('http')) {
        fullUrl = imagePath;
      } else {
        fullUrl = '${AppConstants.socketUrl}$imagePath';
      }
    }

    return Container(
      width: 48,
      height: 48,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        border: Border.all(
            color: const Color(0xFF5C73FF).withValues(alpha: 0.2), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: ClipOval(
        child: fullUrl != null
            ? Image.network(
                fullUrl,
                width: 48,
                height: 48,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => _buildDefaultAvatar(type),
              )
            : _buildDefaultAvatar(type),
      ),
    );
  }

  Widget _buildDefaultAvatar(String? type) {
    return Container(
      width: 48,
      height: 48,
      color: const Color(0xFF5C73FF).withValues(alpha: 0.1),
      child: Icon(
        _getBusinessIcon(type),
        size: 24,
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
            widget.order['restaurant']?['restaurantZone']?['name'] ??
            widget.order['zone']?['name'] ??
            widget.order['restaurantAddress'] ??
            widget.order['restaurant']?['address'] ??
            '')
        .toString()
        .trim();
    final hasZone = zoneName.isNotEmpty && zoneName != 'لا يوجد';
    final rawNotes = (widget.order['nearestLandmark']?.toString().trim() ?? '')
        .replaceFirst(RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
        .trim();
    final hasNotes = rawNotes.isNotEmpty && rawNotes != 'لا يوجد';

    final isUrgent = _countdown <= 10;
    final primaryColor = Theme.of(context).primaryColor;
    final primaryAccent = isUrgent ? const Color(0xFFEF4444) : primaryColor;

    return Card(
      elevation: 0,
      margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(
          color: primaryAccent.withValues(alpha: isUrgent ? 0.35 : 0.18),
          width: 1.5,
        ),
      ),
      color: isUrgent
          ? Color.alphaBlend(
              Colors.red.withValues(alpha: 0.06), Theme.of(context).cardColor)
          : Theme.of(context).cardColor,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header Row: Restaurant Image + Name + Zone Badge + Countdown Pill
            Row(
              children: [
                _buildRestaurantAvatar(restaurantImage, restaurantName, type),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        restaurantName,
                        style: TextStyle(
                          fontSize: 15.5,
                          fontWeight: FontWeight.w900,
                          color: Theme.of(context).colorScheme.onSurface,
                          fontFamily: 'Cairo',
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 3),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(_getBusinessIcon(type),
                                  size: 13, color: const Color(0xFF64748B)),
                              const SizedBox(width: 4),
                              Text(
                                _getStoreLabel(type),
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: Color(0xFF64748B),
                                  fontWeight: FontWeight.w600,
                                  fontFamily: 'Cairo',
                                ),
                              ),
                            ],
                          ),
                          if (hasZone)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 2),
                              decoration: BoxDecoration(
                                color: primaryColor.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.location_on_rounded,
                                      size: 12, color: primaryColor),
                                  const SizedBox(width: 3),
                                  Text(
                                    zoneName,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: primaryColor,
                                      fontFamily: 'Cairo',
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                  decoration: BoxDecoration(
                    color: primaryAccent.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.timer_outlined,
                          size: 14, color: primaryAccent),
                      const SizedBox(width: 3),
                      Text(
                        '${_countdown}ث',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w900,
                          color: primaryAccent,
                          fontFamily: 'Cairo',
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),

            if (hasNotes) ...[
              const SizedBox(height: 10),
              _buildInfoRow(
                Icons.sticky_note_2_rounded,
                'ملاحظات',
                rawNotes,
                iconColor: const Color(0xFFF59E0B),
              ),
            ],

            const SizedBox(height: 10),

            // Progress Bar
            AnimatedBuilder(
              animation: _animation,
              builder: (context, child) {
                return ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: LinearProgressIndicator(
                    value: _animation.value,
                    minHeight: 5,
                    backgroundColor: const Color(0xFFE2E8F0),
                    valueColor: AlwaysStoppedAnimation<Color>(primaryAccent),
                  ),
                );
              },
            ),
            const SizedBox(height: 12),

            // Action Buttons (Accept / Skip)
            Row(
              children: [
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: widget.enabled ? _accept : null,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF10B981),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(13),
                      ),
                      elevation: 0,
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.check_circle_rounded, size: 19),
                        SizedBox(width: 6),
                        Text(
                          'قبول الطلب',
                          style: TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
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
                    onPressed: widget.enabled ? _reject : null,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFFEF4444),
                      side: const BorderSide(
                          color: Color(0xFFEF4444), width: 1.4),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(13),
                      ),
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.close_rounded, size: 17),
                        SizedBox(width: 4),
                        Text(
                          'تخطي',
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.bold,
                            fontFamily: 'Cairo',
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
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 13.5,
              color: Theme.of(context).colorScheme.onSurface,
            ),
          ),
        ),
      ],
    );
  }
}
