import 'package:flutter/material.dart';

/// أيقونة وتساب الرسمية المأخوذة مباشرة من الصورة الأصلية في مجلد الـ assets (assets/images/whatsapp.png)
class WhatsAppIcon extends StatelessWidget {
  final double size;
  final bool roundedBackground;

  const WhatsAppIcon({
    super.key,
    this.size = 24,
    this.roundedBackground = true,
  });

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/images/whatsapp.png',
      width: size,
      height: size,
      fit: BoxFit.contain,
      errorBuilder: (context, error, stackTrace) {
        return Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            color: const Color(0xFF25D366),
            borderRadius: BorderRadius.circular(size * 0.22),
          ),
          child: Icon(
            Icons.chat_rounded,
            color: Colors.white,
            size: size * 0.6,
          ),
        );
      },
    );
  }
}
