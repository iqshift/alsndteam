import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:restaurant_app/core/config/constants.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
import 'package:restaurant_app/core/widgets/whatsapp_icon.dart';

// ── ألوان ثابتة ──────────────────────────────────
const _success = AppColors.success;
const _warning = AppColors.warning;
const _danger = AppColors.danger;
const _dark = AppColors.ink1;
const _muted = AppColors.ink3;

// ─────────────────────────────────────────────────
class OrderTrackingScreen extends StatelessWidget {
  final Map<String, dynamic> order;
  const OrderTrackingScreen({super.key, required this.order});

  @override
  Widget build(BuildContext context) {
    return _OrderCard(order: order, isFullScreen: true);
  }
}

// ─────────────────────────────────────────────────
/// بطاقة الطلب الكاملة
class _OrderCard extends StatefulWidget {
  final Map<String, dynamic> order;
  final bool isFullScreen;

  const _OrderCard({required this.order, this.isFullScreen = false});

  @override
  State<_OrderCard> createState() => _OrderCardState();
}

class _OrderCardState extends State<_OrderCard> {
  @override
  Widget build(BuildContext context) {
    final order = widget.order;
    final status = order['status'] as String? ?? '';
    final isCancelled = status == 'cancelled';
    final isNoDrivers = status == 'no_drivers_available';
    final isSpecialStatus = isCancelled || isNoDrivers;

    final primaryColor = Theme.of(context).primaryColor;
    Color statusColor = primaryColor;
    String statusLabel = _statusLabel(status);
    IconData statusIcon = _statusIcon(status);
    if (isCancelled) {
      statusColor = _danger;
    }
    if (isNoDrivers) {
      statusColor = _warning;
    }
    if (status == 'delivered') {
      statusColor = _success;
    }

    return Container(
      margin: widget.isFullScreen
          ? const EdgeInsets.fromLTRB(
              AppSpacing.md, AppSpacing.xs, AppSpacing.md, AppSpacing.xs)
          : EdgeInsets.zero,
      decoration: BoxDecoration(
        color: AppColors.surface1,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.borderSubtle, width: 1),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // ── رأس البطاقة ─────────────────────────
          _CardHeader(
            orderId: order['id']?.toString() ?? '',
            orderNumber: order['orderNumber']?.toString(),
            status: status,
            statusColor: statusColor,
            statusLabel: statusLabel,
            statusIcon: statusIcon,
            orderValue: order['orderValue'],
            deliveryPrice: order['deliveryPrice'],
          ),
          const Divider(height: 1, thickness: 1, color: AppColors.borderSubtle),

          // ── شريط التقدم ──────────────────────────
          if (!isSpecialStatus) ...[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: _HorizontalStepper(currentStatus: status),
            ),
          ] else ...[
            _StatusBanner(
              color: statusColor,
              icon: statusIcon,
              label: statusLabel,
              subtitle: isCancelled
                  ? 'تم إلغاء هذا الطلب.'
                  : 'لا يوجد سائق متاح حالياً في المنطقة.',
            ),
          ],

          // ── الملاحظات (تظهر فقط إن وُجدت) ────────
          if ((order['nearestLandmark'] ?? '').toString().trim().isNotEmpty &&
              order['nearestLandmark'].toString().trim() != 'لا يوجد') ...[
            const SizedBox(height: AppSpacing.xs),
            Container(
              margin: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.sm,
                vertical: AppSpacing.xs,
              ),
              decoration: BoxDecoration(
                color: AppColors.warningSoft,
                borderRadius: BorderRadius.circular(AppRadius.md),
                border: Border.all(color: const Color(0xFFFDE68A), width: 1),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icon(
                      Icons.sticky_note_2_rounded,
                      size: 18,
                      color: Color(0xFFD97706),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'ملاحظات للسائق',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFB45309),
                            fontFamily: AppTypography.fontFamily,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          order['nearestLandmark'].toString().trim(),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: _dark,
                            fontFamily: AppTypography.fontFamily,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
          ],

          // ── معلومات السائق ───────────────────────
          if (order['driver'] != null && order['driver']['name'] != null) ...[
            const SizedBox(height: AppSpacing.xs),
            _DriverRow(order: order),
          ],

          // ── زر الإلغاء ───────────────────────────
          if (['searching_driver', 'no_drivers_available']
              .contains(status)) ...[
            const SizedBox(height: AppSpacing.xs),
            _CancelButton(orderId: order['id']),
          ],

          const SizedBox(height: AppSpacing.md),
        ],
      ),
    );
  }

  static String _statusLabel(String s) =>
      {
        'searching_driver': 'جاري البحث عن سائق...',
        'assigned': 'السائق في الطريق للمطعم',
        'arrived_at_restaurant': 'السائق وصل للمطعم',
        'heading_to_customer': 'جاري التوصيل للعميل',
        'delivered': 'تم التوصيل بنجاح ✓',
        'cancelled': 'تم إلغاء الطلب',
        'no_drivers_available': 'لا يوجد سائق متاح',
      }[s] ??
      s;

  static IconData _statusIcon(String s) =>
      {
        'searching_driver': Icons.search_rounded,
        'assigned': Icons.two_wheeler_rounded,
        'arrived_at_restaurant': Icons.store_rounded,
        'heading_to_customer': Icons.route_rounded,
        'delivered': Icons.check_circle_rounded,
        'cancelled': Icons.cancel_rounded,
        'no_drivers_available': Icons.warning_amber_rounded,
      }[s] ??
      Icons.info_rounded;
}

