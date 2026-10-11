import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/core/utils/price_formatter.dart';
import 'package:driver_app/features/wallet/bloc/wallet_bloc.dart';
import 'package:intl/intl.dart' as intl;
import 'package:permission_handler/permission_handler.dart';
import 'package:driver_app/features/wallet/screens/qr_scanner_screen.dart';

class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key});

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  final _codeController = TextEditingController();
  final Set<String> _expandedTxIds = {};

  Future<void> _startQRScan() async {
    final status = await Permission.camera.request();
    if (status.isGranted) {
      if (!mounted) return;
      final String? scannedCode = await Navigator.of(context).push<String>(
        MaterialPageRoute(
          builder: (context) => const QrScannerScreen(),
        ),
      );

      if (scannedCode != null && scannedCode.isNotEmpty) {
        setState(() {
          _codeController.text = scannedCode;
        });
      }
    } else {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('إذن الكاميرا مطلوب لمسح الـ QR code',
              style: TextStyle(fontFamily: 'Cairo')),
          backgroundColor: Color(0xFFEF4444),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      body: BlocConsumer<WalletBloc, WalletState>(
        listener: (context, state) {
          if (state is WalletRechargeSuccess) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: const Text('تم شحن الرصيد بنجاح',
                    style: TextStyle(fontFamily: 'Cairo')),
                backgroundColor: const Color(0xFF10B981),
                behavior: SnackBarBehavior.floating,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
            );
            _codeController.clear();
          } else if (state is WalletError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message,
                    style: const TextStyle(fontFamily: 'Cairo')),
                backgroundColor: const Color(0xFFEF4444),
                behavior: SnackBarBehavior.floating,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12)),
              ),
            );
          }
        },
        builder: (context, state) {
          if (state is WalletLoading) {
            return const Center(child: CircularProgressIndicator());
          }

          double? balance;
          List<dynamic> transactions = const [];

          if (state is WalletLoaded) {
            balance = state.balance;
            transactions = state.transactions;
          } else if (state is WalletError && state.balance != null) {
            balance = state.balance;
            transactions = state.transactions ?? const [];
          }

          if (balance != null) {
            return SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Premium Gradient Balance Card
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          Theme.of(context)
                              .primaryColor
                              .withValues(alpha: 0.85),
                          Theme.of(context).primaryColor,
                        ],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(24),
                      boxShadow: [
                        BoxShadow(
                          color: Theme.of(context)
                              .primaryColor
                              .withValues(alpha: 0.3),
                          blurRadius: 20,
                          offset: const Offset(0, 10),
                        )
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        const Text(
                          'الرصيد الحالي بالمحفظة',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: Colors.white70,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          PriceFormatter.formatWithCurrency(balance),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 34,
                            fontWeight: FontWeight.w900,
                            fontFamily: 'Plus Jakarta Sans',
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 28),

                  // Recharge Section
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Text(
                      'تعبئة رصيد',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w900,
                        color: Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _codeController,
                          decoration: InputDecoration(
                            hintText: 'أدخل كود الشحن',
                            suffixIcon: IconButton(
                              icon: Icon(
                                Icons.qr_code_scanner_rounded,
                                color: Theme.of(context).primaryColor,
                                size: 26,
                              ),
                              onPressed: _startQRScan,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      ElevatedButton(
                        onPressed: () {
                          if (_codeController.text.isNotEmpty) {
                            context.read<WalletBloc>().add(
                                  WalletRechargeRequested(
                                    code: _codeController.text,
                                  ),
                                );
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 24, vertical: 16),
                          backgroundColor: Theme.of(context).primaryColor,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: const Text('تعبئة'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 32),

                  // Transactions
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Text(
                      'سجل المعاملات الأخيرة',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w900,
                        color: Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (transactions.isEmpty)
                    Center(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 40),
                        child: Column(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(16),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .primaryColor
                                    .withValues(alpha: 0.06),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                Icons.receipt_long_rounded,
                                size: 48,
                                color: Theme.of(context).primaryColor,
                              ),
                            ),
                            const SizedBox(height: 16),
                            const Text(
                              'لا توجد معاملات بعد',
                              style: TextStyle(
                                  color: Color(0xFF94A3B8),
                                  fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                      ),
                    )
                  else
                    ListView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: transactions.length,
                      itemBuilder: (context, index) {
                        final tx = transactions[index];
                        return _buildTransactionTile(tx);
                      },
                    ),
                ],
              ),
            );
          }

          if (state is WalletError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEF4444).withValues(alpha: 0.1),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.error_outline_rounded,
                        color: Color(0xFFEF4444),
                        size: 48,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      state.message,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                        color: Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                    const SizedBox(height: 24),
                    ElevatedButton.icon(
                      onPressed: () {
                        context.read<WalletBloc>().add(WalletLoadBalance());
                      },
                      icon: const Icon(Icons.refresh_rounded),
                      label: const Text(
                        'إعادة المحاولة',
                        style: TextStyle(
                            fontFamily: 'Cairo', fontWeight: FontWeight.bold),
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Theme.of(context).primaryColor,
                        padding: const EdgeInsets.symmetric(
                            horizontal: 24, vertical: 12),
                        shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ],
                ),
              ),
            );
          }

          return const SizedBox.shrink();
        },
      ),
    );
  }

  Widget _buildTransactionTile(Map<String, dynamic> tx) {
    final isRecharge = tx['type'] == 'recharge';
    final color =
        isRecharge ? const Color(0xFF10B981) : const Color(0xFFEF4444);
    final icon = isRecharge
        ? Icons.add_circle_outline_rounded
        : Icons.remove_circle_outline_rounded;
    final label = isRecharge ? 'شحن رصيد' : 'خصم عمولة';
    final txId = tx['id']?.toString() ?? '';
    final isExpanded = _expandedTxIds.contains(txId);
    final order = tx['order'];

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: isRecharge
            ? null
            : () {
                setState(() {
                  if (isExpanded) {
                    _expandedTxIds.remove(txId);
                  } else {
                    _expandedTxIds.add(txId);
                  }
                });
              },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: 0.08),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(icon, color: color, size: 22),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          label,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                            color: Theme.of(context).colorScheme.onSurface,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _formatTransactionDate(tx['createdAt']),
                          style: const TextStyle(
                              fontSize: 11, color: Color(0xFF94A3B8)),
                        ),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        '${isRecharge ? "+" : "-"}${PriceFormatter.formatWithCurrency(tx['amount'])}',
                        style: TextStyle(
                          fontFamily: 'Plus Jakarta Sans',
                          fontWeight: FontWeight.bold,
                          fontSize: 14,
                          color: color,
                        ),
                      ),
                      if (tx['balanceAfter'] != null) ...[
                        const SizedBox(height: 2),
                        Text(
                          'الرصيد: ${PriceFormatter.formatWithCurrency(tx['balanceAfter'])}',
                          style: const TextStyle(
                              fontSize: 11, color: Color(0xFF64748B)),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
              if (isExpanded && order != null) ...[
                const Divider(
                    height: 20, thickness: 1, color: Color(0xFFE2E8F0)),
                Padding(
                  padding: const EdgeInsets.only(top: 4, bottom: 4),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _buildDetailRow(
                        context,
                        'رقم الطلب:',
                        '#${order['orderNumber'] ?? _shortOrderId(order['id'])}',
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'سعر الطلب:',
                        PriceFormatter.formatWithCurrency(order['orderValue']),
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'سعر التوصيل:',
                        PriceFormatter.formatWithCurrency(
                            order['deliveryPrice']),
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'عمولة التوصيل:',
                        PriceFormatter.formatWithCurrency(
                            order['driverDeduction']),
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'عمولة المتجر:',
                        PriceFormatter.formatWithCurrency(
                            order['restaurantCommission']),
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'اسم المتجر:',
                        '${order['restaurant']?['name'] ?? 'غير متوفر'}',
                      ),
                      const SizedBox(height: 6),
                      _buildDetailRow(
                        context,
                        'منطقة التوصيل:',
                        '${order['zone']?['name'] ?? 'غير متوفر'}',
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildDetailRow(BuildContext context, String label, String value) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: Color(0xFF64748B),
            fontFamily: 'Cairo',
          ),
        ),
        Text(
          value,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.bold,
            color: Theme.of(context).colorScheme.onSurface,
            fontFamily: 'Cairo',
          ),
        ),
      ],
    );
  }

  String _formatTransactionDate(dynamic value) {
    final parsed = DateTime.tryParse(value?.toString() ?? '');
    if (parsed == null) return 'غير متوفر';
    return intl.DateFormat('yyyy-MM-dd HH:mm').format(parsed);
  }

  String _shortOrderId(dynamic value) {
    final id = value?.toString() ?? '';
    if (id.isEmpty) return 'غير متوفر';
    return id.length > 8 ? id.substring(0, 8) : id;
  }
}
