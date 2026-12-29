class AppConstants {
  static const String domain = String.fromEnvironment(
    'API_DOMAIN',
    defaultValue: 'teamsanad.com',
  );

  static const String baseUrl = 'https://$domain/api';
  static const String socketUrl = 'https://$domain';

  static String formatImageUrl(String? url) {
    if (url == null || url.trim().isEmpty) return '';
    final clean = url.trim();
    if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      final uri = Uri.tryParse(clean);
      if (uri == null) return '';
      if (uri.host == 'localhost' ||
          uri.host == '127.0.0.1' ||
          uri.host.startsWith('192.168.') ||
          uri.host == '10.0.2.2') {
        return 'https://$domain${uri.path}${uri.hasQuery ? '?${uri.query}' : ''}';
      }
      return clean;
    }
    if (clean.startsWith('/')) {
      return 'https://$domain$clean';
    }
    return 'https://$domain/$clean';
  }
}
