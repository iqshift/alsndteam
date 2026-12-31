import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pos_app/core/utils/price_formatter.dart';

void main() {
  final formatter = ThousandsSeparatorInputFormatter();

  test('formats the amount while keeping the cursor beside an inserted digit', () {
    final result = formatter.formatEditUpdate(
      const TextEditingValue(text: '1,000'),
      const TextEditingValue(
        text: '12,000',
        selection: TextSelection.collapsed(offset: 2),
      ),
    );

    expect(result.text, '12,000');
    expect(result.selection.baseOffset, 2);
    expect(PriceFormatter.parse(result.text), 12000);
  });

  test('accepts Arabic and Persian digits from the phone keyboard', () {
    final result = formatter.formatEditUpdate(
      TextEditingValue.empty,
      const TextEditingValue(
        text: '٥۰۰۰',
        selection: TextSelection.collapsed(offset: 4),
      ),
    );

    expect(result.text, '5,000');
    expect(result.selection.baseOffset, 5);
    expect(PriceFormatter.parse('٥٬۰۰۰ د.ع'), 5000);
  });
}
