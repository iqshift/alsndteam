import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:restaurant_app/core/config/constants.dart';
import 'package:restaurant_app/core/services/api_service.dart';
import 'package:restaurant_app/core/theme/app_design_system.dart';
import 'package:url_launcher/url_launcher.dart';

class BannerCarouselWidget extends StatefulWidget {
  final ApiService apiService;

  const BannerCarouselWidget({super.key, required this.apiService});

  @override
  State<BannerCarouselWidget> createState() => _BannerCarouselWidgetState();
}

class _BannerCarouselWidgetState extends State<BannerCarouselWidget> {
  final PageController _pageController = PageController();
  List<dynamic> _banners = [];
  int _autoScrollInterval = 4;
  int _currentPage = 0;
  Timer? _timer;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _fetchBanners();
  }

  Future<void> _fetchBanners() async {
    try {
      final res = await widget.apiService.getBanners();
      if (mounted) {
        setState(() {
          _banners = res['banners'] ?? [];
          _autoScrollInterval =
              (res['autoScrollInterval'] as num?)?.toInt() ?? 4;
          _loading = false;
        });

        if (_banners.length > 1) {
          _startAutoScroll();
        }
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to fetch banners: $e');
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  void _startAutoScroll() {
    _timer?.cancel();
    _timer = Timer.periodic(Duration(seconds: _autoScrollInterval), (timer) {
      if (!mounted || _banners.isEmpty) return;
      final nextPage = (_currentPage + 1) % _banners.length;
      _pageController.animateToPage(
        nextPage,
        duration: const Duration(milliseconds: 400),
        curve: Curves.easeInOut,
      );
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _onBannerTap(String? linkUrl) async {
    if (linkUrl == null || linkUrl.trim().isEmpty) return;
    final Uri? uri = Uri.tryParse(linkUrl.trim());
    if (uri != null) {
      try {
        if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
          await launchUrl(uri);
        }
      } catch (e) {
        if (kDebugMode) debugPrint('Failed to open banner link: $e');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Container(
        height: 168,
        margin: const EdgeInsets.fromLTRB(
          AppSpacing.md,
          AppSpacing.md,
          AppSpacing.md,
          0,
        ),
        decoration: BoxDecoration(
          color: AppColors.surface2,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          border: Border.all(color: AppColors.borderSubtle, width: 1),
        ),
      );
    }

    if (_banners.isEmpty) {
      return const SizedBox.shrink();
    }

    final primaryColor = Theme.of(context).primaryColor;

    return Column(
      children: [
        Container(
          height: 168,
          margin: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md,
            0,
          ),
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
            child: PageView.builder(
              controller: _pageController,
              itemCount: _banners.length,
              onPageChanged: (index) {
                setState(() => _currentPage = index);
              },
              itemBuilder: (context, index) {
                final banner = _banners[index];
                final rawImg = banner['imageUrl']?.toString() ?? '';
                final fullImg = rawImg.startsWith('http')
                    ? rawImg
                    : '${AppConstants.socketUrl}$rawImg';

                final linkUrl = banner['linkUrl']?.toString();

                return GestureDetector(
                  onTap: () => _onBannerTap(linkUrl),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Image.network(
                        fullImg,
                        fit: BoxFit.cover,
                        loadingBuilder: (context, child, loadingProgress) {
                          if (loadingProgress == null) return child;
                          return Container(color: AppColors.surface2);
                        },
                        errorBuilder: (_, __, ___) => Container(
                          color: AppColors.surface2,
                          child: const Icon(
                            Icons.image_not_supported_rounded,
                            color: AppColors.inkMuted,
                            size: 36,
                          ),
                        ),
                      ),
                      if (linkUrl != null && linkUrl.isNotEmpty)
                        Positioned(
                          bottom: AppSpacing.xs,
                          left: AppSpacing.xs,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.xs,
                              vertical: AppSpacing.xxs,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.ink1.withValues(alpha: 0.72),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.pill),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.open_in_new_rounded,
                                  color: Colors.white,
                                  size: 12,
                                ),
                                SizedBox(width: 4),
                                Text(
                                  'التفاصيل',
                                  style: TextStyle(
                                    fontFamily: AppTypography.fontFamily,
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                    color: Colors.white,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              },
            ),
          ),
        ),

        // Dot Indicators (8pt grid + solid primary color)
        if (_banners.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xs),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(
                _banners.length,
                (index) => AnimatedContainer(
                  duration: const Duration(milliseconds: 240),
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  width: _currentPage == index ? 20 : 6,
                  height: 6,
                  decoration: BoxDecoration(
                    color: _currentPage == index
                        ? primaryColor
                        : AppColors.borderStrong,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