// ─────────────────────────────────────────────────
/// رأس البطاقة - الحالة + المبالغ
class _CardHeader extends StatelessWidget {
  final String orderId;
  final String? orderNumber;
  final String status;
  final Color statusColor;
  final String statusLabel;
  final IconData statusIcon;
  final dynamic orderValue;
  final dynamic deliveryPrice;

  const _CardHeader({
    required this.orderId,
    this.orderNumber,
    required this.status,
    required this.statusColor,
    required this.statusLabel,
    required this.statusIcon,
    required this.orderValue,
    required this.deliveryPrice,
  });

  @override
  Widget build(BuildContext context) {
    String orderNum = orderNumber ?? '';
    if (orderNum.isEmpty) {
      final hexSnippet = orderId.replaceAll('-', '');
      if (hexSnippet.length >= 8) {
        final parsed = int.tryParse(hexSnippet.substring(0, 8), radix: 16);
        if (parsed != null) {
          orderNum = parsed.toString();
        }
      }
    }
    if (orderNum.isEmpty) orderNum = orderId;
    if (orderNum.length > 6) {
      orderNum = orderNum.substring(0, 6);
    }
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: const BoxDecoration(
        color: AppColors.surface1,
        borderRadius:
            BorderRadius.vertical(top: Radius.circular(AppRadius.lg - 1)),
      ),
      child: Row(
        children: [
          // أيقونة الحالة (سطح صلب نظيف بدون تدرج)
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: statusColor.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: Icon(statusIcon, color: statusColor, size: 22),
          ),
          const SizedBox(width: AppSpacing.sm),
          // نص الحالة
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'طلب #$orderNum',
                  style: AppTypography.caption.copyWith(
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink2,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  statusLabel,
                  style: AppTypography.cardTitle.copyWith(
                    color: statusColor,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────
/// شريط التقدم الأفقي
class _HorizontalStepper extends StatelessWidget {
  final String currentStatus;
  const _HorizontalStepper({required this.currentStatus});

  static const _steps = [
    {'s': 'searching_driver', 'label': 'بحث', 'icon': Icons.search_rounded},
    {'s': 'assigned', 'label': 'قُبل', 'icon': Icons.two_wheeler_rounded},
    {
      's': 'arrived_at_restaurant',
      'label': 'استلام',
      'icon': Icons.store_rounded
    },
    {'s': 'heading_to_customer', 'label': 'توصيل', 'icon': Icons.route_rounded},
    {'s': 'delivered', 'label': 'تم ✓', 'icon': Icons.check_circle_rounded},
  ];

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    int active = _steps.indexWhere((s) => s['s'] == currentStatus);
    if (active == -1) active = currentStatus == 'delivered' ? 4 : 0;

    return Column(
      children: [
        const SizedBox(height: AppSpacing.md),
        // البطاقات (Solid Surface + 8pt Grid بدون ظلال متوهجة)
        SizedBox(
          height: 76 +
              36 *
                  (MediaQuery.textScalerOf(context).scale(1) - 1)
                      .clamp(0.0, 2.0),
          child: Row(
            children: List.generate(_steps.length, (i) {
              final isCompleted = i < active;
              final isActive = i == active;
              final isPending = i > active;

              final Color fg = isCompleted
                  ? _success
                  : isActive
                      ? primaryColor
                      : AppColors.inkMuted;
              final Color bg = isCompleted
                  ? AppColors.successSoft
                  : isActive
                      ? primaryColor.withValues(alpha: 0.08)
                      : AppColors.surface2;
              final Color border = isCompleted
                  ? _success.withValues(alpha: 0.35)
                  : isActive
                      ? primaryColor
                      : AppColors.borderSubtle;

              return Expanded(
                child: Row(
                  children: [
                    Expanded(
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        curve: Curves.easeOutCubic,
                        padding: const EdgeInsets.symmetric(
                          vertical: AppSpacing.xs,
                          horizontal: 2,
                        ),
                        decoration: BoxDecoration(
                          color: bg,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          border: Border.all(
                            color: border,
                            width: isActive ? 1.5 : 1,
                          ),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Container(
                              width: 30,
                              height: 30,
                              decoration: BoxDecoration(
                                color: isPending
                                    ? AppColors.surface1
                                    : fg.withValues(alpha: 0.14),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                isCompleted
                                    ? Icons.check_rounded
                                    : _steps[i]['icon'] as IconData,
                                color: fg,
                                size: 16,
                              ),
                            ),
                            const SizedBox(height: AppSpacing.xxs),
                            Text(
                              _steps[i]['label'] as String,
                              textAlign: TextAlign.center,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: isActive
                                    ? FontWeight.w800
                                    : FontWeight.w600,
                                color: fg,
                                fontFamily: AppTypography.fontFamily,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (i < _steps.length - 1)
                      Container(
                        width: 4,
                        height: 2,
                        color: i < active
                            ? _success.withValues(alpha: 0.5)
                            : AppColors.borderSubtle,
                      ),
                  ],
                ),
              );
            }),
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
      ],
    );
  }
}

// ─────────────────────────────────────────────────
class _StatusBanner extends StatelessWidget {
  final Color color;
  final IconData icon;
  final String label;
  final String subtitle;
  const _StatusBanner(
      {required this.color,
      required this.icon,
      required this.label,
      required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withValues(alpha: 0.2)),
      ),
      child: Row(children: [
        Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
              color: color.withValues(alpha: 0.15), shape: BoxShape.circle),
          child: Icon(icon, color: color, size: 18),
        ),
        const SizedBox(width: 12),
        Expanded(
            child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label,
                style: TextStyle(
                    fontWeight: FontWeight.w800,
                    color: color,
                    fontSize: 13,
                    fontFamily: 'Cairo')),
            Text(subtitle,
                style: TextStyle(
                    color: color.withValues(alpha: 0.75),
                    fontSize: 11,
                    fontFamily: 'Cairo')),
          ],
        )),
      ]),
    );
  }
}

// ─────────────────────────────────────────────────
class _DriverRow extends StatelessWidget {
  final Map<String, dynamic> order;
  const _DriverRow({required this.order});

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final driver = order['driver'] as Map<String, dynamic>;
    final photoPath = driver['photo'] as String?;
    final String? photoUrl = (photoPath != null && photoPath.isNotEmpty)
        ? '${AppConstants.socketUrl}$photoPath'
        : null;
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: AppColors.surface2,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: AppColors.borderSubtle),
      ),
      child: Row(children: [
        Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
            color: photoUrl != null ? AppColors.surface1 : primaryColor,
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.borderSubtle),
            image: photoUrl != null
                ? DecorationImage(
                    image: NetworkImage(photoUrl),
                    fit: BoxFit.cover,
                  )
                : null,
          ),
          child: photoUrl == null
              ? const Icon(Icons.two_wheeler_rounded,
                  color: Colors.white, size: 22)
              : null,
        ),
        const SizedBox(width: 12),
        Expanded(
            child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(driver['name'] ?? '',
                style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                    color: _dark,
                    fontFamily: 'Cairo')),
            const SizedBox(height: 2),
            Row(children: [
              const Icon(Icons.phone_rounded, size: 11, color: _muted),
              const SizedBox(width: 4),
              Text(driver['phone'] ?? '',
                  style: const TextStyle(
                      fontSize: 11, color: _muted, fontFamily: 'Cairo')),
            ]),
          ],
        )),
        // أزرار التواصل بالسائق (أيقونة الاتصال الدائرية + أيقونة الواتساب بدون إطار)
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            // زر أيقونة الاتصال المباشر (بدون كلمة اتصال)
            InkWell(
              onTap: () => launchUrl(Uri.parse('tel:${driver['phone']}')),
              borderRadius: BorderRadius.circular(20),
              child: Container(
                width: 36,
                height: 36,
                decoration: const BoxDecoration(
                  color: _success,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.phone_rounded,
                    color: Colors.white, size: 18),
              ),
            ),
            const SizedBox(width: 8),

            // زر أيقونة الواتساب الرسمية (بدون أي إطار)
            InkWell(
              onTap: () {
                final rawPhone = driver['phone'] ?? '';
                String clean = rawPhone.replaceAll(RegExp(r'\D'), '');
                if (clean.startsWith('0')) clean = clean.substring(1);
                if (!clean.startsWith('964')) clean = '964$clean';
                launchUrl(
                  Uri.parse('https://wa.me/$clean'),
                  mode: LaunchMode.externalApplication,
                );
              },
              borderRadius: BorderRadius.circular(20),
              child: const WhatsAppIcon(size: 34),
            ),
          ],
        ),
      ]),
    );
  }
}

