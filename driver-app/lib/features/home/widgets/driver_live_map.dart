import 'dart:math' as math;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

class DriverLiveMap extends StatefulWidget {
  final LatLng? driverLocation;
  final String driverVehicleType;
  final LatLng? restaurantLocation;
  final String? restaurantName;
  final bool isActiveTrip;
  final double bottomOverlayPadding;
  final VoidCallback? onRecenterPressed;

  const DriverLiveMap({
    super.key,
    required this.driverLocation,
    this.driverVehicleType = 'bike',
    this.restaurantLocation,
    this.restaurantName,
    this.isActiveTrip = false,
    this.bottomOverlayPadding = 120,
    this.onRecenterPressed,
  });

  @override
  State<DriverLiveMap> createState() => _DriverLiveMapState();
}

class _DriverLiveMapState extends State<DriverLiveMap> {
  static const LatLng _baghdadFallback = LatLng(33.3152, 44.3661);

  final MapController _mapController = MapController();
  final Dio _routeDio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 7),
      receiveTimeout: const Duration(seconds: 8),
      headers: {'User-Agent': 'ZoneDeliveryDriver/1.0 (teamsanad.com)'},
    ),
  );

  List<LatLng> _routePoints = const [];
  double? _routeDistanceKm;
  int? _routeDurationMin;
  String? _lastRouteKey;
  bool _hasCenteredOnce = false;
  bool _mapReady = false;
  double _currentZoom = 15.6;

  double get _driverMarkerSize =>
      (24.0 + (_currentZoom - 13.0) * 3.5).clamp(22.0, 40.0);

  // ثيم نظيف وهادئ لخريطة OpenStreetMap مع تباين واضح للشوارع والمباني
  static const List<double> _cleanLightMatrix = <double>[
    0.88, 0.07, 0.05, 0, 4,
    0.06, 0.89, 0.05, 0, 5,
    0.05, 0.07, 0.88, 0, 7,
    0,    0,    0,    1, 0,
  ];

  // ثيم ليلي أنيق متناسق مع الوضع المظلم لتطبيق السائق
  static const List<double> _cleanDarkMatrix = <double>[
    -0.82, 0.0,   0.0,   0, 232,
    0.0,   -0.80, 0.0,   0, 236,
    0.0,   0.0,   -0.76, 0, 244,
    0.0,   0.0,   0.0,   1, 0,
  ];

  @override
  void initState() {
    super.initState();
    _syncRouteIfNeeded();
  }

  @override
  void didUpdateWidget(covariant DriverLiveMap oldWidget) {
    super.didUpdateWidget(oldWidget);

    final driverChanged = !_samePoint(
      oldWidget.driverLocation,
      widget.driverLocation,
      thresholdDeg: 0.00025,
    );
    final restaurantChanged = !_samePoint(
      oldWidget.restaurantLocation,
      widget.restaurantLocation,
      thresholdDeg: 0.0001,
    );

    if (restaurantChanged || driverChanged) {
      _syncRouteIfNeeded();
    }

    final becameActiveTrip = !oldWidget.isActiveTrip && widget.isActiveTrip;

    if (_mapReady && !_hasCenteredOnce && widget.driverLocation != null) {
      _hasCenteredOnce = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _fitCameraToScene();
      });
    } else if (_mapReady && (restaurantChanged || becameActiveTrip)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _fitCameraToScene(zoomOnDriver: becameActiveTrip);
      });
    }
  }

  @override
  void dispose() {
    _routeDio.close(force: true);
    _mapController.dispose();
    super.dispose();
  }

  bool _samePoint(LatLng? a, LatLng? b, {double thresholdDeg = 0.0001}) {
    if (a == null && b == null) return true;
    if (a == null || b == null) return false;
    return (a.latitude - b.latitude).abs() < thresholdDeg &&
        (a.longitude - b.longitude).abs() < thresholdDeg;
  }

  Future<void> _syncRouteIfNeeded() async {
    final start = widget.driverLocation;
    final end = widget.restaurantLocation;
    if (start == null || end == null) {
      if (_routePoints.isNotEmpty || _routeDistanceKm != null) {
        if (mounted) {
          setState(() {
            _routePoints = const [];
            _routeDistanceKm = null;
            _routeDurationMin = null;
            _lastRouteKey = null;
          });
        }
      }
      return;
    }

    final routeKey =
        '${start.latitude.toStringAsFixed(4)},${start.longitude.toStringAsFixed(4)}->'
        '${end.latitude.toStringAsFixed(4)},${end.longitude.toStringAsFixed(4)}';
    if (routeKey == _lastRouteKey) return;
    _lastRouteKey = routeKey;

    try {
      final url =
          'https://router.project-osrm.org/route/v1/driving/'
          '${start.longitude},${start.latitude};'
          '${end.longitude},${end.latitude}'
          '?overview=full&geometries=geojson';
      final response = await _routeDio.get<Map<String, dynamic>>(url);
      final routes = response.data?['routes'] as List?;
      if (routes != null && routes.isNotEmpty) {
        final first = routes.first as Map<String, dynamic>;
        final coords =
            (first['geometry']?['coordinates'] as List?) ?? const [];
        final points = <LatLng>[];
        for (final c in coords) {
          if (c is List && c.length >= 2) {
            points.add(LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()));
          }
        }
        final distMeters = (first['distance'] as num?)?.toDouble();
        final durSeconds = (first['duration'] as num?)?.toDouble();

        if (mounted && points.length >= 2) {
          setState(() {
            _routePoints = points;
            _routeDistanceKm =
                distMeters != null ? distMeters / 1000.0 : _haversineKm(start, end);
            _routeDurationMin = durSeconds != null
                ? math.max(1, (durSeconds / 60.0).round())
                : null;
          });
          if (_mapReady) {
            _fitCameraToScene();
          }
          return;
        }
      }
    } catch (_) {
      // Fallback to direct line when OSRM is temporarily unavailable
    }

    if (mounted) {
      final km = _haversineKm(start, end);
      setState(() {
        _routePoints = [start, end];
        _routeDistanceKm = km;
        _routeDurationMin = math.max(1, (km * 2.5).round());
      });
      if (_mapReady) {
        _fitCameraToScene();
      }
    }
  }

  double _haversineKm(LatLng a, LatLng b) {
    const r = 6371.0;
    final dLat = (b.latitude - a.latitude) * math.pi / 180.0;
    final dLng = (b.longitude - a.longitude) * math.pi / 180.0;
    final sinLat = math.sin(dLat / 2);
    final sinLng = math.sin(dLng / 2);
    final h = sinLat * sinLat +
        math.cos(a.latitude * math.pi / 180.0) *
            math.cos(b.latitude * math.pi / 180.0) *
            sinLng *
            sinLng;
    return 2 * r * math.asin(math.min(1.0, math.sqrt(h)));
  }

  /// وضع الدراجة بدقة على نقطة المسار إذا كانت قريبة من الشارع (< 80 متر) كما في تطبيقات التوصيل
  LatLng? get _snappedDriverLocation {
    final driver = widget.driverLocation;
    if (driver == null) return null;
    if (_routePoints.length >= 2) {
      final firstRoutePt = _routePoints.first;
      if (_haversineKm(driver, firstRoutePt) <= 0.08) {
        return firstRoutePt;
      }
    }
    return driver;
  }

  /// توجيه وجه الدراجة تلقائياً يميناً أو يساراً مع اتجاه المسار نحو المطعم
  bool get _shouldFaceRight {
    if (_routePoints.length >= 2) {
      final nextIdx = _routePoints.length > 3 ? 3 : 1;
      return _routePoints[nextIdx].longitude > _routePoints.first.longitude;
    }
    if (widget.driverLocation != null && widget.restaurantLocation != null) {
      return widget.restaurantLocation!.longitude >
          widget.driverLocation!.longitude;
    }
    return false;
  }

  void _fitCameraToScene({bool zoomOnDriver = false}) {
    if (!_mapReady) return;
    final driver = _snappedDriverLocation ?? widget.driverLocation;
    final restaurant = widget.restaurantLocation;
    final screenH = MediaQuery.of(context).size.height;
    final bottomPad = widget.bottomOverlayPadding.clamp(24.0, screenH * 0.56);

    if (driver != null && restaurant != null) {
      if (zoomOnDriver && widget.isActiveTrip) {
        // تقريب مريح على الدراجة والمسار القريب منها مع إزاحة بصرية للأعلى فوق البطاقة السفلية
        final distKm = _haversineKm(driver, restaurant);
        if (distKm <= 1.8) {
          final pts =
              _routePoints.length >= 2 ? _routePoints : [driver, restaurant];
          final bounds = LatLngBounds.fromPoints(pts);
          _mapController.fitCamera(
            CameraFit.bounds(
              bounds: bounds,
              padding: EdgeInsets.fromLTRB(48, 86, 48, bottomPad + 28),
              maxZoom: 17.2,
            ),
          );
          return;
        }
      }
      final pts = _routePoints.length >= 2 ? _routePoints : [driver, restaurant];
      final bounds = LatLngBounds.fromPoints(pts);
      _mapController.fitCamera(
        CameraFit.bounds(
          bounds: bounds,
          padding: EdgeInsets.fromLTRB(48, 86, 48, bottomPad + 28),
          maxZoom: widget.isActiveTrip ? 17.2 : 16.5,
        ),
      );
      return;
    }

    final target = driver ?? restaurant ?? _baghdadFallback;
    _mapController.move(target, driver != null ? 16.2 : 13.0);
  }

  Widget _buildThemedTile(BuildContext context, Widget tileWidget, TileImage tile) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return ColorFiltered(
      colorFilter: ColorFilter.matrix(
        isDark ? _cleanDarkMatrix : _cleanLightMatrix,
      ),
      child: tileWidget,
    );
  }

  @override
  Widget build(BuildContext context) {
    final primaryColor = Theme.of(context).primaryColor;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final driver = widget.driverLocation;
    final restaurant = widget.restaurantLocation;
    final initialCenter = driver ?? restaurant ?? _baghdadFallback;

    return Stack(
      children: [
        FlutterMap(
          mapController: _mapController,
          options: MapOptions(
            initialCenter: initialCenter,
            initialZoom: driver != null ? 15.6 : 13.0,
            minZoom: 5,
            maxZoom: 18.5,
            interactionOptions: const InteractionOptions(
              flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
            ),
            onPositionChanged: (position, _) {
              final z = position.zoom;
              if (z != null && (z - _currentZoom).abs() > 0.25) {
                setState(() => _currentZoom = z);
              }
            },
            onMapReady: () {
              _mapReady = true;
              if (driver != null || restaurant != null) {
                _hasCenteredOnce = driver != null;
                _fitCameraToScene();
              }
            },
          ),
          children: [
            TileLayer(
              urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
              userAgentPackageName: 'com.teamsanad.driver',
              retinaMode: true,
              maxNativeZoom: 19,
              tileBuilder: _buildThemedTile,
            ),
            if (_routePoints.length >= 2)
              PolylineLayer(
                polylines: [
                  Polyline(
                    points: _routePoints,
                    strokeWidth: 7.5,
                    color: Colors.white.withValues(alpha: 0.92),
                  ),
                  Polyline(
                    points: _routePoints,
                    strokeWidth: 4.5,
                    color: primaryColor,
                  ),
                ],
              ),
            MarkerLayer(
              markers: [
                if (_snappedDriverLocation != null)
                  Marker(
                    point: _snappedDriverLocation!,
                    width: _driverMarkerSize,
                    height: _driverMarkerSize,
                    alignment: Alignment.bottomCenter,
                    child: _DriverVehicleMarker(
                      vehicleType: widget.driverVehicleType,
                      color: primaryColor,
                      size: _driverMarkerSize,
                      faceRight: _shouldFaceRight,
                    ),
                  ),
                if (restaurant != null)
                  Marker(
                    point: restaurant,
                    width: 150,
                    height: 70,
                    alignment: Alignment.bottomCenter,
                    child: _RestaurantPinMarker(
                      name: widget.restaurantName ?? 'المطعم',
                      isDark: isDark,
                    ),
                  ),
              ],
            ),
          ],
        ),

        // شريط المسافة والوقت المتوقع للمطعم عند وجود طلب
        if (restaurant != null && _routeDistanceKm != null)
          Positioned(
            top: 12,
            left: 16,
            right: 16,
            child: Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: isDark
                      ? const Color(0xFF0F172A).withValues(alpha: 0.94)
                      : Colors.white.withValues(alpha: 0.96),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: primaryColor.withValues(alpha: 0.25),
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.12),
                      blurRadius: 14,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.directions_rounded, size: 18, color: primaryColor),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        '${widget.restaurantName ?? 'المطعم'}  •  ${_routeDistanceKm!.toStringAsFixed(1)} كم${_routeDurationMin != null ? '  •  $_routeDurationMin د' : ''}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: isDark ? Colors.white : const Color(0xFF0F172A),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

        // زر عائم لتوسيط موقع السائق / المسار
        Positioned(
          left: 14,
          bottom: widget.bottomOverlayPadding + 14,
          child: Material(
            color: isDark ? const Color(0xFF1E293B) : Colors.white,
            elevation: 4,
            shadowColor: Colors.black.withValues(alpha: 0.18),
            shape: const CircleBorder(),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: () {
                widget.onRecenterPressed?.call();
                _fitCameraToScene();
              },
              child: Padding(
                padding: const EdgeInsets.all(11),
                child: Icon(
                  Icons.my_location_rounded,
                  size: 22,
                  color: primaryColor,
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _DriverVehicleMarker extends StatelessWidget {
  final String vehicleType;
  final Color color;
  final double size;
  final bool faceRight;

  const _DriverVehicleMarker({
    required this.vehicleType,
    required this.color,
    required this.size,
    this.faceRight = false,
  });

  @override
  Widget build(BuildContext context) {
    final isCar = vehicleType == 'car';
    final asset = isCar
        ? 'assets/images/vehicle_car.webp'
        : 'assets/images/vehicle_bike.webp';

    return Stack(
      alignment: Alignment.bottomCenter,
      clipBehavior: Clip.none,
      children: [
        // ظل أرضي خفيف جداً أسفل العجلات لإعطاء إحساس بالثبات على المسار
        Positioned(
          bottom: 0,
          child: Container(
            width: size * 0.72,
            height: size * 0.14,
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: 0.24),
              borderRadius: BorderRadius.circular(999),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.18),
                  blurRadius: 6,
                  spreadRadius: 1,
                ),
              ],
            ),
          ),
        ),
        // صورة المركبة مباشرة على خط المسار وتتجه تلقائياً مع اتجاه الحركة
        Transform.flip(
          flipX: faceRight,
          child: Image.asset(
            asset,
            width: size,
            height: size,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => Icon(
              isCar ? Icons.directions_car_rounded : Icons.two_wheeler_rounded,
              size: size * 0.7,
              color: color,
            ),
          ),
        ),
      ],
    );
  }
}

class _RestaurantPinMarker extends StatelessWidget {
  final String name;
  final bool isDark;

  const _RestaurantPinMarker({
    required this.name,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: isDark ? const Color(0xFF0F172A) : Colors.white,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: const Color(0xFFEF4444).withValues(alpha: 0.35)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.16),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Text(
            name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 11,
              fontWeight: FontWeight.w800,
              color: isDark ? Colors.white : const Color(0xFF0F172A),
            ),
          ),
        ),
        const SizedBox(height: 2),
        Container(
          padding: const EdgeInsets.all(5),
          decoration: BoxDecoration(
            color: const Color(0xFFEF4444),
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 2.5),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFFEF4444).withValues(alpha: 0.45),
                blurRadius: 8,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: const Icon(
            Icons.storefront_rounded,
            size: 16,
            color: Colors.white,
          ),
        ),
      ],
    );
  }
}
