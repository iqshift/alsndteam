import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const RESTAURANT_TERMS_OF_SERVICE = `<h2>شروط وأحكام استخدام تطبيق زون دليفري - تطبيق المطعم والشركاء</h2>
<p><strong>آخر تحديث: 23 آب 2026</strong></p>
<p>مرحبًا بك في تطبيق زون دليفري للمطاعم والشركاء. باستخدامك للتطبيق، فإنك توافق على الالتزام بهذه الشروط والأحكام.</p>
<h3>1. طبيعة الخدمة</h3>
<p>يوفر تطبيق زون دليفري منصة تقنية تساعد المطاعم والمتاجر على إرسال طلبات التوصيل إلى السائقين، متابعة حالة الطلبات، إدارة أجور التوصيل، والاطلاع على السجلات التشغيلية والمالية المرتبطة بالخدمة.</p>
<h3>2. إنشاء الحساب</h3>
<p>يجب أن تكون البيانات المقدمة عند إنشاء الحساب صحيحة ومحدثة. يتحمل صاحب الحساب مسؤولية الحفاظ على سرية بيانات الدخول، وأي نشاط يتم من خلال الحساب يعتبر صادرًا عن صاحب الحساب ما لم يتم الإبلاغ عن اختراق أو استخدام غير مصرح به.</p>
<h3>3. التزامات المطعم أو المتجر</h3>
<ul>
  <li>إدخال بيانات الطلب والعميل والعنوان وقيمة الطلب بشكل دقيق.</li>
  <li>تجهيز الطلب في الوقت المناسب قبل وصول السائق.</li>
  <li>تغليف الطلب بطريقة آمنة ومناسبة.</li>
  <li>عدم إرسال طلبات وهمية أو مخالفة أو غير قانونية.</li>
  <li>الالتزام بأجور التوصيل والعمولات والسياسات المالية المعتمدة في المنصة.</li>
  <li>التعامل باحترام مع السائقين والعملاء وفريق الدعم.</li>
</ul>
<h3>4. الطلبات والتوصيل</h3>
<p>بعد إنشاء الطلب، قد يتم بثه للسائقين المتاحين حسب المحافظة أو المنطقة أو نطاق التشغيل. لا تضمن المنصة دائمًا توفر سائق في كل وقت، وقد تختلف سرعة قبول الطلب حسب عدد السائقين المتاحين والظروف التشغيلية.</p>
<h3>5. الإلغاء والمشاكل التشغيلية</h3>
<p>قد يتم إلغاء الطلب من قبل المطعم أو الإدارة أو السائق وفقًا للحالة التشغيلية. في حال وجود خطأ في العنوان أو قيمة الطلب أو بيانات العميل، يتحمل المطعم مسؤولية النتائج الناتجة عن ذلك، بما في ذلك التأخير أو فشل التوصيل.</p>
<h3>6. الرسوم والتسويات</h3>
<p>تحدد أجور التوصيل والعمولات والتسويات المالية حسب سياسات المنصة أو الاتفاق المعتمد مع الشريك. يلتزم المطعم أو المتجر بسداد أي مستحقات مترتبة عليه وفق النظام المالي المعتمد.</p>
<h3>7. الاستخدام المحظور</h3>
<ul>
  <li>إرسال طلبات غير قانونية أو مضللة.</li>
  <li>إساءة استخدام بيانات العملاء أو السائقين.</li>
  <li>محاولة اختراق التطبيق أو تعطيل الخدمة.</li>
  <li>مشاركة الحساب مع أطراف غير مخولة.</li>
  <li>استخدام المنصة بطريقة تضر بسمعة الخدمة أو المستخدمين الآخرين.</li>
</ul>
<h3>8. إيقاف أو تعليق الحساب</h3>
<p>يحق لإدارة زون دليفري تعليق أو إيقاف الحساب مؤقتًا أو نهائيًا عند مخالفة هذه الشروط، أو عند وجود نشاط مشبوه، أو عند عدم الالتزام بالسياسات المالية أو التشغيلية.</p>
<h3>9. الملكية الفكرية</h3>
<p>جميع حقوق التطبيق، التصميم، الشعار، البرمجيات، النصوص، والأنظمة التشغيلية مملوكة لزون دليفري أو للجهات المرخصة لها. لا يجوز نسخ أو إعادة استخدام أي جزء من التطبيق دون إذن مسبق.</p>
<h3>10. حدود المسؤولية</h3>
<p>تسعى زون دليفري لتوفير خدمة مستقرة وآمنة، لكنها لا تتحمل المسؤولية عن التأخير الناتج عن ظروف خارجة عن السيطرة مثل ضعف الإنترنت، الازدحام، أخطاء العنوان، عدم توفر السائقين، أو ظروف الطقس والطوارئ.</p>
<h3>11. تعديل الشروط</h3>
<p>قد يتم تحديث هذه الشروط من وقت لآخر. استمرار استخدام التطبيق بعد نشر التحديث يعني موافقة المستخدم على الشروط المعدلة.</p>
<h3>12. التواصل</h3>
<p>للاستفسار حول شروط الاستخدام أو الدعم يمكن التواصل عبر البريد الإلكتروني: <strong>support@teamsanad.com</strong> أو الهاتف: <strong>07700000000</strong>.</p>`;

