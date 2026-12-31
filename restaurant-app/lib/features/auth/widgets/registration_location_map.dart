import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:restaurant_app/core/services/location_service.dart';
import 'package:restaurant_app/core/utils/arabic_search.dart';
import 'package:url_launcher/url_launcher.dart';

class RegistrationLocationMap extends StatefulWidget {
  const RegistrationLocationMap({
    super.key,
    required this.initialCenter,
    required this.selectedLocation,
    required this.submitting,
    required this.onSelected,
    required this.onBack,
    required this.onSubmit,
    this.searchHints = const [],
    this.submitLabel = 'تأكيد الموقع وإرسال طلب التسجيل',
  });

  final LatLng initialCenter;
  final LatLng? selectedLocation;
  final bool submitting;
  final ValueChanged<LatLng> onSelected;
  final VoidCallback onBack;
  final VoidCallback onSubmit;
  final String submitLabel;
  final List<String> searchHints;

  @override
  State<RegistrationLocationMap> createState() =>
      _RegistrationLocationMapState();
}

class _RegistrationLocationMapState extends State<RegistrationLocationMap>
    with WidgetsBindingObserver {
  bool _resumeLocation = false;
  bool _permissionDialogShown = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _maybeShowLocationPermissionDialog();
    });
  }

  Future<void> _maybeShowLocationPermissionDialog() async {
    if (!mounted || _permissionDialogShown) return;
    try {
      final hasPermission = await LocationService.hasLocationPermission();
      if (!mounted) return;
      _permissionDialogShown = true;
      if (hasPermission) {
        if (widget.selectedLocation == null) {
          await _locate(requestPermission: false, skipDisclosure: true);
        }
        return;
      }
      final shouldLocate = await _showLocationDisclosureDialog();
      if (shouldLocate == true && mounted) {
        await _locate(requestPermission: true, skipDisclosure: true);
      }
    } catch (_) {
      // Ignore permission check errors in tests or unsupported platforms
    }
  }

  Future<bool?> _showLocationDisclosureDialog() {
    final primaryColor = Theme.of(context).primaryColor;
    return showDialog<bool>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22),
          ),
          contentPadding: const EdgeInsets.fromLTRB(22, 24, 22, 16),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: primaryColor.withOpacity(0.12),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.my_location_rounded,
                  color: primaryColor,
                  size: 30,
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'السماح بالوصول إلى الموقع',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF0F172A),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'سيطلب التطبيق الآن إذن الوصول إلى موقعك الجغرافي لتحديد موقع مطعمك بدقة على الخريطة وتسهيل وصول السائقين إليك.\nيرجى منحه «السماح» عند ظهور نافذة النظام.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13.5,
                  height: 1.6,
                  color: Color(0xFF475569),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(ctx).pop(true),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: const Text(
                    'متابعة وتحديد موقعي',
                    style: TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.bold,
                      fontFamily: 'Cairo',
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: TextButton(
                  onPressed: () => Navigator.of(ctx).pop(false),
                  child: const Text(
                    'تحديد الموقع يدوياً',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF64748B),
                      fontFamily: 'Cairo',
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _resumeLocation) {
      _resumeLocation = false;
      _locate(requestPermission: false);
    }
  }

  final _map = MapController();
  final _query = TextEditingController();
  final _searchClient = Dio(BaseOptions(
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 15),
    headers: {'User-Agent': 'ZoneDeliveryRestaurant/1.0 (teamsanad.com)'},
  ));
  final Map<String, List<Map<String, dynamic>>> _cache = {};
  List<Map<String, dynamic>> _results = [];
  bool _searching = false;
  bool _locating = false;
  int _selectionVersion = 0;
  String? _searchMessage;

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _searchClient.close(force: true);
    _query.dispose();
    _map.dispose();
    super.dispose();
  }

  void _select(LatLng point, {bool move = false}) {
    if (widget.submitting) return;
    _selectionVersion++;
    FocusScope.of(context).unfocus();
    setState(() {
      _results = [];
      _searchMessage = null;
    });
    widget.onSelected(point);
    if (move) _map.move(point, 16);
  }

  Future<void> _search() async {
    final typedQuery = _query.text.trim();
    if (typedQuery.length < 2 || _searching || widget.submitting) return;
    final query = correctArabicSearch(typedQuery, widget.searchHints);
    FocusScope.of(context).unfocus();
    final version = _selectionVersion;
    setState(() {
      _searching = true;
      _searchMessage = null;
      _results = [];
    });
    try {
      final cacheKey = normalizeArabicSearch(query);
      var results = _cache[cacheKey];
      if (results == null) {
        // Explicit searches only; no requests while the user is typing.
        final response = await _searchClient.get<Map<String, dynamic>>(
          const String.fromEnvironment('PLACE_SEARCH_URL',
              defaultValue: 'https://photon.komoot.io/api/'),
          queryParameters: {
            'q': query,
            'limit': 6,
            'bbox': '38.7,29.0,48.7,37.5'
          },
        );
        results = (response.data?['features'] as List? ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .where((e) {
          final coords = e['geometry']?['coordinates'];
          return coords is List &&
              coords.length >= 2 &&
              coords[0] is num &&
              coords[1] is num;
        }).toList();
        _cache[cacheKey] = results;
      }
      if (!mounted || version != _selectionVersion) return;
      setState(() {
        _results = results!;
        _searchMessage = results.isEmpty
            ? 'لم نجد نتائج. جرّب اسم منطقة أخرى أو حدد نقطة على الخريطة.'
            : null;
      });
    } catch (_) {
      if (!mounted || version != _selectionVersion) return;
      setState(() => _searchMessage =
          'تعذر البحث. تحقق من الإنترنت أو حدد موقعك على الخريطة.');
    } finally {
      if (mounted) setState(() => _searching = false);
    }
  }

  Future<void> _showLocationDeniedDialog(LocationRequestException e) async {
    final primaryColor = Theme.of(context).primaryColor;
    final action = await showDialog<String>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22),
          ),
          contentPadding: const EdgeInsets.fromLTRB(22, 24, 22, 16),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF3C7),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.location_off_rounded,
                  color: Color(0xFFD97706),
                  size: 30,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                e.serviceDisabled
                    ? 'خدمات الموقع (GPS) مغلقة'
                    : 'لم يتم السماح بالوصول للموقع',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: Color(0xFF0F172A),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 10),
              Text(
                '${e.message}\n\nيمكنك منح الصلاحية لتحديد موقع مطعمك تلقائياً، أو النقر مباشرة على الخريطة لاختيار موقعك يدوياً.',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 13.5,
                  height: 1.6,
                  color: Color(0xFF475569),
                  fontFamily: 'Cairo',
                ),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(ctx)
                      .pop(e.openSettings ? 'settings' : 'retry'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: primaryColor,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(vertical: 13),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: Text(
                    e.openSettings ? 'فتح الإعدادات وتفعيل الموقع' : 'إعادة المحاولة والسماح',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      fontFamily: 'Cairo',
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: TextButton(
                  onPressed: () => Navigator.of(ctx).pop('manual'),
                  child: const Text(
                    'سأحدد الموقع يدوياً على الخريطة',
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF64748B),
                      fontFamily: 'Cairo',
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );

    if (!mounted) return;
    if (action == 'settings') {
      _resumeLocation = true;
      try {
        final opened = await e.openRelevantSettings();
        if (!opened && mounted) {
          _resumeLocation = false;
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            duration: Duration(seconds: 3),
            persist: false,
            content: Text('افتح إعدادات الجهاز يدوياً لتعديل إذن الموقع.'),
          ));
        }
      } catch (_) {
        _resumeLocation = false;
      }
    } else if (action == 'retry') {
      await _locate(requestPermission: true, skipDisclosure: true);
    }
  }

  Future<void> _locate({
    bool requestPermission = true,
    bool skipDisclosure = false,
  }) async {
    if (_locating || widget.submitting) return;
    if (requestPermission && !skipDisclosure && !_permissionDialogShown) {
      try {
        final hasPermission = await LocationService.hasLocationPermission();
        if (!mounted) return;
        if (!hasPermission) {
          _permissionDialogShown = true;
          final shouldProceed = await _showLocationDisclosureDialog();
          if (shouldProceed != true || !mounted) return;
        }
      } catch (_) {}
    }

    final version = _selectionVersion;
    setState(() => _locating = true);
    try {
      final position = await LocationService.getCurrentPosition(
          requestPermission: requestPermission);
      if (!mounted || version != _selectionVersion) return;
      _select(LatLng(position.latitude, position.longitude), move: true);
    } on LocationRequestException catch (e) {
      if (!mounted || version != _selectionVersion) return;
      setState(() => _locating = false);
      await _showLocationDeniedDialog(e);
      return;
    } catch (_) {
      if (!mounted || version != _selectionVersion) return;
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        duration: Duration(seconds: 3),
        persist: false,
        content:
            Text('تعذر تحديد الموقع تلقائياً. يمكنك اختيار النقطة يدوياً.'),
      ));
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).primaryColor;
    final point = widget.selectedLocation;
    return Stack(children: [
      Positioned.fill(
          child: FlutterMap(
        mapController: _map,
        options: MapOptions(
          initialCenter: widget.initialCenter,
          initialZoom: widget.selectedLocation != null ? 17 : 13,
          onTap: (_, point) => _select(point),
          interactionOptions: InteractionOptions(
            flags: widget.submitting
                ? InteractiveFlag.none
                : InteractiveFlag.all & ~InteractiveFlag.rotate,
          ),
        ),
        children: [
          TileLayer(
            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            userAgentPackageName: 'com.alsnd.restaurant',
          ),
          if (point != null)
            MarkerLayer(markers: [
              Marker(
                point: point,
                width: 52,
                height: 52,
                alignment: Alignment.topCenter,
                child: Icon(Icons.location_on, color: color, size: 52),
              )
            ]),
        ],
      )),
      SafeArea(
          child: Column(children: [
        Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            child: Column(children: [
              Row(
                textDirection: TextDirection.ltr,
                children: [
                  Material(
                    color: Colors.white,
                    elevation: 3,
                    borderRadius: BorderRadius.circular(16),
                    child: SizedBox(
                      width: 52,
                      height: 56,
                      child: IconButton(
                        tooltip: 'تحديد موقعي تلقائياً',
                        onPressed:
                            _locating || widget.submitting ? null : _locate,
                        icon: _locating
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child:
                                    CircularProgressIndicator(strokeWidth: 2))
                            : Icon(Icons.my_location, color: color),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Material(
                      elevation: 3,
                      borderRadius: BorderRadius.circular(16),
                      color: Colors.white,
                      child: TextField(
                        controller: _query,
                        enabled: !widget.submitting,
                        textDirection: TextDirection.rtl,
                        textInputAction: TextInputAction.search,
                        onSubmitted: (_) => _search(),
                        decoration: InputDecoration(
                          hintText: 'ابحث عن منطقة أو شارع',
                          prefixIcon: _searching
                              ? const Padding(
                                  padding: EdgeInsets.all(16),
                                  child: SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                          strokeWidth: 2)))
                              : IconButton(
                                  tooltip: 'بحث',
                                  onPressed: _search,
                                  icon: const Icon(Icons.search)),
                          border: InputBorder.none,
                          contentPadding: const EdgeInsets.symmetric(
                              vertical: 16, horizontal: 12),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              if (_results.isNotEmpty || _searchMessage != null)
                Container(
                    margin: const EdgeInsets.only(top: 6),
                    constraints: BoxConstraints(
                        maxHeight: MediaQuery.sizeOf(context).height * 0.25),
                    decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14)),
                    child: _searchMessage != null
                        ? Padding(
                            padding: const EdgeInsets.all(14),
                            child: Text(_searchMessage!))
                        : ListView.builder(
                            padding: EdgeInsets.zero,
                            shrinkWrap: true,
                            itemCount: _results.length,
                            itemBuilder: (context, index) {
                              final result = _results[index];
                              final props = result['properties'] as Map;
                              final coords =
                                  result['geometry']['coordinates'] as List;
                              final address = [
                                props['street'],
                                props['city'],
                                props['state']
                              ]
                                  .where((e) => e != null)
                                  .map((e) => e.toString())
                                  .toSet()
                                  .join('، ');
                              return ListTile(
                                  leading:
                                      Icon(Icons.place_outlined, color: color),
                                  title: Text(
                                      (props['name'] ??
                                              props['street'] ??
                                              'موقع على الخريطة')
                                          .toString(),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis),
                                  subtitle: Text(address,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis),
                                  onTap: () => _select(
                                      LatLng((coords[1] as num).toDouble(),
                                          (coords[0] as num).toDouble()),
                                      move: true));
                            })),
            ])),
        const Spacer(),
        if (MediaQuery.viewInsetsOf(context).bottom == 0)
          Padding(
              padding: const EdgeInsets.all(12),
              child: Column(children: [
                Align(
                    alignment: Alignment.centerLeft,
                    child: Material(
                        color: Colors.white70,
                        borderRadius: BorderRadius.circular(6),
                        child: InkWell(
                          onTap: () => launchUrl(Uri.parse(
                              'https://www.openstreetmap.org/copyright')),
                          child: const Padding(
                              padding: EdgeInsets.all(5),
                              child: Text('زون دليفري • © OpenStreetMap',
                                  style: TextStyle(fontSize: 10))),
                        ))),
                const SizedBox(height: 6),
                Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: const [
                          BoxShadow(color: Colors.black12, blurRadius: 16)
                        ]),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (!kIsWeb &&
                              defaultTargetPlatform == TargetPlatform.iOS)
                            Align(
                              alignment: AlignmentDirectional.centerStart,
                              child: TextButton(
                                onPressed:
                                    widget.submitting ? null : widget.onBack,
                                child: const Text('رجوع'),
                              ),
                            ),
                          FilledButton(
                              onPressed: point == null ||
                                      widget.submitting ||
                                      _locating
                                  ? null
                                  : widget.onSubmit,
                              child: widget.submitting
                                  ? const SizedBox(
                                      width: 20,
                                      height: 20,
                                      child: CircularProgressIndicator(
                                          strokeWidth: 2))
                                  : Text(widget.submitLabel)),
                        ])),
              ])),
      ])),
    ]);
  }
}
