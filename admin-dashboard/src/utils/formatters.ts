/**
 * Utility functions for formatting prices and handling price inputs with thousand separators (e.g., 15,000 د.ع)
 */

/**
 * Formats a number or numeric string into a formatted price string with commas (e.g., 15000 -> "15,000")
 */
export function formatPrice(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '0';
  const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, ''));
  if (isNaN(num)) return '0';
  return num.toLocaleString('en-US');
}

/**
 * Formats a price with currency symbol "د.ع" (e.g., 15000 -> "15,000 د.ع")
 */
export function formatCurrency(value: number | string | null | undefined): string {
  return `${formatPrice(value)} د.ع`;
}

/**
 * Formats raw input value as user types with commas (e.g., "15000" -> "15,000")
 */
export function formatInputPrice(value: string | number): string {
  if (value === null || value === undefined || value === '') return '';
  const digitsOnly = String(value).replace(/[^\d]/g, '');
  if (!digitsOnly) return '';
  const num = parseInt(digitsOnly, 10);
  if (isNaN(num)) return '';
  return num.toLocaleString('en-US');
}

/**
 * Parses a price string containing commas into a clean number
 */
export function parseInputPrice(value: string | number): number {
  if (typeof value === 'number') return value;
  const clean = String(value).replace(/,/g, '').trim();
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

/**
 * Formats a phone number for WhatsApp with country code 964 (Iraq)
 */
export function formatWhatsAppUrl(phone: string | null | undefined): string {
  if (!phone) return '#';
  let clean = String(phone).replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = clean.substring(1);
  }
  if (!clean.startsWith('964')) {
    clean = `964${clean}`;
  }
  return `https://wa.me/${clean}`;
}

/**
 * Converts local host/IP image paths or relative paths to proper BACKEND_BASE_URL
 */
export function getMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;

  const backendBase = (window as any)._BACKEND_BASE_URL || 'https://teamsanad.com';

  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const parsed = new URL(url);
      if (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname.startsWith('192.168.') ||
        parsed.hostname === '10.0.2.2'
      ) {
        return `${window.location.protocol}//${window.location.host}${parsed.pathname}${parsed.search}`;
      }
      return url;
    }
  } catch (e) {}

  if (url.startsWith('/')) {
    return `${window.location.protocol}//${window.location.host}${url}`;
  }
  return `${window.location.protocol}//${window.location.host}/${url}`;
}

