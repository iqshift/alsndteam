import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/core/utils/price_formatter.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:driver_app/core/widgets/whatsapp_icon.dart';

class OrderCard extends StatelessWidget {
  final Map<String, dynamic> order;
  final bool canUpdate;

  const OrderCard({super.key, required this.order, this.canUpdate = true});

  String _getBusinessLabel(String? type) {
    if (type == null || type.isEmpty) return 'للمطعم';
    if (type.contains('مطعم')) return 'للمطعم';
    if (type.contains('بقالة')) return 'للبقالة';
    if (type.contains('مكتبة')) return 'للمكتبة';
    if (type.contains('ماركت')) return 'للماركت';
    if (type.contains('كوزمتك')) return 'للكوزمتك';
    if (type.contains('محل')) return 'للمحل';
    return 'لـ $type';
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

  Color get _statusColor {
    switch (order['status']) {
      case 'assigned':
        return const Color(0xFF5C73FF);
      case 'arrived_at_restaurant':
      case 'arrived_restaurant':
        return const Color(0xFF7C3AED);
      case 'heading_to_customer':
      case 'picked_up':
        return const Color(0xFF10B981);
      default:
        return const Color(0xFF5C73FF);
    }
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
      width: 52,
      height: 52,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white,
        border: Border.all(
            color: const Color(0xFF5C73FF).withValues(alpha: 0.25), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: ClipOval(
        child: fullUrl != null
            ? Image.network(
                fullUrl,
                width: 52,
                height: 52,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => _buildDefaultAvatar(type),
              )
            : _buildDefaultAvatar(type),
      ),
    );
  }

  Widget _buildDefaultAvatar(String? type) {
    return Container(
      width: 52,
      height: 52,
      color: const Color(0xFF5C73FF).withValues(alpha: 0.1),
      child: Icon(
        _getBusinessIcon(type),
        size: 26,
        color: const Color(0xFF5C73FF),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final restaurant = order['restaurant'] as Map<String, dynamic>?;
    final type = restaurant?['businessType']?.toString();
    final restaurantName =
        (restaurant?['name'] ?? order['restaurantName'] ?? 'غير معروف')
            .toString();
    final restaurantImage = restaurant?['imageUrl']?.toString() ??
        order['restaurantImage']?.toString();

    final orderValue =
        double.tryParse(order['orderValue']?.toString() ?? '0') ?? 0.0;
    final deliveryPrice =
        double.tryParse(order['deliveryPrice']?.toString() ?? '0') ?? 0.0;
    final restaurantCommission =
        double.tryParse(order['restaurantCommission']?.toString() ?? '0') ??
            0.0;

    final isFreeDelivery = order['isFreeDelivery'] == true;
    final dueToRestaurant = isFreeDelivery
        ? (orderValue - restaurantCommission - deliveryPrice)
        : (orderValue - restaurantCommission);
    final collectFromCustomer =
        isFreeDelivery ? orderValue : (orderValue + deliveryPrice);

    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 16),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(
          color: _statusColor.withValues(alpha: 0.18),
          width: 1.5,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Restaurant Info Header with Photo
            Row(
              children: [
                _buildRestaurantAvatar(restaurantImage, restaurantName, type),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        restaurantName,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w900,
                          color: Theme.of(context).colorScheme.onSurface,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          Icon(_getBusinessIcon(type),
                              size: 13, color: const Color(0xFF64748B)),
                          const SizedBox(width: 4),
                          Text(
                            _getStoreLabel(type),
                            style: const TextStyle(
                              fontSize: 12,
                              color: Color(0xFF64748B),
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                // Contact Buttons for Restaurant
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: _statusColor.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '#${order['orderNumber'] ?? '—'}',
                        textDirection: TextDirection.ltr,
                        semanticsLabel:
                            'رقم الطلب ${order['orderNumber'] ?? 'غير متوفر'}',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: Theme.of(context).brightness == Brightness.dark
                              ? Colors.white
                              : Colors.black,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        InkWell(
                          onTap: _callRestaurant,
                          borderRadius: BorderRadius.circular(10),
                          child: Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFF10B981)
                                  .withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Icon(Icons.call_rounded,
                                color: Color(0xFF10B981), size: 18),
                          ),
                        ),
                        const SizedBox(width: 8),
                        InkWell(
                          onTap: _whatsappRestaurant,
                          borderRadius: BorderRadius.circular(10),
                          child: const WhatsAppIcon(size: 34),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),

            const Padding(
              padding: EdgeInsets.symmetric(vertical: 14),
              child: Divider(color: Color(0xFFF1F5F9), height: 1),
            ),

            // Customer Address
            _buildInfoTile(
              context,
              Icons.location_on_rounded,
              'عنوان العميل',
              (order['customerAddress'] ?? 'غير محدد').toString(),
              iconColor: const Color(0xFFEF4444),
            ),

            // Landmark
            if (order['nearestLandmark'] != null &&
                order['nearestLandmark'].toString().isNotEmpty) ...[
              const SizedBox(height: 8),
              _buildInfoTile(
                context,
                Icons.place_rounded,
                'نقطة دالة',
                order['nearestLandmark'].toString(),
                iconColor: const Color(0xFFF59E0B),
              ),
            ],
            const SizedBox(height: 8),

            // Delivery Price
            _buildInfoTile(
              context,
              Icons.directions_bike_rounded,
              'أجور التوصيل',
              PriceFormatter.formatWithCurrency(deliveryPrice),
              iconColor: const Color(0xFF10B981),
            ),
            const SizedBox(height: 8),

            // Due to Restaurant
            _buildInfoTile(
              context,
              Icons.store_mall_directory_rounded,
              'قيمة ما تدفعه ${_getBusinessLabel(type)}',
              PriceFormatter.formatWithCurrency(dueToRestaurant),
              iconColor: const Color(0xFFE11D48),
            ),
            const SizedBox(height: 8),

            // Collect From Customer
            _buildInfoTile(
              context,
              Icons.assignment_turned_in_rounded,
              'قيمة ما تستلمه من الزبون',
              PriceFormatter.formatWithCurrency(collectFromCustomer),
              iconColor: const Color(0xFF059669),
            ),

            const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Divider(color: Color(0xFFF1F5F9), height: 1),
            ),

            // Action Buttons based on status
            _buildActionButtons(context),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoTile(
      BuildContext context, IconData icon, String label, String value,
      {required Color iconColor, Widget? trailing}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: iconColor.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: iconColor),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                      color: Color(0xFF94A3B8),
                      fontSize: 11,
                      fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  style: TextStyle(
                      fontSize: 13.5,
                      color: Theme.of(context).colorScheme.onSurface,
                      fontWeight: FontWeight.bold),
                ),
              ],
            ),
          ),
          if (trailing != null) trailing,
        ],
      ),
    );
  }

  String _getDestinationLabel(Map<String, dynamic>? restaurant) {
    final name = restaurant?['name']?.toString().trim();
    if (name != null && name.isNotEmpty) {
      return 'التوجه إلى $name';
    }
    final type = restaurant?['businessType']?.toString();
    return 'التوجه إلى ${_getStoreLabel(type)}';
  }

  Widget _buildActionButtons(BuildContext context) {
    final restaurant = order['restaurant'] as Map<String, dynamic>?;
    final status = order['status']?.toString();

    switch (status) {
      case 'assigned':
        return Column(
          children: [
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () => _openMapChooser(context),
                icon: const Icon(Icons.navigation_rounded, size: 18),
                label: Text(_getDestinationLabel(restaurant)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF5C73FF),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14)),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  elevation: 0,
                ),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: !canUpdate
                    ? null
                    : () => context.read<OrderBloc>().add(
                          OrderUpdateStatus(
                            orderId: order['id'],
                            status: 'arrived_at_restaurant',
                          ),
                        ),
                icon: const Icon(Icons.pin_drop_rounded, size: 20),
                label: const Text('لقد وصلت'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF7C3AED),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14)),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  elevation: 0,
                ),
              ),
            ),
          ],
        );

      case 'arrived_at_restaurant':
      case 'arrived_restaurant':
        return SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: !canUpdate
                ? null
                : () => context.read<OrderBloc>().add(
                      OrderUpdateStatus(
                        orderId: order['id'],
                        status: 'heading_to_customer',
                      ),
                    ),
            icon: const Icon(Icons.local_mall_rounded, size: 20),
            label: const Text('تم الاستلام - في الطريق للعميل'),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF7C3AED),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14)),
              padding: const EdgeInsets.symmetric(vertical: 16),
              elevation: 0,
            ),
          ),
        );

      case 'heading_to_customer':
      case 'picked_up':
        return Column(
          children: [
            // Customer Contact
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _callCustomer(),
                    icon: const Icon(Icons.call_rounded, size: 18),
                    label: const Text('اتصال بالعميل'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Theme.of(context).colorScheme.onSurface,
                      side: const BorderSide(color: Color(0xFFCBD5E1)),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _whatsappCustomer(),
                    icon:
                        const Icon(Icons.chat_bubble_outline_rounded, size: 18),
                    label: const Text('واتساب'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: const Color(0xFF10B981),
                      side: const BorderSide(color: Color(0xFF10B981)),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: !canUpdate
                    ? null
                    : () => context.read<OrderBloc>().add(
                          OrderUpdateStatus(
                            orderId: order['id'],
                            status: 'delivered',
                          ),
                        ),
                icon: const Icon(Icons.check_circle_rounded, size: 20),
                label: const Text('تم التوصيل وتسليم الطلب'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF10B981),
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14)),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  elevation: 0,
                ),
              ),
            ),
          ],
        );

      default:
        return const SizedBox.shrink();
    }
  }

  void _openMapChooser(BuildContext context) async {
    final lat = order['restaurant']?['lat'] ?? 33.3128;
    final lng = order['restaurant']?['lng'] ?? 44.3615;
    final restaurantName =
        Uri.encodeComponent(order['restaurant']?['name'] ?? 'المتجر');

    final geoUri = Uri.parse('geo:$lat,$lng?q=$lat,$lng($restaurantName)');

    try {
      if (await canLaunchUrl(geoUri)) {
        await launchUrl(geoUri, mode: LaunchMode.externalApplication);
      } else {
        final fallbackUri = Uri.parse(
            'https://www.google.com/maps/search/?api=1&query=$lat,$lng');
        await launchUrl(fallbackUri, mode: LaunchMode.externalApplication);
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to open map: $e');
    }
  }

  void _callRestaurant() {
    final phone = order['restaurant']?['phone'] ?? '';
    launchUrl(Uri.parse('tel:$phone'));
  }

  void _whatsappRestaurant() {
    final rawPhone = order['restaurant']?['phone'] ?? '';
    if (rawPhone.isEmpty) return;
    String clean = rawPhone.replaceAll(RegExp(r'\D'), '');
    if (clean.startsWith('0')) clean = clean.substring(1);
    if (!clean.startsWith('964')) clean = '964$clean';
    launchUrl(Uri.parse('https://wa.me/$clean'),
        mode: LaunchMode.externalApplication);
  }

  void _callCustomer() {
    final phone = order['customerPhone'] ?? '';
    launchUrl(Uri.parse('tel:$phone'));
  }

  void _whatsappCustomer() {
    final rawPhone = order['customerPhone'] ?? '';
    if (rawPhone.isEmpty) return;
    String clean = rawPhone.replaceAll(RegExp(r'\D'), '');
    if (clean.startsWith('0')) clean = clean.substring(1);
    if (!clean.startsWith('964')) clean = '964$clean';
    launchUrl(Uri.parse('https://wa.me/$clean'),
        mode: LaunchMode.externalApplication);
  }
}
