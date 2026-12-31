import 'dart:math' as math;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

class DriverLiveMap extends StatefulWidget {
  final LatLng? driverLocation;
  final double? driverHeading;
  final String driverVehicleType;
  final LatLng? restaurantLocation;
  final String? restaurantName;
  final bool isActiveTrip;
  final double bottomOverlayPadding;
  final VoidCallback? onRecenterPressed;

  const DriverLiveMap({
    super.key,
    required this.driverLocation,
    this.driverHeading,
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
  double _currentZoom = 16.0;
  bool _followNavigationMode = true;
  bool _isProgrammaticMove = false;

  double get _driverMarkerSize =>
      (26.0 + (_currentZoom - 13.0) * 4.0).clamp(24.0, 48.0);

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
      thresholdDeg: 0.00005,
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
    final paddingChanged =
        (oldWidget.bottomOverlayPadding - widget.bottomOverlayPadding).abs() >
            24;
    final headingChanged = (oldWidget.driverHeading != widget.driverHeading) &&
        widget.driverHeading != null;

    if (becameActiveTrip) {
      _followNavigationMode = true;
    }

    if (_mapReady && !_hasCenteredOnce && widget.driverLocation != null) {
      _hasCenteredOnce = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _updateCameraForCurrentMode();
      });
    } else if (_mapReady &&
        (_followNavigationMode &&
            (driverChanged || headingChanged || becameActiveTrip || paddingChanged || restaurantChanged))) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _updateCameraForCurrentMode();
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
          if (_mapReady && _followNavigationMode) {
            _updateCameraForCurrentMode();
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
      if (_mapReady && _followNavigationMode) {
        _updateCameraForCurrentMode();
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

  /// إسقاط موقع الدراجة على أقرب نقطة فوق خط المسار الفعلي (Snap to Route Polyline)
  ({LatLng point, double bearing, int segmentIndex})? get _snappedRouteInfo {
    final driver = widget.driverLocation;
    if (driver == null) return null;
    if (_routePoints.length < 2) return null;

    double bestDistSq = double.infinity;
    LatLng bestPoint = _routePoints.first;
    int bestSeg = 0;

    for (var i = 0; i < _routePoints.length - 1; i++) {
      final a = _routePoints[i];
      final b = _routePoints[i + 1];
      final dx = b.longitude - a.longitude;
      final dy = b.latitude - a.latitude;
      final lenSq = dx * dx + dy * dy;
      double t = 0.0;
      if (lenSq > 1e-14) {
        t = (((driver.longitude - a.longitude) * dx) +
                ((driver.latitude - a.latitude) * dy)) /
            lenSq;
        t = t.clamp(0.0, 1.0);
      }
      final projLng = a.longitude + t * dx;
      final projLat = a.latitude + t * dy;
      final dLng = driver.longitude - projLng;
      final dLat = driver.latitude - projLat;
      final distSq = dLng * dLng + dLat * dLat;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestPoint = LatLng(projLat, projLng);
        bestSeg = i;
      }
    }

    // نثبت الدراجة مباشرة على خط المسار ما دامت ضمن 150 متراً من الطريق
    if (_haversineKm(driver, bestPoint) <= 0.15) {
      final segEnd = _routePoints[bestSeg + 1];
      final bearing = _bearingDegrees(bestPoint, segEnd);
      return (point: bestPoint, bearing: bearing, segmentIndex: bestSeg);
    }
    return null;
  }

  LatLng? get _snappedDriverLocation =>
      _snappedRouteInfo?.point ?? widget.driverLocation;

  /// المسار المتبقي أمام الدراجة (يبدأ دائماً من تحت الدراجة بالضبط حتى المطعم)
  List<LatLng> get _remainingRoutePoints {
    if (_routePoints.length < 2) return _routePoints;
    final snapped = _snappedRouteInfo;
    if (snapped == null) return _routePoints;
    return [
      snapped.point,
      ..._routePoints.sublist(snapped.segmentIndex + 1),
    ];
  }

  /// توجيه وجه السيارة تلقائياً يميناً أو يساراً مع اتجاه المسار نحو المطعم
  bool get _shouldFaceRight {
    final pts = _remainingRoutePoints;
    if (pts.length >= 2) {
      final nextIdx = pts.length > 3 ? 3 : 1;
      return pts[nextIdx].longitude > pts.first.longitude;
    }
    if (widget.driverLocation != null && widget.restaurantLocation != null) {
      return widget.restaurantLocation!.longitude >
          widget.driverLocation!.longitude;
    }
    return false;
  }

  /// حساب زاوية الاتجاه (Bearing) بالدرجات من النقطة a إلى النقطة b (0 = شمال، 90 = شرق)
  double _bearingDegrees(LatLng a, LatLng b) {
    final lat1 = a.latitude * math.pi / 180.0;
    final lat2 = b.latitude * math.pi / 180.0;
    final dLng = (b.longitude - a.longitude) * math.pi / 180.0;
    final y = math.sin(dLng) * math.cos(lat2);
    final x = math.cos(lat1) * math.sin(lat2) -
        math.sin(lat1) * math.cos(lat2) * math.cos(dLng);
    final brng = math.atan2(y, x) * 180.0 / math.pi;
    return (brng + 360.0) % 360.0;
  }

  /// إزاحة نقطة المركز قليلاً للأمام في اتجاه المسار حتى تبقى الدراجة أسفل المنتصف فوق البطاقة مثل Waze
  LatLng _offsetAhead(LatLng origin, double bearingDeg, double meters) {
    const earthR = 6378137.0;
    final brng = bearingDeg * math.pi / 180.0;
    final dLat = (meters * math.cos(brng)) / earthR;
    final dLng = (meters * math.sin(brng)) /
        (earthR * math.cos(origin.latitude * math.pi / 180.0));
    return LatLng(
      origin.latitude + dLat * 180.0 / math.pi,
      origin.longitude + dLng * 180.0 / math.pi,
    );
  }

  /// زاوية التوجيه الحالية للملاحة: تتبع اتجاه مقطع المسار الحالي بدقة لتبقى الدراجة على المسار دائماً
  double get _navigationBearing {
    final snapped = _snappedRouteInfo;
    if (snapped != null) {
      return snapped.bearing;
    }
    final gpsHeading = widget.driverHeading;
    if (gpsHeading != null && gpsHeading > 0.5 && gpsHeading <= 360) {
      return gpsHeading;
    }
    if (widget.driverLocation != null && widget.restaurantLocation != null) {
      return _bearingDegrees(widget.driverLocation!, widget.restaurantLocation!);
    }
    return 0.0;
  }

  /// وضع الملاحة مثل Waze: تقريب على الدراجة وتدوير الخريطة بحيث يكون المسار للأمام دائماً
  void _updateCameraForCurrentMode() {
    if (!_mapReady) return;
    final driver = _snappedDriverLocation ?? widget.driverLocation;
    final restaurant = widget.restaurantLocation;

    _isProgrammaticMove = true;
    try {
      if (widget.isActiveTrip && driver != null) {
        // وضع الملاحة النشطة مثل Waze: تقريب 17.5 وتدوير الخريطة مع اتجاه الحركة/المسار
        final bearing = _navigationBearing;
        // إزاحة المركز للأمام قليلاً (~55م) لتظهر الدراجة بوضوح فوق البطاقة السفلية والمسار ممتداً أمامها
        final lookAheadCenter = _offsetAhead(driver, bearing, 55);
        _mapController.moveAndRotate(lookAheadCenter, 17.5, -bearing);
        _currentZoom = 17.5;
        return;
      }

      if (driver != null && restaurant != null) {
        // عند عرض طلب وارد قبل القبول: نظهر كامل المسار والمطعم والسائق بوضوح
        final screenH = MediaQuery.of(context).size.height;
        final bottomPad = widget.bottomOverlayPadding.clamp(24.0, screenH * 0.62);
        final pts = _routePoints.length >= 2 ? _routePoints : [driver, restaurant];
        final bounds = LatLngBounds.fromPoints(pts);
        _mapController.rotate(0);
        _mapController.fitCamera(
          CameraFit.bounds(
            bounds: bounds,
            padding: EdgeInsets.fromLTRB(44, 78, 44, bottomPad + 72),
            maxZoom: 16.5,
          ),
        );
        return;
      }

      final target = driver ?? restaurant ?? _baghdadFallback;
      _mapController.moveAndRotate(target, driver != null ? 16.2 : 13.0, 0);
    } finally {
      Future.delayed(const Duration(milliseconds: 250), () {
        _isProgrammaticMove = false;
      });
    }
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
              flags: InteractiveFlag.all,
            ),
            onPositionChanged: (position, hasGesture) {
              if (hasGesture && !_isProgrammaticMove && _followNavigationMode) {
                setState(() => _followNavigationMode = false);
              }
              final z = position.zoom;
              if (z != null && (z - _currentZoom).abs() > 0.25) {
                setState(() => _currentZoom = z);
              }
            },
            onMapReady: () {
              _mapReady = true;
              if (driver != null || restaurant != null) {
                _hasCenteredOnce = driver != null;
                _updateCameraForCurrentMode();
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
            if (_remainingRoutePoints.length >= 2)
              PolylineLayer(
                polylines: [
                  Polyline(
                    points: _remainingRoutePoints,
                    strokeWidth: 7.5,
                    color: Colors.white.withValues(alpha: 0.92),
                  ),
                  Polyline(
                    points: _remainingRoutePoints,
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
                    alignment: Alignment.center,
                    rotate: widget.driverVehicleType == 'car',
                    child: _DriverVehicleMarker(
                      vehicleType: widget.driverVehicleType,
                      color: primaryColor,
                      size: _driverMarkerSize,
                      headingDeg: _navigationBearing,
                      faceRight: _shouldFaceRight,
                    ),
                  ),
                if (restaurant != null)
                  Marker(
                    point: restaurant,
                    width: 150,
                    height: 70,
                    alignment: Alignment.bottomCenter,
                    rotate: true,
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

        // زر عائم لتوسيط موقع السائق / إعادة تفعيل وضع الملاحة مثل Waze
        Positioned(
          left: 14,
          bottom: widget.bottomOverlayPadding + 14,
          child: Material(
            color: _followNavigationMode
                ? primaryColor
                : (isDark ? const Color(0xFF1E293B) : Colors.white),
            elevation: 4,
            shadowColor: Colors.black.withValues(alpha: 0.18),
            shape: const CircleBorder(),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: () {
                setState(() => _followNavigationMode = true);
                widget.onRecenterPressed?.call();
                _updateCameraForCurrentMode();
              },
              child: Padding(
                padding: const EdgeInsets.all(11),
                child: Icon(
                  widget.isActiveTrip
                      ? Icons.navigation_rounded
                      : Icons.my_location_rounded,
                  size: 22,
                  color: _followNavigationMode ? Colors.white : primaryColor,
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
  final double headingDeg;
  final bool faceRight;

  const _DriverVehicleMarker({
    required this.vehicleType,
    required this.color,
    required this.size,
    this.headingDeg = 0.0,
    this.faceRight = false,
  });

  @override
  Widget build(BuildContext context) {
    final isCar = vehicleType == 'car';
    final asset = isCar
        ? 'assets/images/vehicle_car.webp'
        : 'assets/images/map_bike_marker.webp';

    if (!isCar) {
      // أيقونة دراجة ثلاثية الأبعاد من الأعلى تدور بدقة مع اتجاه الشارع والمسار مثل Waze
      return Transform.rotate(
        angle: headingDeg * math.pi / 180.0,
        child: Image.asset(
          asset,
          width: size,
          height: size,
          fit: BoxFit.contain,
          errorBuilder: (_, __, ___) => Icon(
            Icons.two_wheeler_rounded,
            size: size * 0.7,
            color: color,
          ),
        ),
      );
    }

    return Transform.flip(
      flipX: faceRight,
      child: Image.asset(
        asset,
        width: size,
        height: size,
        fit: BoxFit.contain,
        errorBuilder: (_, __, ___) => Icon(
          Icons.directions_car_rounded,
          size: size * 0.7,
          color: color,
        ),
      ),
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
