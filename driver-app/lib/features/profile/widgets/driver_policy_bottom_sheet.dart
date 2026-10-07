import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:driver_app/core/services/api_service.dart';

class DriverPolicyBottomSheet extends StatefulWidget {
  final bool isTerms;
  final Color primaryColor;

  const DriverPolicyBottomSheet({
    super.key,
    required this.isTerms,
    required this.primaryColor,
  });

  static void show(BuildContext context, {required bool isTerms}) {
    final primaryColor = Theme.of(context).primaryColor;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return DriverPolicyBottomSheet(
            isTerms: isTerms, primaryColor: primaryColor);
      },
    );
  }

  @override
  State<DriverPolicyBottomSheet> createState() =>
      _DriverPolicyBottomSheetState();
}

class _DriverPolicyBottomSheetState extends State<DriverPolicyBottomSheet> {
  bool _loading = true;
  String _content = '';

  @override
  void initState() {
    super.initState();
    _fetchPolicy();
  }

  Future<void> _fetchPolicy() async {
    try {
      final apiService = context.read<ApiService>();
      final data = await apiService.getPublicSettings();
      setState(() {
        _content = widget.isTerms
            ? (data['driverTermsOfService'] ?? data['termsOfUse'] ?? '')
            : (data['driverPrivacyPolicy'] ?? data['privacyPolicy'] ?? '');
      });
    } catch (_) {}
    setState(() => _loading = false);
  }

  String _cleanHtml(String html) {
    return html
        .replaceAll(RegExp(r'<br\s*/?>'), '\n')
        .replaceAll(RegExp(r'</p>'), '\n\n')
        .replaceAll(RegExp(r'</li>'), '\n')
        .replaceAll(RegExp(r'<[^>]*>'), '')
        .replaceAll('&nbsp;', ' ')
        .replaceAll('&quot;', '"')
        .replaceAll('&amp;', '&')
        .trim();
  }

  @override
  Widget build(BuildContext context) {
    final title = widget.isTerms
        ? 'شروط وأحكام استخدام السائق'
        : 'سياسة الخصوصية للكباتن';

    return Container(
      height: MediaQuery.of(context).size.height * 0.8,
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  fontFamily: 'Cairo',
                  color: Color(0xFF0F172A),
                ),
              ),
              IconButton(
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.close_rounded),
              ),
            ],
          ),
          const Divider(),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: SelectableText(
                      _cleanHtml(_content).isEmpty
                          ? 'جاري تحميل السياسات...'
                          : _cleanHtml(_content),
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontFamily: 'Cairo',
                        height: 1.7,
                        color: Color(0xFF334155),
                      ),
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}
