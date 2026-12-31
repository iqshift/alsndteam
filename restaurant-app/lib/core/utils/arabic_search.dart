String normalizeArabicSearch(String value) {
  return value
      .toLowerCase()
      .replaceAll(RegExp(r'[\u064B-\u065F\u0670\u0640]'), '')
      .replaceAll(RegExp(r'[\u0622\u0623\u0625\u0671]'), 'ا')
      .replaceAll('ؤ', 'و')
      .replaceAll(RegExp(r'[\u0626\u0649]'), 'ي')
      .replaceAll('ة', 'ه')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

String correctArabicSearch(String query, Iterable<String> knownPlaces) {
  final trimmed = query.trim();
  if (trimmed.isEmpty) return trimmed;

  final vocabulary = <String, String>{};
  for (final place in knownPlaces) {
    for (final word in place.trim().split(RegExp(r'\s+'))) {
      final normalized = normalizeArabicSearch(word);
      if (normalized.length >= 3) {
        vocabulary.putIfAbsent(normalized, () => word);
      }
    }
  }

  return trimmed.split(RegExp(r'\s+')).map((word) {
    final normalized = normalizeArabicSearch(word);
    if (normalized.length < 3 || vocabulary.containsKey(normalized)) {
      return vocabulary[normalized] ?? word;
    }

    String? closest;
    var closestDistance = normalized.length;
    for (final candidate in vocabulary.keys) {
      if ((candidate.length - normalized.length).abs() > 2) continue;
      final distance = _damerauLevenshtein(normalized, candidate);
      if (distance < closestDistance) {
        closestDistance = distance;
        closest = candidate;
      }
    }

    final allowedDistance = normalized.length >= 7 ? 2 : 1;
    return closest != null && closestDistance <= allowedDistance
        ? vocabulary[closest]!
        : word;
  }).join(' ');
}

int _damerauLevenshtein(String source, String target) {
  final rows = source.runes.length + 1;
  final columns = target.runes.length + 1;
  final sourceRunes = source.runes.toList();
  final targetRunes = target.runes.toList();
  final matrix = List.generate(rows, (_) => List<int>.filled(columns, 0));

  for (var row = 0; row < rows; row++) {
    matrix[row][0] = row;
  }
  for (var column = 0; column < columns; column++) {
    matrix[0][column] = column;
  }

  for (var row = 1; row < rows; row++) {
    for (var column = 1; column < columns; column++) {
      final substitutionCost =
          sourceRunes[row - 1] == targetRunes[column - 1] ? 0 : 1;
      var distance = _minimum(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );
      if (row > 1 &&
          column > 1 &&
          sourceRunes[row - 1] == targetRunes[column - 2] &&
          sourceRunes[row - 2] == targetRunes[column - 1]) {
        final transposition = matrix[row - 2][column - 2] + 1;
        if (transposition < distance) distance = transposition;
      }
      matrix[row][column] = distance;
    }
  }
  return matrix[rows - 1][columns - 1];
}

int _minimum(int first, int second, int third) {
  var result = first < second ? first : second;
  if (third < result) result = third;
  return result;
}
