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

  String? _resolveBanknoteAsset() {
    final parsedDenom = denomination;
    if (parsedDenom != null && _supportedDenominations.contains(parsedDenom)) {
      return 'assets/images/iqd/iqd_$parsedDenom.webp';
    }
    final numAmount = amount is num
        ? amount.toInt()
        : int.tryParse(amount?.toString().replaceAll(RegExp(r'[^0-9]'), '') ?? '');
    if (numAmount == null || numAmount <= 0) return null;
    if (_supportedDenominations.contains(numAmount)) {
      return 'assets/images/iqd/iqd_$numAmount.webp';
    }
    // اختيار أقرب فئة عملة عراقية مناسبة لقيمة المكافأة
    for (final d in _supportedDenominations) {
      if (numAmount >= d) {
        return 'assets/images/iqd/iqd_$d.webp';
      }
    }
    return 'assets/images/iqd/iqd_250.webp';
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final banknoteAsset = _resolveBanknoteAsset();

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

              // صورة فئة الدينار العراقي
              if (banknoteAsset != null) ...[
                Container(
                  padding: const EdgeInsets.all(10),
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
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.asset(
                      banknoteAsset,
                      height: 120,
                      fit: BoxFit.contain,
                    ),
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
                    const Text(
                      'المبلغ المضاف لمحفظتك:',
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.bold,
                        fontSize: 13,
                        color: Color(0xFF065F46),
                      ),
                    ),
                    Text(
                      '+${PriceFormatter.formatWithCurrency(amount)}',
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.w900,
                        fontSize: 18,
                        color: Color(0xFF047857),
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
