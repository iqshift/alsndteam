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

  Widget _buildBanknoteStack(int denom, int count, Color primaryColor, bool singleType) {
    final asset = 'assets/images/iqd/iqd_$denom.webp';
    final stackCount = count.clamp(1, 4);
    final cardWidth = singleType ? 185.0 : 128.0;
    final cardHeight = singleType ? 92.0 : 64.0;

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
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(10),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.14),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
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
            top: -4,
            left: -8,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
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
    final banknotes = _decomposeBanknotes();

    return PopScope(
      canPop: false,
      child: Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        insetPadding: const EdgeInsets.symmetric(horizontal: 22, vertical: 24),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF10B981).withValues(alpha: 0.12),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.card_giftcard_rounded,
                      color: Color(0xFF10B981),
                      size: 24,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Flexible(
                    child: Text(
                      isRegistrationBonus
                          ? 'مكافأة التسجيل الترحيبية!'
                          : 'مكافأة جديدة!',
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.w900,
                        fontSize: 18,
                        color: Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              // عرض الأوراق النقدية العراقية المكوّنة للمبلغ (مع التكديس والعداد ×N)
              if (banknotes.isNotEmpty) ...[
                Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 12, vertical: 14),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        primaryColor.withValues(alpha: 0.08),
                        const Color(0xFF10B981).withValues(alpha: 0.08),
                      ],
                    ),
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: const Color(0xFF10B981).withValues(alpha: 0.25),
                    ),
                  ),
                  child: Wrap(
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
                ),
                const SizedBox(height: 14),
              ],

              Text(
                message,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 14.5,
                  height: 1.5,
                  fontWeight: FontWeight.w600,
                  color: Theme.of(context).colorScheme.onSurface,
                ),
              ),
              const SizedBox(height: 14),

              Container(
                padding:
                    const EdgeInsets.symmetric(vertical: 11, horizontal: 16),
                decoration: BoxDecoration(
                  color: const Color(0xFF10B981).withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: const Color(0xFF10B981).withValues(alpha: 0.3),
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Flexible(
                      child: Text(
                        'المبلغ المضاف:',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.bold,
                          fontSize: 13.5,
                          color: Color(0xFF065F46),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          '+${PriceFormatter.formatWithCurrency(amount)}',
                          style: const TextStyle(
                            fontFamily: 'Cairo',
                            fontWeight: FontWeight.w900,
                            fontSize: 18,
                            color: Color(0xFF047857),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),

              ElevatedButton(
                onPressed: onConfirm,
                style: ElevatedButton.styleFrom(
                  backgroundColor: primaryColor,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: const Text(
                  'شكراً لك',
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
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