// ─────────────────────────────────────────────────

// ─────────────────────────────────────────────────
class _CancelButton extends StatelessWidget {
  final String orderId;
  const _CancelButton({required this.orderId});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      child: GestureDetector(
        onTap: () => _showDialog(context),
        child: Container(
          height: 44,
          decoration: BoxDecoration(
            color: AppColors.dangerSoft,
            borderRadius: BorderRadius.circular(AppRadius.md),
            border: Border.all(color: const Color(0xFFFECACA)),
          ),
          child: const Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.cancel_rounded, color: _danger, size: 18),
              SizedBox(width: AppSpacing.xs),
              Text(
                'إلغاء الطلب',
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                  color: _danger,
                  fontFamily: AppTypography.fontFamily,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('تأكيد الإلغاء',
            style: TextStyle(fontWeight: FontWeight.bold, fontFamily: 'Cairo')),
        content: const Text('هل تريد إلغاء طلب السائق؟',
            style: TextStyle(fontFamily: 'Cairo')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('تراجع', style: TextStyle(fontFamily: 'Cairo')),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              context
                  .read<OrderBloc>()
                  .add(OrderCancelRequested(orderId: orderId));
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: _danger,
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
            ),
            child:
                const Text('نعم، إلغاء', style: TextStyle(fontFamily: 'Cairo')),
          ),
        ],
      ),
    );
  }
}

