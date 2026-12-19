# تحويل BAKUGAN إلى تطبيق Android APK

المشروع مهيأ باستخدام Capacitor 7، لكن ملف APK لا يُعد جاهزاً قبل نجاح بناء Android وتجربته على جهاز حقيقي.

## البناء السحابي (مناسب للهاتف)
1. ارفع مجلد المشروع إلى مستودع GitHub خاص أو عام.
2. افتح تبويب Actions في المستودع.
3. اختر workflow باسم **Build BAKUGAN Android APK**.
4. اضغط **Run workflow** وانتظر حتى ينتهي البناء بنجاح.
5. افتح نتيجة التشغيل، ثم نزّل artifact باسم **BAKUGAN-debug-apk**.
6. فك الضغط وثبّت `app-debug.apk` على هاتف Android، واسمح بالتثبيت من هذا المصدر عند طلب النظام.

## البناء المحلي
المتطلبات: Node.js 22، JDK 21، Android SDK، ثم نفّذ من مجلد المشروع:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

في Windows استخدم `gradlew.bat assembleDebug`.

## ملاحظات مهمة
- `@capacitor/android` مضاف إلى اعتماديات المشروع.
- بناء الويب يضم ملفات العالم محلياً داخل التطبيق. ملف عالم Toronto وحده كبير جداً (نحو 219 MB قبل الضغط)، لذلك قد يكون APK كبيراً ويحتاج مساحة تخزين وذاكرة مناسبة.
- واجهة اللعبة تعمل محلياً داخل WebView بعد البناء، لكن ميزات اللعب الجماعي وأي API مستضاف تحتاج اتصالاً بالإنترنت وخادماً متاحاً.
- لم يتم إنشاء APK في بيئة إعداد المصدر هذه؛ يجب انتظار نجاح GitHub Actions ثم تثبيت التطبيق واختباره على الهاتف.
