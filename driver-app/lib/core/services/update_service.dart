import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:open_file/open_file.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:driver_app/core/config/constants.dart';

class UpdateService {
  static final Dio _dio = Dio();

  /// مقارنة نسختين بصيغة X.Y.Z
  static int compareVersions(String v1, String v2) {
    final a = v1.split('.').map(int.parse).toList();
    final b = v2.split('.').map(int.parse).toList();
    for (int i = 0; i < 3; i++) {
      final ai = i < a.length ? a[i] : 0;
      final bi = i < b.length ? b[i] : 0;
      if (ai < bi) return -1;
      if (ai > bi) return 1;
    }
    return 0;
  }

  /// جلب بيانات النسخة من السيرفر
  static Future<Map<String, dynamic>?> checkUpdate() async {
    try {
      final response = await _dio
          .get('${AppConstants.baseUrl}/app-version/driver')
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        return Map<String, dynamic>.from(response.data);
      }
    } catch (_) {}
    return null;
  }

  /// التحقق من وجود تحديث ثم عرض نافذة التحديث إذا لزم
  static Future<void> checkAndPromptUpdate(BuildContext context, {bool hasActiveOrder = false}) async {
    // إذا كان السائق لديه طلب قيد التوصيل، نتخطي الفحص فوراً حتى ينهي الطلب
    if (hasActiveOrder) return;

    while (true) {
      final data = await checkUpdate();
      
      // إذا انقطع الإنترنت أو توقف السيرفر وكان التحديث إجبارياً
      if (data == null) {
        if (!context.mounted) return;
        
        // عرض نافذة تفيد بفشل الاتصال وتجبر السائق على إعادة المحاولة
        final retry = await showDialog<bool>(
          context: context,
          barrierDismissible: false,
          builder: (ctx) => WillPopScope(
            onWillPop: () async => false,
            child: AlertDialog(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
              title: const Row(
                children: [
                  Icon(Icons.wifi_off_rounded, color: Color(0xFFEF4444)),
                  SizedBox(width: 10),
                  Text('خطأ في الاتصال', style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold, fontSize: 18)),
                ],
              ),
              content: const Text(
                'يتطلب التطبيق اتصالاً نشطاً بالإنترنت للتحقق من النسخة وتحديثات النظام الأساسية للاستمرار.',
                style: TextStyle(fontFamily: 'Cairo', fontSize: 14),
              ),
              actions: [
                ElevatedButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFFD81B60),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  child: const Text('إعادة المحاولة', style: TextStyle(fontFamily: 'Cairo', color: Colors.white)),
                ),
              ],
            ),
          ),
        );
        
        if (retry != true) return;
        continue; // إعادة المحاولة مجدداً
      }

      final minRequired = data['minRequiredVersion']?.toString() ?? '1.0.0';
      final current = AppConstants.currentAppVersion;
      final downloadUrl = data['downloadUrl']?.toString() ??
          AppConstants.apkDownloadUrl;
      final message = data['updateMessage']?.toString() ??
          'يرجى تحديث التطبيق للاستمرار في العمل';
      final forceUpdate = data['forceUpdate'] == true;

      final needsUpdate = compareVersions(current, minRequired) < 0;
      if (!needsUpdate) return; // لا يتطلب تحديثاً، يمكنه الاستمرار

      if (!context.mounted) return;

      await showDialog(
        context: context,
        barrierDismissible: !forceUpdate,
        builder: (ctx) => _UpdateDialog(
          downloadUrl: downloadUrl,
          message: message,
          forceUpdate: forceUpdate,
        ),
      );
      
      // إذا كان التحديث إجبارياً، لا نخرج من الحلقة التكرارية حتى يقوم بالتثبيت أو إغلاق التطبيق
      if (forceUpdate) {
        await Future.delayed(const Duration(seconds: 1));
        continue;
      }
      break;
    }
  }
}

class _UpdateDialog extends StatefulWidget {
  final String downloadUrl;
  final String message;
  final bool forceUpdate;

  const _UpdateDialog({
    required this.downloadUrl,
    required this.message,
    required this.forceUpdate,
  });

