import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:restaurant_app/core/config/constants.dart';
import 'package:restaurant_app/core/services/api_service.dart';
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
    if (_loading || _banners.isEmpty) {
      return const SizedBox.shrink();
    }

    return Column(
      children: [
        Container(
          height: 175,
          margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: Theme.of(context).primaryColor,
              width: 1.2,
            ),
            boxShadow: [
              BoxShadow(
                color: Theme.of(context).primaryColor.withValues(alpha: 0.12),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(16),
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
                        errorBuilder: (_, __, ___) => Container(
                          color: const Color(0xFFF1F5F9),
                          child: const Icon(
                            Icons.image_not_supported_rounded,
                            color: Color(0xFF94A3B8),
                            size: 40,
                          ),
                        ),
                      ),
                      if (linkUrl != null && linkUrl.isNotEmpty)
                        Positioned(
                          bottom: 8,
                          left: 8,
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.5),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.touch_app_rounded,
                              color: Colors.white,
                              size: 14,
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

        // Dot Indicators
        if (_banners.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 6, bottom: 4),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(
                _banners.length,
                (index) => AnimatedContainer(
                  duration: const Duration(milliseconds: 300),
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  width: _currentPage == index ? 16 : 6,
                  height: 6,
                  decoration: BoxDecoration(
                    color: _currentPage == index
                        ? const Color(0xFF5C73FF)
                        : const Color(0xFFCBD5E1),
                    borderRadius: BorderRadius.circular(3),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
