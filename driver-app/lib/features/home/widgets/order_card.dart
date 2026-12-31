import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:driver_app/core/widgets/whatsapp_icon.dart';

class OrderCard extends StatelessWidget {
  final Map<String, dynamic> order;
  final bool canUpdate;

  const OrderCard({super.key, required this.order, this.canUpdate = true});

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

  static String _extractRealNotes(dynamic raw) {
    var text = raw?.toString().trim() ?? '';
    if (text.isEmpty || text == 'لا يوجد') return '';
    // إزالة بادئة "المركبة: دراجة" أو "المركبة: سيارة" لأنها ليست ملاحظة
    text = text
        .replaceFirst(RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
        .trim();
    if (text.isEmpty || text == 'لا يوجد') return '';
    return text;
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

    final notes = _extractRealNotes(order['nearestLandmark']);
    final hasNotes = notes.isNotEmpty;
    final zoneName = (order['zoneName'] ??
            restaurant?['restaurantZone']?['name'] ??
            order['zone']?['name'] ??
            restaurant?['address'] ??
            '')
        .toString()
        .trim();
    final hasZone = zoneName.isNotEmpty && zoneName != 'لا يوجد';

    return Card(
      elevation: 0,
      margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: _statusColor.withValues(alpha: 0.18),
          width: 1.4,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // صف مضغوط: صورة المطعم + الاسم + المنطقة + الاتصال/واتساب
            Row(
              children: [
                SizedBox(
                  width: 44,
                  height: 44,
                  child: _buildRestaurantAvatar(
                      restaurantImage, restaurantName, type),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              restaurantName,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w900,
                                color: Theme.of(context).colorScheme.onSurface,
                                fontFamily: 'Cairo',
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            '#${order['orderNumber'] ?? '—'}',
                            textDirection: TextDirection.ltr,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF94A3B8),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Wrap(
                        spacing: 6,
                        runSpacing: 3,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          if (hasZone)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .primaryColor
                                    .withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(7),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.location_on_rounded,
                                      size: 11.5,
                                      color: Theme.of(context).primaryColor),
                                  const SizedBox(width: 3),
                                  Text(
                                    zoneName,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: Theme.of(context).primaryColor,
                                      fontFamily: 'Cairo',
                                    ),
                                  ),
                                ],
                              ),
                            )
                          else
                            Text(
                              _getStoreLabel(type),
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFF64748B),
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    InkWell(
                      onTap: _callRestaurant,
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.all(7),
                        decoration: BoxDecoration(
                          color: const Color(0xFF10B981)
                              .withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: const Icon(Icons.call_rounded,
                            color: Color(0xFF10B981), size: 17),
                      ),
                    ),
                    const SizedBox(width: 6),
                    InkWell(
                      onTap: _whatsappRestaurant,
                      borderRadius: BorderRadius.circular(10),
                      child: const WhatsAppIcon(size: 31),
                    ),
                  ],
                ),
              ],
            ),

            // الملاحظات الحقيقية فقط (إن وجدت)
            if (hasNotes) ...[
              const SizedBox(height: 10),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: BoxDecoration(
                  color: const Color(0xFFF59E0B).withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: const Color(0xFFF59E0B).withValues(alpha: 0.2),
                  ),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.sticky_note_2_rounded,
                        size: 15, color: Color(0xFFF59E0B)),
                    const SizedBox(width: 7),
                    Expanded(
                      child: Text(
                        notes,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: Theme.of(context).colorScheme.onSurface,
                          fontFamily: 'Cairo',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            const SizedBox(height: 12),

            // أزرار الإجراء بشكل مضغوط في صف واحد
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
    final status = order['status']?.toString();

    switch (status) {
      case 'assigned':
        return Row(
          children: [
            Expanded(
              flex: 2,
              child: ElevatedButton.icon(
                onPressed: !canUpdate
                    ? null
                    : () => context.read<OrderBloc>().add(
                          OrderUpdateStatus(
                            orderId: order['id'],
                            status: 'arrived_at_restaurant',
                          ),
                        ),
                icon: const Icon(Icons.pin_drop_rounded, size: 18),
                label: const Text(
                  'لقد وصلت',
                  style: TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.bold,
                      fontSize: 13.5),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Theme.of(context).primaryColor,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                  padding: const EdgeInsets.symmetric(vertical: 11),
                  elevation: 0,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              flex: 1,
              child: OutlinedButton.icon(
                onPressed: () => _openMapChooser(context),
                icon: const Icon(Icons.navigation_rounded, size: 16),
                label: const Text(
                  'التوجه',
                  style: TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.bold,
                      fontSize: 13),
                ),
                style: OutlinedButton.styleFrom(
                  foregroundColor: const Color(0xFF3B82F6),
                  side: const BorderSide(color: Color(0xFF93C5FD), width: 1.3),
                  shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12)),
                  padding: const EdgeInsets.symmetric(vertical: 11),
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
            icon: const Icon(Icons.local_mall_rounded, size: 18),
            label: const Text(
              'تم الاستلام - في الطريق للعميل',
              style: TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  fontSize: 13.5),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF7C3AED),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              padding: const EdgeInsets.symmetric(vertical: 12),
              elevation: 0,
            ),
          ),
        );

      case 'heading_to_customer':
      case 'picked_up':
        return SizedBox(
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
            icon: const Icon(Icons.check_circle_rounded, size: 18),
            label: const Text(
              'تم التوصيل وتسليم الطلب',
              style: TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  fontSize: 13.5),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF10B981),
              foregroundColor: Colors.white,
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12)),
              padding: const EdgeInsets.symmetric(vertical: 12),
              elevation: 0,
            ),
          ),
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
}
