# restaurant_app

## نسخة Windows لتطبيق المطعم

يمكن تشغيل التطبيق على Windows في نافذة عمودية تبدأ بمقاس يقارب الهاتف (420 × 760 نقطة منطقية)، وتُصغَّر تلقائياً إذا كانت مساحة الشاشة أصغر. يمكن سحب حدود النافذة لتغيير حجمها أو استخدام زر التكبير.

بعد تسجيل الدخول، اضغط زر الدبوس في أعلى الصفحة الرئيسية لتثبيت النافذة فوق النوافذ الأخرى. اضغطه مرة ثانية لإلغاء التثبيت.

للتشغيل أثناء التطوير من هذا المجلد:

```powershell
flutter pub get
flutter run -d windows
```

لإنشاء نسخة قابلة للتوزيع:

```powershell
flutter build windows --release
./tool/package_windows.ps1
```

الحزمة الجاهزة في `build/windows-package/` و`build/restaurant-app-windows.zip`. بعد فك الضغط يظهر فقط `restaurant_app.exe` ومجلد `support`. أبقهما معاً، وشغّل الملف التنفيذي الظاهر بجانب المجلد.

تعمل الطلبات وتحديثاتها المباشرة عبر الاتصال بالخادم. إشعارات Firebase الخاصة بالهاتف غير متاحة في نسخة Windows الحالية، ويمكن اختيار موقع المطعم يدوياً إذا لم تتوفر خدمة الموقع على الكمبيوتر.

A new Flutter project.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Learn Flutter](https://docs.flutter.dev/get-started/learn-flutter)
- [Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Flutter learning resources](https://docs.flutter.dev/reference/learning-resources)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
