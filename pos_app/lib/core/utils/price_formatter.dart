import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

class PriceFormatter {
  static final NumberFormat _formatter = NumberFormat('#,###', 'en_US');

  /// Formats a number or numeric string with thousands separator (e.g., 15000 -> "15,000")
  static String format(dynamic price) {
    if (price == null) return '0';
    final num? value = (price is num) ? price : num.tryParse(price.toString());
    if (value == null) return '0';
    return _formatter.format(value.toInt());
  }

  /// Formats a price with currency symbol "د.ع" (e.g., 15000 -> "15,000 د.ع")
  static String formatWithCurrency(dynamic price) {
    return '${format(price)} د.ع';
  }

  /// Parses a formatted price string containing commas into a double
  static double parse(String formattedText) {
    final cleanText = formattedText
        .replaceAll(RegExp(r'[^0-9٠-٩۰-۹]'), '')
        .split('')
        .map(_latinDigit)
        .join();
    return double.tryParse(cleanText) ?? 0.0;
  }

  static String _latinDigit(String digit) {
    final code = digit.codeUnitAt(0);
    if (code >= 0x0660 && code <= 0x0669) {
      return String.fromCharCode(code - 0x0660 + 0x30);
    }
    if (code >= 0x06F0 && code <= 0x06F9) {
      return String.fromCharCode(code - 0x06F0 + 0x30);
    }
    return digit;
  }
}

class ThousandsSeparatorInputFormatter extends TextInputFormatter {
  final NumberFormat _formatter = NumberFormat('#,###', 'en_US');

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    if (newValue.text.isEmpty) {
      return newValue.copyWith(text: '');
    }

    final selectionEnd = newValue.selection.baseOffset
        .clamp(0, newValue.text.length)
        .toInt();
    final digitsBeforeCursor = newValue.text
        .substring(0, selectionEnd)
        .replaceAll(RegExp(r'[^0-9٠-٩۰-۹]'), '')
        .length;
    final String digitsOnly = newValue.text
        .replaceAll(RegExp(r'[^0-9٠-٩۰-۹]'), '')
        .split('')
        .map(PriceFormatter._latinDigit)
        .join();
    if (digitsOnly.isEmpty) {
      return newValue.copyWith(text: '');
    }

    final int? number = int.tryParse(digitsOnly);
    if (number == null) {
      return oldValue;
    }

    final String formatted = _formatter.format(number);

    int selectionIndex = 0;
    int seenDigits = 0;
    while (selectionIndex < formatted.length &&
        seenDigits < digitsBeforeCursor) {
      if (formatted[selectionIndex] != ',') seenDigits++;
      selectionIndex++;
    }

    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: selectionIndex),
    );
  }
}
