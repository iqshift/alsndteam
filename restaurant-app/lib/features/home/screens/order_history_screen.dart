import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';
import 'package:intl/intl.dart';

class OrderHistoryScreen extends StatelessWidget {
  const OrderHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<OrderBloc, OrderState>(
      builder: (context, state) {
        if (state is! OrderReady) {
          return Center(
            child: CircularProgressIndicator(
              valueColor:
                  AlwaysStoppedAnimation<Color>(Theme.of(context).primaryColor),
            ),
          );
        }

        final activeOrders = state.activeOrders;
        final completedOrders = state.orderHistory
            .where((o) => o['status'] == 'delivered')
            .toList();
        final cancelledOrders = state.orderHistory
            .where((o) => o['status'] != 'delivered')
            .toList();

        return DefaultTabController(
          length: 3,
          child: Column(
            children: [
              Container(
                margin: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  AppSpacing.md,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                padding: const EdgeInsets.all(AppSpacing.xxs),
                decoration: BoxDecoration(
                  color: AppColors.surface2,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  border: Border.all(color: AppColors.borderSubtle),
                ),
                child: TabBar(
                  labelColor: Colors.white,
                  unselectedLabelColor: AppColors.ink3,
                  indicatorSize: TabBarIndicatorSize.tab,
                  indicator: BoxDecoration(
                    color: Theme.of(context).primaryColor,
                    borderRadius: BorderRadius.circular(AppRadius.sm),
                  ),
                  dividerColor: Colors.transparent,
                  labelStyle: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                    fontFamily: AppTypography.fontFamily,
                  ),
                  unselectedLabelStyle: const TextStyle(
                    fontWeight: FontWeight.w600,
                    fontSize: 13,
                    fontFamily: AppTypography.fontFamily,
                  ),
                  tabs: const [
                    Tab(text: 'الحالية'),
                    Tab(text: 'مكتمل'),
                    Tab(text: 'ملغي'),
                  ],
                ),
              ),
              Expanded(
                child: TabBarView(
                  children: [
                    _buildOrderList(
                        context, activeOrders, 'لا توجد طلبات نشطة حالياً'),
                    _buildOrderList(context, completedOrders,
                        'لا توجد طلبات مكتملة حالياً'),
                    _buildOrderList(
                        context, cancelledOrders, 'لا توجد طلبات ملغية حالياً'),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildEmptyState(String title, String subtitle) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              height: 100,
              width: 100,
              decoration: BoxDecoration(
                color: Colors.grey.shade100,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.history_toggle_off_rounded,
                size: 50,
                color: Colors.grey.shade400,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              title,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: Color(0xFF64748B),
                fontFamily: 'Cairo',
              ),
            ),
            const SizedBox(height: 6),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: const TextStyle(
                  fontSize: 12, color: Colors.grey, fontFamily: 'Cairo'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildOrderList(
      BuildContext context, List<dynamic> orders, String emptyMessage) {
    if (orders.isEmpty) {
      return _buildEmptyState('لا توجد طلبات', emptyMessage);
    }
    return RefreshIndicator(
      onRefresh: () async {
        context.read<OrderBloc>().add(OrderLoadHistory());
      },
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
        itemCount: orders.length,
        itemBuilder: (context, index) {
          final Map<String, dynamic> order =
              orders[index] as Map<String, dynamic>;
          return _buildOrderTile(order);
        },
      ),
    );
  }

  Widget _buildOrderTile(Map<String, dynamic> order) {
    final status = order['status'] ?? '';
    final id = order['id']?.toString() ?? '';
    final rawNum = order['orderNumber']?.toString() ??
        (int.tryParse(id.replaceAll('-', '').substring(0, 8), radix: 16)
                ?.toString() ??
            id);
    final orderNum = rawNum.length > 6 ? rawNum.substring(0, 6) : rawNum;

    // تنسيق التاريخ والوقت
    final createdAtStr = order['createdAt'];
    String formattedDate = '';
    if (createdAtStr != null) {
      try {
        final parsedDate = DateTime.parse(createdAtStr.toString()).toLocal();
        formattedDate = DateFormat('yyyy-MM-dd | hh:mm a').format(parsedDate);
      } catch (_) {}
    }

    Color statusColor;
    IconData statusIcon;
    String statusText;

    if (status == 'delivered') {
      statusColor = const Color(0xFF10B981);
      statusIcon = Icons.check_circle_rounded;
      statusText = 'تم التوصيل';
    } else if (status == 'cancelled') {
      statusColor = const Color(0xFFEF4444);
      statusIcon = Icons.cancel_rounded;
      statusText = 'ملغي';
    } else if (status == 'searching_driver') {
      statusColor = const Color(0xFF3B82F6);
      statusIcon = Icons.search_rounded;
      statusText = 'بحث عن سائق';
    } else if (status == 'accepted') {
      statusColor = const Color(0xFF8B5CF6);
      statusIcon = Icons.directions_bike_rounded;
      statusText = 'مقبول';
    } else if (status == 'arrived_restaurant') {
      statusColor = const Color(0xFFEC4899);
      statusIcon = Icons.store_rounded;
      statusText = 'وصل المطعم';
    } else if (status == 'picked_up') {
      statusColor = const Color(0xFFF59E0B);
      statusIcon = Icons.local_shipping_rounded;
      statusText = 'جاري التوصيل';
    } else {
      statusColor = const Color(0xFFF59E0B);
      statusIcon = Icons.warning_amber_rounded;
      statusText = 'لا يوجد سائقون';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: AppSpacing.xs),
      decoration: BoxDecoration(
        color: AppColors.surface1,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.borderSubtle),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          children: [
            // أيقونة الحالة
            Container(
              height: 48,
              width: 48,
              decoration: BoxDecoration(
                color: statusColor.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Icon(statusIcon, color: statusColor, size: 24),
            ),
            const SizedBox(width: AppSpacing.md),
            // تفاصيل الطلب
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'طلب #$orderNum',
                          style: AppTypography.cardTitle,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.xs,
                          vertical: AppSpacing.xxs,
                        ),
                        decoration: BoxDecoration(
                          color: statusColor.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                        ),
                        child: Text(
                          statusText,
                          style: AppTypography.caption.copyWith(
                            color: statusColor,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if ((order['nearestLandmark'] ?? '')
                          .toString()
                          .trim()
                          .isNotEmpty &&
                      order['nearestLandmark'].toString().trim() !=
                          'لا يوجد') ...[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      order['nearestLandmark'].toString().trim(),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.body,
                    ),
                  ],
                  if (formattedDate.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      formattedDate,
                      style: AppTypography.caption,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
