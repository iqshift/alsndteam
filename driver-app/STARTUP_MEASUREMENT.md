# قياس فتح تطبيق السائق (المرحلة 0)

تسجّل `DRIVER_STARTUP` أزمنة الخطوات منذ دخول `main()`، وعدد طلبات الشبكة قبل أول إطار من الرئيسية أو تسجيل الدخول. تسجّل `DRIVER_LIFECYCLE` إنشاء شاشة Android وإيقافها وتدميرها، وسبب آخر إنهاء للعملية إن أتاحه Android 11 أو أحدث. لا تحفظ السجلات توكنات أو بيانات الطلبات.

القياس على هاتف Android موصول عبر USB، من مجلد `driver-app` وبنسخة **Profile**:

```powershell
flutter build apk --profile
adb -s AYAV6R3609022175 install -r build/app/outputs/flutter-apk/app-profile.apk
adb -s AYAV6R3609022175 logcat -c
adb -s AYAV6R3609022175 logcat -v time -s DRIVER_LIFECYCLE:I flutter:I *:S
```

في نافذة PowerShell ثانية:

1. **فتح بارد مضبوط:** `adb -s AYAV6R3609022175 shell am force-stop com.teamsanad.driver` ثم `adb -s AYAV6R3609022175 shell am start -W -n com.teamsanad.driver/.MainActivity`. سجّل `first_useful_frame_home` أو `first_useful_frame_login` وعدد `requests`، وكذلك `TotalTime` من `am start -W` للمقارنة. الإنهاء القسري هنا أداة قياس؛ لا يمثل موت العملية الطبيعي.
2. **عودة سريعة:** اضغط زر Home، انتظر 5 ثوانٍ، ثم ارجع بالضغط على أيقونة التطبيق. تأكد هل بقي `pid` نفسه، وهل ظهر `home_resumed` و`home_resume_frame` دون `onCreate` أو سبلاش.
3. **عودة بعد خلفية طويلة:** اضغط Home، اترك التطبيق 15–30 دقيقة مع شاشة مقفلة، ثم ارجع من الأيقونة. سجّل `pid` قبل/بعد باستخدام `adb -s AYAV6R3609022175 shell pidof com.teamsanad.driver`. إذا تغيّر، قارن `previousExit reason` مع سجل Android؛ وإذا بقي، افحص تكرار التهيئة وطلبات الشبكة. كرّر مع زر الرجوع من الرئيسية لتفريق خروج المستخدم عن قتل النظام.

كرّر كل حالة ثلاث مرات، وسجّل وسيط زمن أول شاشة مفيدة وعدد الطلبات. قارن بعد المرحلة 1 على الجهاز نفسه والشبكة نفسها. إذا لم يظهر سجل Flutter عبر مرشح `flutter:I`، استخدم `adb logcat -v time | Select-String 'DRIVER_STARTUP|DRIVER_LIFECYCLE'`.

## خط الأساس الملتقط قبل المرحلة 1

على الهاتف `AYAV6R3609022175` بنسخة Profile، فتح بارد واحد: أول إطار من الرئيسية بعد **6308 ms** من دخول `main()`، و**4 طلبات شبكة** قبل ذلك الإطار. ظهر السبلاش بعد 850 ms، ثم انتهت مهلته الثابتة عند 3828 ms؛ جرى تحميل الجلسة والملف الشخصي والطلبات وفحص التحديث بعد ذلك. زمن `am start -W` كان 2256 ms ويقيس بدء Activity لا جاهزية الرئيسية.

عودة سريعة واحدة بزر Home ثم فتح النشاط: `LaunchState: HOT` و`TotalTime: 136 ms`، مع بقاء PID نفسه وعدم إعادة `onCreate`. وصل إطار الرئيسية التالي بعد نحو 4 ms من إشارة `resumed`. لم تُقَس العودة الطبيعية بعد 15–30 دقيقة؛ تحتاج انتظارًا فعليًا ولا يجوز استنتاجها من الفتح البارد.
