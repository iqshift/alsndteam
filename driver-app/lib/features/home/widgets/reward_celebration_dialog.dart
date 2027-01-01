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
    int denom,
    int count,
    Color primaryColor,
    Color surface1,
    bool singleType,
  ) {
    final asset = 'assets/images/iqd/iqd_$denom.webp';
    final stackCount = count.clamp(1, 4);
    final cardWidth = singleType ? 232.0 : 136.0;
    final cardHeight = singleType ? 112.0 : 68.0;

    return Stack(
      clipBehavior: Clip.none,
      children: [
        Padding(
          padding: EdgeInsets.only(
            top: (stackCount - 1) * 4.0,
            right: (stackCount - 1) * 6.0,
          ),
          child: Stack(
            clipBehavior: Clip.none,
            children: List.generate(stackCount, (idx) {
              final isTop = idx == stackCount - 1;
              final img = SizedBox(
                width: cardWidth,
                height: cardHeight,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.asset(asset, fit: BoxFit.contain),
                ),
              );
              if (isTop) return img;
              return Positioned(
                top: -(stackCount - 1 - idx) * 4.0,
                right: -(stackCount - 1 - idx) * 6.0,
                child: img,
              );
            }),
          ),
        ),
        if (count > 1)
          Positioned(
            top: -8,
            left: -8,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(
                color: primaryColor,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: surface1, width: 2),
              ),
              child: Text(
                '×$count',
                textDirection: TextDirection.ltr,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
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
    final surface1 = isDark ? const Color(0xFF1E293B) : const Color(0xFFFFFFFF);
    final borderSubtle =
        isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);
    final ink1 = isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A);
    final ink2 = isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569);
    final banknotes = _decomposeBanknotes();

    return PopScope(
      canPop: false,
      child: Dialog(
        backgroundColor: surface1,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: borderSubtle, width: 1),
        ),
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // عنوان واضح بهرمية طباعية متزنة
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: primaryColor.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Icon(
                      Icons.card_giftcard_rounded,
                      color: primaryColor,
                      size: 20,
                    ),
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
                        fontWeight: FontWeight.w800,
                        fontSize: 18,
                        color: ink1,
                        height: 1.3,
                      ),
                    ),
                  ),
                ],
              ),

              const SizedBox(height: 24),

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
                            surface1,
                            banknotes.length == 1,
                          ))
                      .toList(),
                ),
                const SizedBox(height: 24),
              ],

              // شارة المبلغ المضاف بتصميم صلب نظيف ومنسّق بدون انقلاب RTL
              Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
                decoration: BoxDecoration(
                  color: const Color(0xFF10B981).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: const Color(0xFF10B981).withValues(alpha: 0.25),
                    width: 1,
                  ),
                ),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.baseline,
                    textBaseline: TextBaseline.alphabetic,
                    children: [
                      Directionality(
                        textDirection: TextDirection.ltr,
                        child: Text(
                          '+${PriceFormatter.format(amount)}',
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontWeight: FontWeight.w800,
                            fontSize: 22,
                            color: Color(0xFF059669),
                            height: 1.2,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Text(
                        'د.ع',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.w700,
                          fontSize: 14,
                          color: Color(0xFF059669),
                          height: 1.2,
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 16),

              // نص الرسالة
              Text(
                message,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13.5,
                  height: 1.6,
                  fontWeight: FontWeight.w500,
                  color: ink2,
                ),
              ),

              const SizedBox(height: 24),

              // زر التأكيد الموحّد (48px، زاوية 12px، صلب بدون ظل)
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: onConfirm,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: const Text(
                    'شكراً لك',
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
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
