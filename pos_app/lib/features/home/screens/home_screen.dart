import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/rendering.dart';
import 'dart:ui' as ui;
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:intl/intl.dart';
import 'package:pos_app/core/utils/price_formatter.dart';
import 'package:pos_app/core/services/api_service.dart';
import 'package:pos_app/features/auth/bloc/auth_bloc.dart';
import 'package:pos_app/features/auth/screens/login_screen.dart';
import 'package:pos_app/features/home/bloc/code_bloc.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:image/image.dart' as img;
import 'package:pos_app/core/services/print_service.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _amountController = TextEditingController();
  final List<double> _quickAmounts = [2000, 5000, 10000, 15000, 25000];

  final GlobalKey _boundaryKey = GlobalKey();
  Map<String, dynamic>? _printingCodeData;
  String? _printingEmployeeName;
  int _selectedPage = 0;
  bool _isPrinting = false;
  bool _isCheckingReprint = false;

  @override
  void initState() {
    super.initState();
    context.read<CodeBloc>().add(CodeLoadTodayRequested());
    _amountController.addListener(_onAmountChanged);
  }

  void _onAmountChanged() {
    setState(() {});
  }

  @override
  void dispose() {
    _amountController.removeListener(_onAmountChanged);
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _captureAndPrint(
    Map<String, dynamic> codeData,
    String employeeName,
  ) async {
    if (_isPrinting) return;
    _isPrinting = true;
    try {
      // 1. عرض ويدجت الإيصال في الخلفية
      setState(() {
        _printingCodeData = codeData;
        _printingEmployeeName = employeeName;
      });

      // 2. الانتظار حتى يرسم محرك فلاتر الواجهة بالكامل
      await Future.delayed(const Duration(milliseconds: 100));

      // 3. التقاط الـ RepaintBoundary كـ Image
      final RenderRepaintBoundary? boundary =
          _boundaryKey.currentContext?.findRenderObject()
              as RenderRepaintBoundary?;
      if (boundary == null) return;

      final ui.Image uiImage = await boundary.toImage(pixelRatio: 1.5);
      final ByteData? byteData = await uiImage.toByteData(
        format: ui.ImageByteFormat.rawRgba,
      );
      if (byteData == null) return;

      final rawBytes = byteData.buffer.asUint8List();
      final image = img.Image.fromBytes(
        width: uiImage.width,
        height: uiImage.height,
        bytes: rawBytes.buffer,
        format: img.Format.uint8,
        numChannels: 4,
      );

      // 4. إرسال الصورة الجاهزة للطابعة مباشرة
      await PrintService.printImage(image);
    } catch (e) {
      if (kDebugMode) {
        debugPrint('Capture and print error: $e');
      }
    } finally {
      // 5. إخفاء ويدجت الإيصال
      if (mounted) {
        setState(() {
          _printingCodeData = null;
          _printingEmployeeName = null;
          _isPrinting = false;
        });
      } else {
        _isPrinting = false;
      }
    }
  }

  Future<void> _reprintCode(
    Map<String, dynamic> code,
    String employeeName,
  ) async {
    if (_isPrinting || _isCheckingReprint) return;
    final codeId = code['id']?.toString();
    if (codeId == null || codeId.isEmpty) return;

    setState(() => _isCheckingReprint = true);
    try {
      final latestCodes = await context.read<ApiService>().getMyCodesToday();
      if (!mounted) return;
      final matches = latestCodes.where(
        (item) => item['id']?.toString() == codeId,
      );
      if (matches.isEmpty || matches.first['isUsed'] != false) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('هذا الكود مستخدم أو لم يعد متاحاً للطباعة'),
          ),
        );
        context.read<CodeBloc>().add(CodeLoadTodayRequested());
        return;
      }

      await _captureAndPrint(matches.first, employeeName);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تعذر التحقق من حالة الكود. حاول مجدداً')),
      );
    } finally {
      if (mounted) setState(() => _isCheckingReprint = false);
    }
  }

  void _submitCodeCreation() {
    final amountText = _amountController.text.trim();
    final value = PriceFormatter.parse(amountText);
    if (value < 1000) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text(
            'أقل قيمة للبطاقة هي 1,000 د.ع',
            textAlign: TextAlign.center,
            style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.bold),
          ),
          backgroundColor: Theme.of(context).colorScheme.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    context.read<CodeBloc>().add(CodeCreateRequested(value: value));
  }

  @override
  Widget build(BuildContext context) {
    final authState = context.watch<AuthBloc>().state;
    String employeeName = 'الموظف';
    if (authState is AuthAuthenticated) {
      employeeName = authState.user['name'] ?? 'الموظف';
    }

    return Scaffold(
      appBar: AppBar(
        leadingWidth: 190,
        leading: Padding(
          padding: const EdgeInsetsDirectional.only(start: 12),
          child: Row(
            children: [
              const CircleAvatar(
                radius: 18,
                backgroundColor: Color(0xFFE4F5F4),
                child: Icon(
                  Icons.person_rounded,
                  size: 20,
                  color: Color(0xFF00A6A6),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'وكيل الشحن',
                      style: TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 10,
                        color: Color(0xFF64748B),
                      ),
                    ),
                    Text(
                      employeeName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: 'Cairo',
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F766E),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout_rounded, color: Color(0xFFEF4444)),
            onPressed: () {
              context.read<AuthBloc>().add(AuthLogoutRequested());
            },
          ),
        ],
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: Color(0xFFE4F0EF))),
        ),
        child: NavigationBarTheme(
          data: NavigationBarThemeData(
            indicatorColor: const Color(0xFFE1F5F3),
            iconTheme: WidgetStateProperty.resolveWith((states) {
              final selected = states.contains(WidgetState.selected);
              return IconThemeData(
                color: selected
                    ? const Color(0xFF008F90)
                    : const Color(0xFF64748B),
                size: 24,
              );
            }),
            labelTextStyle: WidgetStateProperty.resolveWith((states) {
              final selected = states.contains(WidgetState.selected);
              return TextStyle(
                fontFamily: 'Cairo',
                fontSize: 12,
                fontWeight: selected ? FontWeight.bold : FontWeight.w600,
                color: selected
                    ? const Color(0xFF008F90)
                    : const Color(0xFF64748B),
              );
            }),
          ),
          child: NavigationBar(
            height: 74,
            backgroundColor: Colors.white,
            elevation: 0,
            selectedIndex: _selectedPage,
            onDestinationSelected: (index) =>
                setState(() => _selectedPage = index),
            destinations: const [
              NavigationDestination(
                icon: Icon(Icons.home_outlined),
                selectedIcon: Icon(Icons.home_rounded),
                label: 'الرئيسية',
              ),
              NavigationDestination(
                icon: Icon(Icons.account_balance_wallet_outlined),
                selectedIcon: Icon(Icons.account_balance_wallet_rounded),
                label: 'المحفظة',
              ),
              NavigationDestination(
                icon: Icon(Icons.bar_chart_outlined),
                selectedIcon: Icon(Icons.bar_chart_rounded),
                label: 'التقارير',
              ),
            ],
          ),
        ),
      ),
      body: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthUnauthenticated) {
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const LoginScreen()),
              (route) => false,
            );
          }
        },
        child: Stack(
          children: [
            BlocListener<CodeBloc, CodeState>(
              listener: (context, state) {
                if (state is CodeCreateSuccess) {
                  _amountController.clear();
                  _captureAndPrint(state.code, employeeName);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'تم إنشاء وطباعة البطاقة بنجاح',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      backgroundColor: Color(0xFF10B981),
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                  context.read<CodeBloc>().add(CodeLoadTodayRequested());
                } else if (state is CodeFailure) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(
                        state.message,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontFamily: 'Cairo',
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      backgroundColor: Theme.of(context).colorScheme.error,
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                }
              },
              child: _selectedPage == 0
                  ? ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        // كارت توليد الكود
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Text(
                                  'قيمة البطاقة (د.ع)',
                                  style: TextStyle(
                                    fontFamily: 'Cairo',
                                    fontWeight: FontWeight.bold,
                                    fontSize: 14,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: _amountController,
                                  keyboardType: TextInputType.number,
                                  textInputAction: TextInputAction.done,
                                  textDirection: ui.TextDirection.ltr,
                                  textAlign: TextAlign.right,
                                  inputFormatters: [
                                    ThousandsSeparatorInputFormatter(),
                                  ],
                                  style: const TextStyle(
                                    fontFamily: 'Cairo',
                                    fontSize: 18,
                                    fontWeight: FontWeight.w700,
                                  ),
                                  decoration: const InputDecoration(
                                    hintText: 'أدخل المبلغ، مثال: 5,000',
                                    hintStyle: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 14,
                                      fontWeight: FontWeight.normal,
                                      color: Color(0xFF94A3B8),
                                    ),
                                    suffixText: 'د.ع',
                                    suffixStyle: TextStyle(
                                      fontFamily: 'Cairo',
                                      fontSize: 14,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF64748B),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                // المبالغ السريعة
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: _quickAmounts.map((amt) {
                                    final label = NumberFormat.decimalPattern()
                                        .format(amt);
                                    final isSelected =
                                        PriceFormatter.parse(
                                          _amountController.text,
                                        ) ==
                                        amt;
                                    return ActionChip(
                                      label: Text('$label د.ع'),
                                      backgroundColor: isSelected
                                          ? Theme.of(context).primaryColor
                                          : null,
                                      labelStyle: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                        color: isSelected
                                            ? Colors.white
                                            : Colors.black87,
                                      ),
                                      onPressed: () {
                                        setState(() {
                                          _amountController.text =
                                              PriceFormatter.format(amt);
                                        });
                                      },
                                    );
                                  }).toList(),
                                ),
                                const SizedBox(height: 20),
                                BlocBuilder<CodeBloc, CodeState>(
                                  builder: (context, state) {
                                    final isLoading = state is CodeLoading;
                                    return ElevatedButton.icon(
                                      onPressed: isLoading
                                          ? null
                                          : _submitCodeCreation,
                                      icon: const Icon(Icons.print_rounded),
                                      label: isLoading
                                          ? const SizedBox(
                                              height: 20,
                                              width: 20,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                                valueColor:
                                                    AlwaysStoppedAnimation<
                                                      Color
                                                    >(Colors.white),
                                              ),
                                            )
                                          : const Text('إنشاء وطباعة البطاقة'),
                                      style: ElevatedButton.styleFrom(
                                        minimumSize: const Size.fromHeight(56),
                                      ),
                                    );
                                  },
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 20),

                        // الأكواد المنشأة اليوم
                        const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 4),
                          child: Text(
                            'البطاقات المنشأة اليوم',
                            style: TextStyle(
                              fontFamily: 'Cairo',
                              fontWeight: FontWeight.bold,
                              fontSize: 15,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),

                        BlocBuilder<CodeBloc, CodeState>(
                          builder: (context, state) {
                            if (state is CodeLoading &&
                                state is! CodeLoadSuccess) {
                              return const Center(
                                child: Padding(
                                  padding: EdgeInsets.all(20.0),
                                  child: CircularProgressIndicator(),
                                ),
                              );
                            }

                            List<Map<String, dynamic>> codes = [];
                            if (state is CodeLoadSuccess) {
                              codes = state.codes;
                            }

                            if (codes.isEmpty) {
                              return const Center(
                                child: Padding(
                                  padding: EdgeInsets.all(20.0),
                                  child: Text(
                                    'لم تقم بإنشاء أي بطاقات اليوم بعد',
                                    style: TextStyle(
                                      fontFamily: 'Cairo',
                                      color: Colors.grey,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                              );
                            }

                            return ListView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: codes.length,
                              itemBuilder: (context, index) {
                                final code = codes[index];
                                final formattedVal =
                                    NumberFormat.decimalPattern().format(
                                      double.tryParse(
                                            code['value'].toString(),
                                          ) ??
                                          0,
                                    );
                                final timeStr = DateFormat('hh:mm a').format(
                                  DateTime.tryParse(
                                        code['createdAt'].toString(),
                                      ) ??
                                      DateTime.now(),
                                );

                                final isUnused = code['isUsed'] == false;
                                return Card(
                                  margin: const EdgeInsets.symmetric(
                                    vertical: 4,
                                  ),
                                  child: ListTile(
                                    leading: CircleAvatar(
                                      backgroundColor: Theme.of(context)
                                          .colorScheme
                                          .secondary
                                          .withValues(alpha: 0.1),
                                      child: Icon(
                                        Icons.qr_code_rounded,
                                        color: Theme.of(
                                          context,
                                        ).colorScheme.secondary,
                                      ),
                                    ),
                                    title: Text(
                                      code['code'].toString(),
                                      style: const TextStyle(
                                        fontFamily: 'monospace',
                                        fontWeight: FontWeight.bold,
                                        letterSpacing: 2.0,
                                      ),
                                    ),
                                    subtitle: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'الوقت: $timeStr',
                                          style: const TextStyle(
                                            fontSize: 11,
                                            color: Colors.grey,
                                          ),
                                        ),
                                        if (isUnused)
                                          TextButton.icon(
                                            onPressed:
                                                _isPrinting ||
                                                    _isCheckingReprint
                                                ? null
                                                : () => _reprintCode(
                                                    code,
                                                    employeeName,
                                                  ),
                                            icon: const Icon(
                                              Icons.print_rounded,
                                              size: 16,
                                            ),
                                            label: const Text('إعادة الطباعة'),
                                          ),
                                      ],
                                    ),
                                    trailing: Text(
                                      '$formattedVal د.ع',
                                      style: TextStyle(
                                        fontFamily: 'Cairo',
                                        fontWeight: FontWeight.bold,
                                        color: Theme.of(context).primaryColor,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            );
                          },
                        ),
                      ],
                    )
                  : const Center(
                      child: Text(
                        'قريباً',
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 20,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
            ),
            if (_printingCodeData != null)
              Positioned(
                left: -9999,
                top: 0,
                child: RepaintBoundary(
                  key: _boundaryKey,
                  child: _buildReceiptWidget(
                    _printingCodeData!,
                    _printingEmployeeName ?? '',
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildReceiptWidget(
    Map<String, dynamic> codeData,
    String employeeName,
  ) {
    final formattedValue = NumberFormat.decimalPattern().format(
      double.tryParse(codeData['value'].toString()) ?? 0,
    );
    final dateStr = DateFormat('yyyy-MM-dd HH:mm:ss').format(
      DateTime.tryParse(codeData['createdAt'].toString()) ?? DateTime.now(),
    );

    return Container(
      width:
          256, // 256px wide, which at pixelRatio: 1.5 yields exactly 384px (58mm native printer width)
      color: Colors.white,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          const Text(
            'إيصال شحن رصيد',
            style: TextStyle(
              fontFamily: 'Cairo',
              fontWeight: FontWeight.bold,
              fontSize: 18,
              color: Colors.black,
            ),
          ),
          const SizedBox(height: 2),
          const Text(
            'منصة التوصيل السريع',
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 13,
              color: Colors.black,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            '- - - - - - - - - - - - - - - - - - - - -',
            style: TextStyle(fontSize: 12, color: Colors.black),
          ),
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'الموظف:',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 12,
                  color: Colors.black,
                ),
              ),
              Text(
                employeeName,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                  color: Colors.black,
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'التاريخ:',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 12,
                  color: Colors.black,
                ),
              ),
              Text(
                dateStr,
                style: const TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 11,
                  color: Colors.black,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Text(
            '- - - - - - - - - - - - - - - - - - - - -',
            style: TextStyle(fontSize: 12, color: Colors.black),
          ),
          const SizedBox(height: 6),
          const Text(
            'كود الشحن:',
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12,
              color: Colors.black,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            codeData['code'].toString(),
            style: const TextStyle(
              fontFamily: 'monospace',
              fontSize: 16,
              fontWeight: FontWeight.bold,
              letterSpacing: 1.5,
              color: Colors.black,
            ),
          ),
          const SizedBox(height: 10),
          QrImageView(
            data: codeData['code'].toString(),
            version: QrVersions.auto,
            size: 130.0,
            gapless: false,
          ),
          const SizedBox(height: 10),
          Text(
            '$formattedValue د.ع',
            style: const TextStyle(
              fontFamily: 'Cairo',
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: Colors.black,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            '- - - - - - - - - - - - - - - - - - - - -',
            style: TextStyle(fontSize: 12, color: Colors.black),
          ),
          const SizedBox(height: 6),
          const Text(
            'شكراً لاستخدامكم خدماتنا!',
            style: TextStyle(
              fontFamily: 'Cairo',
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: Colors.black,
            ),
          ),
        ],
      ),
    );
  }
}
