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
    final cleanText = formattedText.replaceAll(',', '').trim();
    return double.tryParse(cleanText) ?? 0.0;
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

    final String digitsOnly = newValue.text.replaceAll(RegExp(r'[^\d]'), '');
    if (digitsOnly.isEmpty) {
      return newValue.copyWith(text: '');
    }

    final int? number = int.tryParse(digitsOnly);
    if (number == null) {
      return oldValue;
    }

    final String formatted = _formatter.format(number);

    int selectionIndex = formatted.length -
        (newValue.text.length - newValue.selection.baseOffset);
    if (selectionIndex < 0) {
      selectionIndex = 0;
    } else if (selectionIndex > formatted.length) {
      selectionIndex = formatted.length;
    }

    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: selectionIndex),
    );
  }
}
