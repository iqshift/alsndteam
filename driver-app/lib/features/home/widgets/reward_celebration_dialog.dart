import 'package:flutter/material.dart';
import 'package:driver_app/core/utils/price_formatter.dart';

class RewardCelebrationDialog extends StatelessWidget {
  final dynamic amount;
  final String message;
  final int? denomination;
  final bool isRegistrationBonus;
  final VoidCallback onConfirm;

  const RewardCelebrationDialog({
    super.key,
    required this.amount,
    required this.message,
    this.denomination,
    this.isRegistrationBonus = false,
    required this.onConfirm,
  });

  static const List<int> _supportedDenominations = [
    50000,
    25000,
    10000,
    5000,
    1000,
    500,
    250,
  ];

  /// تفكيك قيمة المكافأة إلى الأوراق النقدية العراقية المكوّنة لها (مثلاً 3000 -> 3 × 1000)
  List<({int denom, int count})> _decomposeBanknotes() {
    final numAmount = amount is num
        ? amount.toInt()
        : int.tryParse(
            amount?.toString().replaceAll(RegExp(r'[^0-9]'), '') ?? '');
    if (numAmount != null && numAmount > 0) {
      var rem = numAmount;
      final parts = <({int denom, int count})>[];
      for (final d in _supportedDenominations) {
        if (rem >= d) {
          final c = rem ~/ d;
          parts.add((denom: d, count: c));
          rem -= c * d;
        }
      }
      if (parts.isNotEmpty) return parts;
    }

    final parsedDenom = denomination;
    if (parsedDenom != null && _supportedDenominations.contains(parsedDenom)) {
      return [(denom: parsedDenom, count: 1)];
    }
    return const [];
  }

  Widget _buildBanknoteStack(
      int denom, int count, Color primaryColor, bool singleType) {
    final asset = 'assets/images/iqd/iqd_$denom.webp';
    final stackCount = count.clamp(1, 4);
    final cardWidth = singleType ? 236.0 : 138.0;
    final cardHeight = singleType ? 114.0 : 68.0;

    return Stack(
      clipBehavior: Clip.none,
      children: [
        Padding(
          padding: EdgeInsets.only(
            top: (stackCount - 1) * 5.0,
            right: (stackCount - 1) * 6.0,
          ),
          child: Stack(
            clipBehavior: Clip.none,
            children: List.generate(stackCount, (idx) {
              final isTop = idx == stackCount - 1;
              final img = Container(
                width: cardWidth,
                height: cardHeight,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(10),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.16),
                      blurRadius: 14,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.asset(asset, fit: BoxFit.contain),
                ),
              );
              if (isTop) return img;
              return Positioned(
                top: -(stackCount - 1 - idx) * 5.0,
                right: -(stackCount - 1 - idx) * 6.0,
                child: img,
              );
            }),
          ),
        ),
        if (count > 1)
          Positioned(
            top: -6,
            left: -8,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
              decoration: BoxDecoration(
                color: primaryColor,
                borderRadius: BorderRadius.circular(999),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.2),
                    blurRadius: 6,
                  ),
                ],
              ),
              child: Text(
                '×$count',
                textDirection: TextDirection.ltr,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 12,
                  fontWeight: FontWeight.w900,
                  fontFamily: 'Cairo',
                ),
              ),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final banknotes = _decomposeBanknotes();

    return PopScope(
      canPop: false,
      child: Dialog(
        backgroundColor: isDark ? const Color(0xFF111827) : Colors.white,
        elevation: 18,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 26, 22, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // عنوان أنيق مع أيقونة الهدية
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.card_giftcard_rounded,
                    color: primaryColor,
                    size: 24,
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      isRegistrationBonus
                          ? 'مكافأة التسجيل الترحيبية!'
                          : 'مكافأة جديدة!',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.w900,
                        fontSize: 19,
                        color: Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 18),

              // صورة العملة مباشرة بدون أي خلفية أو إطار محيط
              if (banknotes.isNotEmpty) ...[
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 12,
                  runSpacing: 12,
                  children: banknotes
                      .map((b) => _buildBanknoteStack(
                            b.denom,
                            b.count,
                            primaryColor,
                            banknotes.length == 1,
                          ))
                      .toList(),
                ),
                const SizedBox(height: 18),
              ],

              // شارة المبلغ المضاف بتصميم كبسولي نظيف
              Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 8, horizontal: 20),
                decoration: BoxDecoration(
                  color: const Color(0xFF10B981).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    '+${PriceFormatter.formatWithCurrency(amount)}',
                    style: const TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.w900,
                      fontSize: 20,
                      color: Color(0xFF059669),
                    ),
                  ),
                ),
              ),

              const SizedBox(height: 12),

              // نص الرسالة
              Text(
                message,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 14,
                  height: 1.55,
                  fontWeight: FontWeight.w600,
                  color: isDark ? Colors.white70 : const Color(0xFF475569),
                ),
              ),

              const SizedBox(height: 22),

              // زر التأكيد
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: onConfirm,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  child: const Text(
                    'شكراً لك',
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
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