const RESTAURANT_PRIVACY_POLICY = `<h2>سياسة الخصوصية لتطبيق زون دليفري - تطبيق المطعم والشركاء</h2>
<p><strong>آخر تحديث: 23 آب 2026</strong></p>
<p>نحن في زون دليفري نحترم خصوصية المطاعم والمتاجر والشركاء المستخدمين لتطبيق المطعم. توضح هذه السياسة كيفية جمع البيانات واستخدامها وحمايتها عند استخدام التطبيق لإرسال طلبات التوصيل وإدارتها.</p>
<h3>1. البيانات التي نجمعها</h3>
<ul>
  <li>بيانات الحساب مثل اسم المطعم أو المتجر، رقم الهاتف، المحافظة، المنطقة، العنوان، ونوع النشاط.</li>
  <li>بيانات الطلبات مثل رقم هاتف العميل، عنوان التوصيل، قيمة الطلب، أجور التوصيل، حالة الطلب، ووقت إنشاء الطلب.</li>
  <li>بيانات تشغيلية مثل سجل الطلبات، السائق المرتبط بالطلب، حالات الإلغاء، التسليم، والملاحظات المرتبطة بالطلب.</li>
  <li>بيانات الجهاز مثل نوع الجهاز، نظام التشغيل، معرفات الإشعارات، وسجلات الأخطاء لتحسين أداء التطبيق.</li>
  <li>صور أو ملفات يتم رفعها من قبل المستخدم عند الحاجة، مثل شعار المتجر أو صورة النشاط إن وجدت.</li>
</ul>
<h3>2. كيفية استخدام البيانات</h3>
<ul>
  <li>إنشاء وإدارة حساب المطعم أو المتجر.</li>
  <li>إرسال الطلبات إلى السائقين ومتابعة حالة التوصيل.</li>
  <li>حساب أجور التوصيل، العمولة، والتسويات المالية.</li>
  <li>إرسال الإشعارات والتنبيهات المتعلقة بالطلبات والحساب.</li>
  <li>تحسين أداء التطبيق وحل المشاكل الفنية.</li>
  <li>حماية المنصة من الاستخدام غير المصرح به أو الاحتيال.</li>
</ul>
<h3>3. مشاركة البيانات</h3>
<p>لا نبيع بياناتك لأي طرف ثالث. قد تتم مشاركة بعض البيانات فقط بالقدر اللازم لتشغيل الخدمة، مثل مشاركة عنوان العميل ورقم الهاتف وقيمة الطلب مع السائق المكلّف بالتوصيل، أو إتاحة بيانات التشغيل للإدارة أو الدعم الفني لمعالجة الطلبات والمشاكل، أو مشاركة البيانات مع مزودي الخدمات التقنية عند الحاجة مثل خدمات الإشعارات أو الاستضافة مع الالتزام بحماية البيانات.</p>
<h3>4. بيانات العملاء</h3>
<p>يتحمل المطعم أو المتجر مسؤولية إدخال بيانات العميل بشكل صحيح، ويجب استخدام هذه البيانات فقط لغرض تنفيذ طلب التوصيل. لا يجوز استخدام بيانات العملاء لأي غرض تسويقي أو خارجي دون موافقة قانونية مناسبة.</p>
<h3>5. الأذونات</h3>
<ul>
  <li>الإشعارات لإرسال تحديثات الطلبات.</li>
  <li>الكاميرا أو الصور إذا كان التطبيق يدعم رفع صور أو مستندات.</li>
  <li>الإنترنت والاتصال بالشبكة لتشغيل الطلبات والتحديثات.</li>
</ul>
<h3>6. حماية البيانات</h3>
<p>نستخدم إجراءات تقنية وتنظيمية مناسبة لحماية البيانات من الوصول غير المصرح به أو التعديل أو الفقدان. ومع ذلك، لا يمكن ضمان أمان كامل بنسبة 100% لأي خدمة تعمل عبر الإنترنت.</p>
<h3>7. الاحتفاظ بالبيانات وحذفها</h3>
<p>نحتفظ بالبيانات طالما كان الحساب نشطًا أو طالما كانت مطلوبة لأغراض التشغيل، المحاسبة، الدعم، أو الالتزام القانوني. يمكن للمستخدم طلب حذف الحساب من داخل التطبيق أو عبر التواصل مع الدعم، وسيتم التعامل مع الطلب وفق سياسات المنصة والمتطلبات القانونية.</p>
<h3>8. الأطفال</h3>
<p>تطبيق المطعم مخصص لأصحاب الأعمال والشركاء التجاريين، وليس موجهًا للأطفال أو لمن هم دون السن القانونية لإدارة نشاط تجاري.</p>
<h3>9. التغييرات على السياسة</h3>
<p>قد نقوم بتحديث سياسة الخصوصية من وقت لآخر. عند إجراء تغييرات مهمة، سيتم نشر النسخة المحدثة داخل التطبيق أو عبر صفحة السياسة.</p>
<h3>10. التواصل</h3>
<p>للاستفسار حول الخصوصية أو طلب حذف البيانات يمكن التواصل عبر البريد الإلكتروني: <strong>support@teamsanad.com</strong> أو الهاتف: <strong>07700000000</strong>.</p>`;