  @override
  State<_UpdateDialog> createState() => _UpdateDialogState();
}

class _UpdateDialogState extends State<_UpdateDialog> {
  bool _downloading = false;
  double _progress = 0.0;
  String _statusText = '';
  String? _error;

  Future<void> _startDownloadAndInstall() async {
    setState(() {
      _downloading = true;
      _statusText = 'جاري التحضير...';
      _error = null;
    });

    try {
      // ─── طلب صلاحية التخزين والتثبيت ───
      if (Platform.isAndroid) {
        final storageStatus = await Permission.storage.request();
        if (!storageStatus.isGranted) {
          // Android 13+ لا يحتاج READ_EXTERNAL_STORAGE
          // نتابع المحاولة
        }

        // طلب صلاحية تثبيت التطبيقات غير الرسمية (Android 8+)
        if (!await Permission.requestInstallPackages.isGranted) {
          await Permission.requestInstallPackages.request();
        }
      }

      // ─── تحديد مسار الحفظ ───
      final dir = await getTemporaryDirectory();
      final savePath = '${dir.path}/driver_update.apk';

      setState(() => _statusText = 'جاري التنزيل...');

      // ─── تنزيل APK ───
      await Dio().download(
        widget.downloadUrl,
        savePath,
        onReceiveProgress: (received, total) {
          if (total > 0) {
            setState(() {
              _progress = received / total;
              final pct = (_progress * 100).toStringAsFixed(0);
              final mb = (received / 1024 / 1024).toStringAsFixed(1);
              final totalMb = (total / 1024 / 1024).toStringAsFixed(1);
              _statusText = 'جاري التنزيل... $mb/$totalMb ميغابايت ($pct%)';
            });
          }
        },
        options: Options(receiveTimeout: const Duration(minutes: 10)),
      );

      setState(() => _statusText = 'اكتمل التنزيل، جاري فتح التثبيت...');
      await Future.delayed(const Duration(milliseconds: 500));

      // ─── فتح نافذة التثبيت الرسمية من Android ───
      final result = await OpenFile.open(savePath);
      if (result.type != ResultType.done) {
        setState(() {
          _error = 'فشل فتح ملف التثبيت: ${result.message}';
          _downloading = false;
        });
      }
    } catch (e) {
      setState(() {
        _error = 'فشل التنزيل، يرجى المحاولة مرة أخرى.\n$e';
        _downloading = false;
        _progress = 0;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: () async => !widget.forceUpdate,
      child: Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // ─── أيقونة وعنوان ───
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: const Color(0xFFD81B60).withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.system_update_rounded,
                  color: Color(0xFFD81B60),
                  size: 34,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                widget.forceUpdate ? 'تحديث إجباري مطلوب' : 'تحديث جديد متاح',
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 10),
              Text(
                widget.message,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 13,
                  color: Color(0xFF64748B),
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),

              // ─── شريط التقدم ───
              if (_downloading) ...[
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: LinearProgressIndicator(
                    value: _progress > 0 ? _progress : null,
                    minHeight: 10,
                    backgroundColor: const Color(0xFFE2E8F0),
                    color: const Color(0xFFD81B60),
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  _statusText,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12,
                    color: Color(0xFF64748B),
                  ),
                  textAlign: TextAlign.center,
                ),
              ],

              // ─── رسالة خطأ ───
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(
                  _error!,
                  style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 12,
                    color: Color(0xFFEF4444),
                  ),
                  textAlign: TextAlign.center,
                ),
              ],

              const SizedBox(height: 20),

              // ─── أزرار ───
              if (!_downloading) ...[
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _startDownloadAndInstall,
                    icon: const Icon(Icons.download_rounded),
                    label: const Text(
                      'تنزيل وتثبيت التحديث',
                      style: TextStyle(fontFamily: 'Cairo', fontSize: 14),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFD81B60),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
                if (!widget.forceUpdate) ...[
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: const Text(
                      'لاحقاً',
                      style: TextStyle(fontFamily: 'Cairo', color: Color(0xFF64748B)),
                    ),
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }
}
