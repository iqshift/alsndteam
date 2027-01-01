import 'package:flutter/material.dart';

/// نظام التصميم الموحّد لتطبيق المطعم (تجربة القواعد الست):
/// 1. Solid Color System
/// 2. 8-Point Grid System
/// 3. Typographic Hierarchy
/// 4. Surface Hierarchy
/// 5. Negative Space
/// 6. Component Consistency
class AppColors {
  AppColors._();

  // Surface Hierarchy (4 مستويات واضحة بدون ظلال عشوائية)
  static const Color surface0 = Color(0xFFF8FAFC); // خلفية الصفحات (Canvas)
  static const Color surface1 = Color(0xFFFFFFFF); // الكروت والهيدر والشريط السفلي
  static const Color surface2 = Color(0xFFF1F5F9); // السطوح الغائرة (حقول، تبويبات)
  static const Color surface3 = Color(0xFFE2E8F0); // فواصل وحدود خفيفة

  // Borders
  static const Color borderSubtle = Color(0xFFE2E8F0);
  static const Color borderStrong = Color(0xFFCBD5E1);

  // Ink / Typography Hierarchy
  static const Color ink1 = Color(0xFF0F172A); // عناوين رئيسية
  static const Color ink2 = Color(0xFF475569); // نصوص ثانوية
  static const Color ink3 = Color(0xFF64748B); // تفاصيل مساعدة وتواريخ
  static const Color inkMuted = Color(0xFF94A3B8);

  // Semantic Solid Colors
  static const Color success = Color(0xFF10B981);
  static const Color successSoft = Color(0xFFECFDF5);
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningSoft = Color(0xFFFFFBEB);
  static const Color danger = Color(0xFFEF4444);
  static const Color dangerSoft = Color(0xFFFEF2F2);
  static const Color info = Color(0xFF3B82F6);
  static const Color infoSoft = Color(0xFFEFF6FF);
}

/// 8-Point Grid System (كل المسافات مضاعفات 8 أو نصفها 4)
class AppSpacing {
  AppSpacing._();

  static const double xxs = 4;
  static const double xs = 8;
  static const double sm = 12;
  static const double md = 16;
  static const double lg = 24;
  static const double xl = 32;
}

/// Component Consistency (نصف قطر موحّد لكل عنصر)
class AppRadius {
  AppRadius._();

  static const double sm = 8;   // شارات وتنبيهات صغيرة
  static const double md = 12;  // أزرار وحقول وتبويبات
  static const double lg = 16;  // كروت رئيسية وبانرات
  static const double pill = 999; // أزرار كبسولية ومؤشرات
}

/// Typographic Hierarchy (هرمية نصوص واضحة وموحّدة لخط Cairo)
class AppTypography {
  AppTypography._();

  static const String fontFamily = 'Cairo';

  static const TextStyle pageTitle = TextStyle(
    fontFamily: fontFamily,
    fontSize: 18,
    fontWeight: FontWeight.w800,
    color: AppColors.ink1,
    height: 1.3,
  );

  static const TextStyle sectionTitle = TextStyle(
    fontFamily: fontFamily,
    fontSize: 16,
    fontWeight: FontWeight.w800,
    color: AppColors.ink1,
    height: 1.3,
  );

  static const TextStyle cardTitle = TextStyle(
    fontFamily: fontFamily,
    fontSize: 15,
    fontWeight: FontWeight.w700,
    color: AppColors.ink1,
    height: 1.3,
  );

  static const TextStyle body = TextStyle(
    fontFamily: fontFamily,
    fontSize: 13,
    fontWeight: FontWeight.w500,
    color: AppColors.ink2,
    height: 1.5,
  );

  static const TextStyle caption = TextStyle(
    fontFamily: fontFamily,
    fontSize: 11,
    fontWeight: FontWeight.w600,
    color: AppColors.ink3,
    height: 1.3,
  );
}