const isLegacyRestaurantTerms = (value?: unknown) =>
  typeof value === 'string' &&
  value.includes('شروط وأحكام استخدام تطبيق المطاعم والشركاء') &&
  value.includes('بمجرد إنشاء حساب للمتجر أو المطعم');

const isLegacyRestaurantPrivacy = (value?: unknown) =>
  typeof value === 'string' &&
  value.includes('سياسة الخصوصية وحماية البيانات للمطاعم') &&
  value.includes('بيانات اسم المتجر، الهاتف، العنوان');

const LOCAL_GOOGLE_PLAY_BADGE = '/store-badges/Google_Play_Store_badge_EN2.svg';
const LOCAL_APP_STORE_BADGE = '/store-badges/Download_on_the_App_Store_Badge.svg';

const DEFAULT_SETTINGS = {
  codeLength: 12,
  codeChars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  codeSeparator: '-',
  codeSeparatorEvery: 4,
  platformName: 'زون دليفري',
  platformPhone: '',
  maxSearchDuration: 20, // أقصى مدة للبحث بالدقائق
  maxSearchRadius: 10,  // أقصى مدى للبحث بالكيلومترات
  driverDecisionDuration: 30, // مهلة اتخاذ القرار للسائق بالثواني
  driverDeduction: 500, // قيمة الاستقطاع الافتراضية للسائق (د.ع)
  restaurantCommission: 500, // قيمة عمولة المطعم الافتراضية (د.ع)
  restaurantSubscriptionFee: 0,
  restaurantRegistrationFee: 0,
  requireRestaurantContractImage: true,
  adminThemeColor: '#D81B60', // لون لوحة التحكم
  restaurantThemeColor: '#00A8A8', // لون تطبيق المطعم المخصص
  driverThemeColor: '#00A8A8', // لون تطبيق السائق
  posThemeColor: '#D81B60', // لون تطبيق الـ POS
  businessTypes: ['مطعم', 'مكتبة', 'بقالة', 'ماركت'],
  notificationTemplateDriverNewOrder: 'طلب جديد متاح بالقرب منك! افتح التطبيق للقبول 🚀',
  notificationTemplateDriverSupport: 'رسالة دعم فني جديدة من الإدارة 💬',
  notificationTemplatePartnerApproved: 'تهانينا! تمت الموافقة على حسابك وتنشيطه 🎉',
  notificationTemplatePartnerAccepted: 'تم قبول طلبك! الكابتن في طريقه لاستلام الشحنة 🚴',
  notificationTemplatePartnerArrived: 'الكابتن وصل الآن إلى موقعك لاستلام الطلب 📍',
  notificationTemplatePartnerPicked: 'طلبك في الطريق! الكابتن استلم الشحنة وهو يتجه للزبون 📦',
  notificationTemplatePartnerDelivered: 'تم تسليم الطلب للزبون بنجاح ✅',
  unsupportedGovDriverTitle: 'سيتم تفعيل خدمة تيم السند في محافظتك قريباً!',
  unsupportedGovDriverSub: 'حسابك نشط وجاهز. فور إطلاق خدمة التوصيل في منطقتك ستتمكن من استلام الطلبات مباشرة.',
  unsupportedGovPartnerTitle: 'منطقتك غير مدعومة حالياً 📍',
  unsupportedGovPartnerSub: 'أهلاً بك في تيم السند! تم تسجيل طلب متجرك بنجاح. خدمة التوصيل غير متوفرة في محافظتك حالياً وسوف تتوفر قريباً جداً. سيتم تفعيل حسابك والتواصل معك فور انطلاق الخدمة!',
  restaurantTermsOfService: RESTAURANT_TERMS_OF_SERVICE,
  restaurantPrivacyPolicy: RESTAURANT_PRIVACY_POLICY,
  driverTermsOfService: `<h2>شروط وأحكام استخدام تطبيق الكباتن والسائقين</h2><p>أهلاً بك في شبكة كباتن <strong>تيم السند للتوصيل</strong>. تحكم هذه الشروط استخدامك لتطبيق السائق وتقديم خدمات التوصيل.</p><h3>1. التزامات السائق</h3><ul><li>الالتزام بقوانين السير والمرور والحفاظ على أمانة وسلامة الطلبات حتى تسليمها.</li><li>تشغيل تتبع الموقع الجغرافي بانتظام لضمان دقة سرعة البث والمتابعة الحية.</li><li>التعامل الراقي والمهني مع أصحاب المطاعم والزبائن.</li></ul>`,
  driverPrivacyPolicy: `<h2>سياسة الخصوصية وحماية بيانات السائقين (الكباتن)</h2><p>توضح هذه السياسة كيفية جمع واستخدام بيانات الموقع والهوية الخاصة بكابتن زون.</p><h3>1. تتبع الموقع الجغرافي في الخلفية (Background Location)</h3><p>نقوم بجمع وتحديث إحداثيات موقعك الجغرافي بدقة في الواجهة والخلفية فقط أثناء تواجدك أونلاين لاستلام الطلبات وبث أسرع طلب مجاور لك وتتبع الشحنات.</p>`,
  termsOfUse: `<h2>شروط وأحكام الاستخدام General</h2><p>مرحباً بكم في منصة تيم السند للتوصيل.</p>`,
  privacyPolicy: `<h2>سياسة الخصوصية General</h2><p>سياسة الخصوصية العامة لمنصة تيم السند للتوصيل.</p>`,
  landingHeroTitle: 'زون دليفري',
  landingHeroSubtitle: 'منصة توصيل تربط أصحاب الأعمال بسائقي التوصيل بسرعة وأمان',
  landingHeroDescription: 'أرسل طلبات متجرك، تابع السائق لحظة بلحظة، وأدر أسعار التوصيل والمحافظات من لوحة واحدة مصممة للعمل اليومي.',
  landingPrimaryCta: 'ابدأ الآن',
  landingSecondaryCta: 'تواصل معنا',
  landingContactPhone: '07700000000',
  landingContactWhatsapp: '9647700000000',
  landingContactEmail: 'support@teamsanad.com',
  landingAddress: 'العراق',
  landingRestaurantAppUrl: '',
  landingDriverAppUrl: '',
  landingShowDownloadButtons: true,
  landingDownloadTitle: 'حمّل التطبيق الآن',
  landingDownloadSubtitle: 'متوفر على Google Play وApp Store',
  landingGooglePlayUrl: '',
  landingAppStoreUrl: '',
  landingGooglePlayBadgeUrl: LOCAL_GOOGLE_PLAY_BADGE,
  landingAppStoreBadgeUrl: LOCAL_APP_STORE_BADGE,
  landingFeatureFast: 'توصيل أسرع للطلبات داخل المحافظات المدعومة',
  landingFeatureTracking: 'تتبع مباشر لحالة الطلب والسائق',
  landingFeatureSecure: 'نظام آمن لإدارة الحسابات والمحافظ المالية',
  landingFeatureCoverage: 'إدارة مرنة للمحافظات والمناطق والأسعار',
  driverRegistrationBonusEnabled: false,
  driverRegistrationBonusAmount: 5000,
  driverRegistrationBonusDenomination: 5000,
  driverRegistrationBonusMessage: 'أهلاً بك في زون دليفري! هذه مكافأة التسجيل الترحيبية في محفظتك',
  onboarding: [
    {
      title: 'أهلاً بك في منصة السند',
      subtitle: 'أسرع شبكة توصيل فوري لربط مطعمك أو متجرك بأسطول من الكباتن المحترفين في بغداد.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    },
    {
      title: 'طلب كابتن بضغطة زر',
      subtitle: 'أدخل بيانات العميل، حدد منطقته وسعر التوصيل، وسيقوم أقرب كابتن متاح بتلبية طلبك فوراً.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    },
    {
      title: 'محفظة ذكية وتتبع مباشر',
      subtitle: 'راقب رصيد محفظتك، واشحن حسابك عبر الأكواد، وتتبع مكان الكابتن على الخريطة في الوقت الفعلي.',
      imageUrl: '',
      bgType: 'color',
      bgColor: '#ffffff',
      enabled: true
    }
  ]
};

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) { }

  async getSettings() {
    const settingsObj = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });
    const current = (settingsObj?.settings as Record<string, any>) || {};
    const merged: Record<string, any> = { ...DEFAULT_SETTINGS, ...current };

    if (current.platformName === 'تيم السند للتوصيل' || current.platformName === 'تيم السند') {
      merged.platformName = DEFAULT_SETTINGS.platformName;
    }

    // Fallbacks لضمان عدم وجود قيم فارغة إذا كانت المسارات القديمة موجودة
    merged.restaurantTermsOfService = merged.restaurantTermsOfService || merged.termsOfUse || DEFAULT_SETTINGS.restaurantTermsOfService;
    merged.restaurantPrivacyPolicy = merged.restaurantPrivacyPolicy || merged.privacyPolicy || DEFAULT_SETTINGS.restaurantPrivacyPolicy;
    if (isLegacyRestaurantTerms(current.restaurantTermsOfService)) {
      merged.restaurantTermsOfService = DEFAULT_SETTINGS.restaurantTermsOfService;
    }
    if (isLegacyRestaurantPrivacy(current.restaurantPrivacyPolicy)) {
      merged.restaurantPrivacyPolicy = DEFAULT_SETTINGS.restaurantPrivacyPolicy;
    }
    merged.driverTermsOfService = merged.driverTermsOfService || merged.termsOfUse || DEFAULT_SETTINGS.driverTermsOfService;
    merged.driverPrivacyPolicy = merged.driverPrivacyPolicy || merged.privacyPolicy || DEFAULT_SETTINGS.driverPrivacyPolicy;
    if (typeof merged.landingGooglePlayBadgeUrl === 'string' && merged.landingGooglePlayBadgeUrl.includes('a4stage.app/assets/images/Google_Play_Store_badge_EN2.svg')) {
      merged.landingGooglePlayBadgeUrl = LOCAL_GOOGLE_PLAY_BADGE;
    }
    if (typeof merged.landingAppStoreBadgeUrl === 'string' && merged.landingAppStoreBadgeUrl.includes('a4stage.app/assets/images/Download_on_the_App_Store_Badge.svg')) {
      merged.landingAppStoreBadgeUrl = LOCAL_APP_STORE_BADGE;
    }

    return merged;
  }

  async updateSettings(data: any) {
    const existing = await this.prisma.adminSettings.findUnique({
      where: { id: 'default' },
    });

    const current = (existing?.settings as Record<string, any>) || {};
    const { restaurantSubscriptionFee: _subscriptionFee, restaurantRegistrationFee: _registrationFee, platformRevenueStartAt: _revenueStartAt, ...generalData } = data as Record<string, any>;
    const next = {
      ...current,
      ...generalData,
      requireRestaurantContractImage: current.requireRestaurantContractImage !== false,
      restaurantSubscriptionFee: current.restaurantSubscriptionFee ?? 0,
      restaurantRegistrationFee: current.restaurantRegistrationFee ?? 0,
    };
    if (existing) {
      await this.prisma.adminSettings.update({
        where: { id: 'default' },
        data: { settings: next },
      });
    } else {
      await this.prisma.adminSettings.create({
        data: { id: 'default', settings: next },
      });
    }

    return next;
  }

  async updateRestaurantFees(subscriptionFee: number, registrationFee: number) {
    const fees = { restaurantSubscriptionFee: subscriptionFee, restaurantRegistrationFee: registrationFee };
    await this.prisma.$executeRaw`
      INSERT INTO "admin_settings" ("id", "settings", "created_at", "updated_at")
      VALUES ('default', ${JSON.stringify(fees)}::jsonb, NOW(), NOW())
      ON CONFLICT ("id") DO UPDATE SET
        "settings" = "admin_settings"."settings" || ${JSON.stringify(fees)}::jsonb,
        "updated_at" = NOW()
    `;
    return fees;
  }

  async updateContractImageRequirement(required: boolean) {
    await this.prisma.$executeRaw`
      INSERT INTO "admin_settings" ("id", "settings", "created_at", "updated_at")
      VALUES ('default', jsonb_build_object('requireRestaurantContractImage', ${required}::boolean), NOW(), NOW())
      ON CONFLICT ("id") DO UPDATE SET
        "settings" = jsonb_set("admin_settings"."settings", '{requireRestaurantContractImage}', to_jsonb(${required}::boolean), true),
        "updated_at" = NOW()
    `;
    return { requireRestaurantContractImage: required };
  }
}
