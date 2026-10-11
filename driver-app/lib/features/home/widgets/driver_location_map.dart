import 'dart:async';

import 'package:driver_app/core/services/location_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_map_vector_tiles/flutter_map_vector_tiles.dart' as vt;
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

class DriverLocationMap extends StatefulWidget {
  final LocationService locationService;
  final VoidCallback onLocationUnavailable;
  final bool visible;

  const DriverLocationMap({
    super.key,
    required this.locationService,
    required this.onLocationUnavailable,
    required this.visible,
  });

  @override
  State<DriverLocationMap> createState() => _DriverLocationMapState();
}

class _DriverLocationMapState extends State<DriverLocationMap> {
  final MapController _mapController = MapController();
  StreamSubscription<Position>? _locationSubscription;
  Timer? _refreshTimer;
  LatLng? _position;
  bool _requestingPosition = false;
  bool _mapReady = false;
  vt.Style? _lightStyle;
  vt.Style? _darkStyle;
  vt.TileProviders? _lightProviders;
  vt.TileProviders? _darkProviders;
  bool _lightTilesFailed = false;
  bool _darkTilesFailed = false;

  @override
  void initState() {
    super.initState();
    unawaited(_loadStyle(isDark: false));
    unawaited(_loadStyle(isDark: true));
    _locationSubscription = widget.locationService.onLocationUpdate.listen(
      _updatePosition,
      onError: (Object _) => _refreshPosition(),
    );
    WidgetsBinding.instance.addPostFrameCallback((_) => _refreshPosition());
    _refreshTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (widget.visible && !widget.locationService.isTracking) {
        _refreshPosition();
      }
    });
  }

  @override
  void didUpdateWidget(covariant DriverLocationMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.visible && !oldWidget.visible) _refreshPosition();
  }

  void _updatePosition(Position position) {
    if (!mounted) return;
    final next = LatLng(position.latitude, position.longitude);
    setState(() => _position = next);
    if (_mapReady) _mapController.move(next, _mapController.camera.zoom);
  }

  Future<void> _loadStyle({required bool isDark}) async {
    try {
      final style = await vt.StyleReader(
        uri: isDark
            ? 'asset://assets/maps/driver_dark.json'
            : 'asset://assets/maps/driver_positron.json',
      ).read();
      if (style.providers['openmaptiles'] == null) {
        style.dispose();
        return;
      }
      if (!mounted) {
        style.dispose();
        return;
      }
      setState(() {
        final providers = vt.TileProviders({
          'openmaptiles': _FallbackAwareTileProvider(
            style.providers['openmaptiles']!,
            () => _useRasterFallback(isDark: isDark),
          ),
        });
        if (isDark) {
          _darkStyle = style;
          _darkProviders = providers;
        } else {
          _lightStyle = style;
          _lightProviders = providers;
        }
      });
    } catch (_) {
      // Keep the OpenStreetMap raster layer when the vector source is down.
    }
  }

  void _useRasterFallback({required bool isDark}) {
    if (!mounted) return;
    if (isDark ? _darkTilesFailed : _lightTilesFailed) return;
    setState(() {
      if (isDark) {
        _darkTilesFailed = true;
      } else {
        _lightTilesFailed = true;
      }
    });
  }

  Future<void> _refreshPosition() async {
    if (!mounted || !widget.visible || _requestingPosition) return;
    _requestingPosition = true;
    try {
      final position = await widget.locationService.getCurrentPosition();
      if (position != null) {
        _updatePosition(position);
      } else if (mounted) {
        widget.onLocationUnavailable();
      }
    } catch (_) {
      if (mounted) widget.onLocationUnavailable();
    } finally {
      _requestingPosition = false;
    }
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _locationSubscription?.cancel();
    _mapController.dispose();
    _lightStyle?.dispose();
    _darkStyle?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final position = _position;
    final accent = Theme.of(context).primaryColor;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final style = isDark ? _darkStyle : _lightStyle;
    final providers = isDark ? _darkProviders : _lightProviders;
    final useVector = style != null &&
        providers != null &&
        !(isDark ? _darkTilesFailed : _lightTilesFailed);
    return position == null
        ? ColoredBox(
            color: Theme.of(context).cardColor,
            child: const Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  CircularProgressIndicator(),
                  SizedBox(height: 12),
                  Text('جارٍ تحديد موقعك'),
                ],
              ),
            ),
          )
        : Stack(
            children: [
              FlutterMap(
                mapController: _mapController,
                options: MapOptions(
                  initialCenter: position,
                  initialZoom: 15,
                  onMapReady: () => _mapReady = true,
                ),
                children: [
                  if (useVector)
                    vt.VectorTileLayer(
                      key: ValueKey(isDark),
                      theme: style.theme,
                      tileProviders: providers,
                      rasterSources: style.rasterSources,
                      sprites: style.sprites,
                    )
                  else
                    TileLayer(
                      urlTemplate:
                          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'com.teamsanad.driver',
                    ),
                  MarkerLayer(
                    markers: [
                      Marker(
                        point: position,
                        width: 50,
                        height: 50,
                        child: Container(
                          decoration: BoxDecoration(
                            color: accent.withValues(alpha: 0.2),
                            shape: BoxShape.circle,
                          ),
                          alignment: Alignment.center,
                          child: Container(
                            width: 22,
                            height: 22,
                            decoration: BoxDecoration(
                              color: accent,
                              shape: BoxShape.circle,
                              border: Border.all(color: Colors.white, width: 3),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              Positioned(
                top: MediaQuery.paddingOf(context).top + kToolbarHeight + 16,
                left: 6,
                child: Material(
                  color: Colors.white.withValues(alpha: 0.9),
                  borderRadius: BorderRadius.circular(5),
                  child: InkWell(
                    onTap: () => launchUrl(
                        Uri.parse('https://www.openstreetmap.org/copyright')),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 5, vertical: 2),
                      child: Text(
                        useVector
                            ? '© OpenStreetMap · OpenMapTiles · OpenFreeMap · Stamen'
                            : '© OpenStreetMap contributors',
                        textDirection: TextDirection.ltr,
                        style: const TextStyle(
                          color: Colors.black87,
                          fontSize: 9,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                top: MediaQuery.paddingOf(context).top + kToolbarHeight + 12,
                right: 12,
                child: Material(
                  color: Theme.of(context).cardColor,
                  borderRadius: BorderRadius.circular(12),
                  child: IconButton(
                    tooltip: 'العودة إلى موقعي',
                    onPressed: () {
                      _mapController.move(position, 15);
                      _refreshPosition();
                    },
                    icon: Icon(Icons.my_location_rounded, color: accent),
                  ),
                ),
              ),
            ],
          );
  }
}

class _FallbackAwareTileProvider extends vt.VectorTileProvider {
  final vt.VectorTileProvider delegate;
  final VoidCallback onUnavailable;
  int _consecutiveErrors = 0;

  _FallbackAwareTileProvider(this.delegate, this.onUnavailable);

  @override
  int get maximumZoom => delegate.maximumZoom;

  @override
  int get minimumZoom => delegate.minimumZoom;

  @override
  String get cacheKey => delegate.cacheKey;

  @override
  bool get cacheBytesToDisk => delegate.cacheBytesToDisk;

  @override
  Future<vt.TileResponse> load(
    vt.TileKey tile, {
    vt.CancellationToken? cancellation,
  }) async {
    final response = await delegate.load(tile, cancellation: cancellation);
    if (response is vt.TileResponseError) {
      _consecutiveErrors++;
      if (_consecutiveErrors >= 3) onUnavailable();
    } else if (response is vt.TileResponseData) {
      _consecutiveErrors = 0;
    }
    return response;
  }
}
