import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:intl/intl.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
import 'package:restaurant_app/core/utils/price_formatter.dart';
import 'package:restaurant_app/features/auth/bloc/auth_bloc.dart';
import 'package:restaurant_app/features/home/bloc/order_bloc.dart';

class DeliveryPricesScreen extends StatefulWidget {
  const DeliveryPricesScreen({super.key});

  @override
  State<DeliveryPricesScreen> createState() => _DeliveryPricesScreenState();
}

class _DeliveryPricesScreenState extends State<DeliveryPricesScreen> {
  static const _galleryChannel =
      MethodChannel('com.teamsanad.restaurant/gallery');

  final _posterKey = GlobalKey();
  final _searchController = TextEditingController();
  String _searchQuery = '';
  bool _showSearch = false;
  bool _isSaving = false;

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _savePosterAsImage() async {
    if (_isSaving) return;
    setState(() => _isSaving = true);
    try {
      await WidgetsBinding.instance.endOfFrame;
      final boundary = _posterKey.currentContext?.findRenderObject()
          as RenderRepaintBoundary?;
      if (boundary == null) {
        throw Exception('تعذر تجهيز الصورة');
      }

      final image = await boundary.toImage(pixelRatio: 3.0);
      final byteData = await image.toByteData(format: ui.ImageByteFormat.png);
      if (byteData == null) {
        throw Exception('تعذر تحويل الصورة');
      }

      final bytes = byteData.buffer.asUint8List();
      final stamp = DateFormat('yyyyMMdd_HHmmss').format(DateTime.now());
      final fileName = 'zone_delivery_prices_$stamp.png';

      await _galleryChannel.invokeMethod('saveImage', {
        'bytes': bytes,
        'fileName': fileName,
      });

      if (!mounted) return;
      HapticFeedback.mediumImpact();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.check_circle_rounded, color: Colors.white, size: 18),
              SizedBox(width: 8),
              Text(
                'تم حفظ صورة الأسعار في معرض الصور بنجاح',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                ),
              ),
            ],
          ),
          backgroundColor: const Color(0xFF16A34A),
          behavior: SnackBarBehavior.floating,
          margin: const EdgeInsets.all(16),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'فشل حفظ الصورة: ${e.toString()}',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontWeight: FontWeight.bold,
              fontSize: 13,
            ),
          ),
          backgroundColor: const Color(0xFFEF4444),
          behavior: SnackBarBehavior.floating,
          margin: const EdgeInsets.all(16),
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      );
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final authState = context.watch<AuthBloc>().state;
    final restaurantName = authState is AuthAuthenticated
        ? (authState.user['name']?.toString() ?? '')
        : '';
    final todayFormatted = DateFormat('yyyy/MM/dd').format(DateTime.now());

    return BlocBuilder<OrderBloc, OrderState>(
      builder: (context, state) {
        if (state is OrderLoading) {
          return Center(
            child: CircularProgressIndicator(
              valueColor: AlwaysStoppedAnimation<Color>(primaryColor),
            ),
          );
        }

        final zones = state is OrderReady ? state.zones : [];
        final parentGroups = zones.where((z) => z['isGroup'] == true).toList();
        final neighborhoods = zones.where((z) => z['isGroup'] != true).toList();

        if (neighborhoods.isEmpty) {
          return RefreshIndicator(
            onRefresh: () async {
              context.read<OrderBloc>().add(OrderLoadZones());
              await Future.delayed(const Duration(seconds: 1));
            },
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                SizedBox(height: MediaQuery.of(context).size.height * 0.3),
                Center(
                  child: Column(
                    children: [
                      Icon(Icons.location_off_rounded,
                          size: 56, color: Colors.grey[400]),
                      const SizedBox(height: 12),
                      Text(
                        'لا توجد أسعار توصيل مضافة حالياً',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          color: Colors.grey[600],
                          fontSize: 14,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          );
        }

        final parentNameById = <String, String>{
          for (final g in parentGroups)
            g['id'].toString(): g['name'].toString(),
        };

        final query = _searchQuery.trim().toLowerCase();
        final filtered = neighborhoods.where((n) {
          if (query.isEmpty) return true;
          final name = n['name'].toString().toLowerCase();
          final pName =
              (parentNameById[n['parentId']?.toString()] ?? '').toLowerCase();
          return name.contains(query) || pName.contains(query);
        }).toList();

        final Map<String, List<dynamic>> grouped = {};
        for (final n in filtered) {
          final pId = n['parentId']?.toString();
          final groupTitle = (pId != null && parentNameById[pId] != null)
              ? parentNameById[pId]!
              : 'مناطق أخرى';
          grouped.putIfAbsent(groupTitle, () => []).add(n);
        }

        final sortedEntries = grouped.entries.toList()
          ..sort((a, b) => b.value.length.compareTo(a.value.length));
        for (final entry in sortedEntries) {
          entry.value.sort(
              (a, b) => a['name'].toString().compareTo(b['name'].toString()));
        }

        return RefreshIndicator(
          onRefresh: () async {
            context.read<OrderBloc>().add(OrderLoadZones());
            await Future.delayed(const Duration(seconds: 1));
          },
          child: Column(
            children: [
              // Compact Action Bar (Save Image + Search Toggle) - 8pt Grid
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  AppSpacing.sm,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: (_isSaving || filtered.isEmpty)
                            ? null
                            : _savePosterAsImage,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: primaryColor,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          minimumSize: const Size(0, 44),
                          padding: const EdgeInsets.symmetric(
                              vertical: AppSpacing.xs),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(AppRadius.md),
                          ),
                        ),
                        icon: _isSaving
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.download_rounded, size: 18),
                        label: Text(
                          _isSaving ? 'جاري حفظ الصورة...' : 'حفظ كصورة',
                          style: const TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    InkWell(
                      onTap: () {
                        setState(() {
                          _showSearch = !_showSearch;
                          if (!_showSearch) {
                            _searchController.clear();
                            _searchQuery = '';
                          }
                        });
                      },
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      child: Container(
                        height: 44,
                        width: 44,
                        decoration: BoxDecoration(
                          color: _showSearch
                              ? primaryColor.withValues(alpha: 0.1)
                              : AppColors.surface1,
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          border: Border.all(
                            color: _showSearch
                                ? primaryColor
                                : AppColors.borderSubtle,
                          ),
                        ),
                        child: Icon(
                          _showSearch
                              ? Icons.close_rounded
                              : Icons.search_rounded,
                          color: _showSearch ? primaryColor : AppColors.ink2,
                          size: 20,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              if (_showSearch)
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    0,
                    AppSpacing.md,
                    AppSpacing.xs,
                  ),
                  child: SizedBox(
                    height: 44,
                    child: TextField(
                      controller: _searchController,
                      autofocus: true,
                      onChanged: (val) => setState(() => _searchQuery = val),
                      style: const TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontSize: 13,
                        color: AppColors.ink1,
                      ),
                      decoration: InputDecoration(
                        hintText: 'ابحث عن منطقة أو حي...',
                        hintStyle: const TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 12.5,
                          color: AppColors.inkMuted,
                        ),
                        prefixIcon: const Icon(
                          Icons.search_rounded,
                          size: 18,
                          color: AppColors.ink3,
                        ),
                        filled: true,
                        fillColor: AppColors.surface1,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.sm,
                          vertical: 0,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          borderSide:
                              const BorderSide(color: AppColors.borderSubtle),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          borderSide:
                              const BorderSide(color: AppColors.borderSubtle),
                        ),
                      ),
                    ),
                  ),
                ),

              // Poster Area (Captured as Image)
              Expanded(
                child: SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    AppSpacing.md,
                  ),
                  child: RepaintBoundary(
                    key: _posterKey,
                    child: Container(
                      decoration: BoxDecoration(
                        color: AppColors.surface1,
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                        border: Border.all(
                          color: AppColors.borderSubtle,
                          width: 1,
                        ),
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(AppRadius.lg - 1),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            // Poster Header with Logo + Title + Date (Solid Color)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.md,
                                vertical: AppSpacing.sm,
                              ),
                              color: primaryColor,
                              child: Row(
                                children: [
                                  Container(
                                    width: 38,
                                    height: 38,
                                    padding: const EdgeInsets.all(4),
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Image.asset(
                                      'assets/images/logo.png',
                                      fit: BoxFit.contain,
                                      cacheWidth: 160,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          'دليل أسعار التوصيل',
                                          style: TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 14,
                                            fontWeight: FontWeight.w900,
                                            color: Colors.white,
                                            height: 1.2,
                                          ),
                                        ),
                                        if (restaurantName.isNotEmpty)
                                          Text(
                                            restaurantName,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 11,
                                              fontWeight: FontWeight.w600,
                                              color: Colors.white70,
                                              height: 1.2,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                            horizontal: 8, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: Colors.white
                                              .withValues(alpha: 0.2),
                                          borderRadius:
                                              BorderRadius.circular(8),
                                        ),
                                        child: Text(
                                          todayFormatted,
                                          textDirection: ui.TextDirection.ltr,
                                          style: const TextStyle(
                                            fontFamily: 'Cairo',
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.bold,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${filtered.length} منطقة',
                                        style: const TextStyle(
                                          fontFamily: 'Cairo',
                                          fontSize: 10,
                                          color: Colors.white70,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),

                            if (sortedEntries.isEmpty)
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 40),
                                child: Center(
                                  child: Text(
                                    'لا توجد مناطق مطابقة للبحث',
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      color: Colors.grey[500],
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                              )
                            else
                              ...sortedEntries.map((entry) {
                                final groupName = entry.key;
                                final items = entry.value;
                                final rowCount = (items.length / 2).ceil();

                                return Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 10, vertical: 4),
                                      color:
                                          primaryColor.withValues(alpha: 0.1),
                                      child: Row(
                                        children: [
                                          Container(
                                            width: 3.5,
                                            height: 13,
                                            decoration: BoxDecoration(
                                              color: primaryColor,
                                              borderRadius:
                                                  BorderRadius.circular(2),
                                            ),
                                          ),
                                          const SizedBox(width: 6),
                                          Text(
                                            groupName,
                                            style: TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 12,
                                              fontWeight: FontWeight.w900,
                                              color: primaryColor,
                                            ),
                                          ),
                                          const Spacer(),
                                          Text(
                                            '${items.length}',
                                            style: TextStyle(
                                              fontFamily: 'Cairo',
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.bold,
                                              color: primaryColor.withValues(
                                                  alpha: 0.75),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    ...List.generate(rowCount, (r) {
                                      final first = items[r * 2];
                                      final second = (r * 2 + 1 < items.length)
                                          ? items[r * 2 + 1]
                                          : null;
                                      final isEven = r % 2 == 0;

                                      return Container(
                                        decoration: BoxDecoration(
                                          color: isEven
                                              ? Colors.white
                                              : const Color(0xFFF8FAFC),
                                          border: const Border(
                                            bottom: BorderSide(
                                                color: Color(0xFFE2E8F0),
                                                width: 0.5),
                                          ),
                                        ),
                                        child: Row(
                                          children: [
                                            Expanded(
                                              child: Container(
                                                decoration: const BoxDecoration(
                                                  border: Border(
                                                    left: BorderSide(
                                                      color: Color(0xFFE2E8F0),
                                                      width: 0.7,
                                                    ),
                                                  ),
                                                ),
                                                child: _buildPosterCell(
                                                    first, primaryColor),
                                              ),
                                            ),
                                            Expanded(
                                              child: second != null
                                                  ? _buildPosterCell(
                                                      second, primaryColor)
                                                  : const SizedBox.shrink(),
                                            ),
                                          ],
                                        ),
                                      );
                                    }),
                                  ],
                                );
                              }),

                            // Poster Footer
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 12, vertical: 7),
                              color: const Color(0xFFF8FAFC),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  const Text(
                                    'زون دليفري • ركز على شغلك وخلي التوصيل علينا',
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                      color: Color(0xFF64748B),
                                    ),
                                  ),
                                  Text(
                                    todayFormatted,
                                    textDirection: ui.TextDirection.ltr,
                                    style: const TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 10,
                                      color: Color(0xFF94A3B8),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildPosterCell(dynamic n, Color primaryColor) {
    final price = double.tryParse((n['deliveryPrice'] ?? 0).toString()) ?? 0;
    final isFree = n['isFreeDelivery'] == true;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      child: Row(
        children: [
          Expanded(
            child: Text(
              n['name'].toString(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontFamily: 'Cairo',
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: Color(0xFF0F172A),
                height: 1.2,
              ),
            ),
          ),
          const SizedBox(width: 4),
          Text(
            isFree ? 'مجاني' : PriceFormatter.format(price),
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 11.5,
              fontWeight: FontWeight.w900,
              color: isFree ? const Color(0xFF8B5CF6) : primaryColor,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}
