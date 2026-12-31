import 'package:flutter_test/flutter_test.dart';
import 'package:restaurant_app/core/utils/arabic_search.dart';

void main() {
  test('normalizes common Arabic letter variants', () {
    expect(normalizeArabicSearch('ألدَّورة'), 'الدوره');
    expect(normalizeArabicSearch('الدوره'), 'الدوره');
  });

  test('corrects a transposed letter using known place names', () {
    expect(correctArabicSearch('الدروة', ['الدورة']), 'الدورة');
    expect(correctArabicSearch('شارع الدروة', ['الدورة']), 'شارع الدورة');
  });

  test('does not replace unrelated words', () {
    expect(correctArabicSearch('المنصور', ['الدورة']), 'المنصور');
  });
}
