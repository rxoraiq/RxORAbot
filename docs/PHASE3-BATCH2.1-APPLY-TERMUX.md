# تطبيق RxORA — Phase 3 / Batch 2.1 على Termux

هذه الحزمة تخص **Phase 3 / Batch 2.1 — Calculation Safety & UX Refinement فقط**. لا تستبدل مجلد المشروع ولا تحذف الملفات السابقة.

## 1) ضع ملف ZIP في Downloads

اسم الملف:

`RxORA-Phase3-Batch2.1-Calculation-Safety-UX-Patch.zip`

## 2) أوقف المعاينة الحالية

في Termux الذي يشغل Vite Preview اضغط `CTRL + C`.

## 3) أنشئ نسخة احتياطية من الملفات التي ستتغير فقط

```bash
cd ~/RxORA-Telegram-Serverless-V2 || exit 1

BACKUP=~/storage/downloads/RxORA-Phase3-Batch2.1-BACKUP-$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP/miniapp/src/medical" "$BACKUP/tests" "$BACKUP/docs"

cp miniapp/src/MedicalCalculationWorkspace.tsx "$BACKUP/miniapp/src/"
cp miniapp/src/styles.css "$BACKUP/miniapp/src/"
cp miniapp/src/medical/calculations.js "$BACKUP/miniapp/src/medical/"
cp miniapp/src/medical/calculations.d.ts "$BACKUP/miniapp/src/medical/"
cp miniapp/src/medical/numeric-keypad.js "$BACKUP/miniapp/src/medical/"
cp tests/medical-calculations.test.js "$BACKUP/tests/"
cp tests/numeric-keypad.test.js "$BACKUP/tests/"
```

## 4) افحص الحزمة وطبّقها

```bash
ARCHIVE=~/storage/downloads/RxORA-Phase3-Batch2.1-Calculation-Safety-UX-Patch.zip
unzip -t "$ARCHIVE" || exit 1
unzip -o "$ARCHIVE" -d .
```

## 5) الاختبارات والبناء

لا تحتاج الحزمة إلى أي مكتبات npm جديدة؛ لا تشغّل `npm ci` لمجرد هذا التحديث.

```bash
npm test
npm run build
```

العدد المتوقع للاختبارات في هذه النسخة: **30 اختباراً ناجحاً**.

## 6) شغّل المعاينة بعد نجاح الاختبارات والبناء

```bash
npm run preview -- --host 127.0.0.1
```

ثم افتح في Chrome:

`http://127.0.0.1:4173`

## 7) ما يجب مراجعته بصرياً

- اختَر `mg/kg/dose` ثم `mg/kg/day` وتأكد أن وحدة حقل الجرعة تتغير.
- جرّب ترك حقل مطلوب فارغاً وتحقق من ظهور قائمة الحقول الناقصة.
- أدخل معدل قطرات أقل من قطرة/دقيقة وتأكد من ظهور تحذير واضح دون تقريب النتيجة.
- جرّب إدخال قيمة سالبة أو صيغة علمية من لوحة الهاتف: يجب رفضها والحفاظ على القيمة السابقة.
- افتح Patient & Medication Review وتأكد من ظهور 3 مؤشرات منفصلة للاكتمال.
- افحص الثيمات الثلاثة والعربية والإنجليزية وعدم تغطية نهاية المحتوى بشريط التنقل.

## تنبيهات مهمة

- لا تنفّذ `tgcloud push` أو `tgcloud migrate` أو `git add` أو `git commit` أو `git push` ضمن هذه المراجعة.
- لا تستبدل مجلد المشروع بالكامل.
- لا ترفع `.tgcloud` أو `private-config.js` أو النسخ الاحتياطية.
- التحذيرات الحسابية لا تمثل تحققاً سريرياً. تبقى قاعدة الدواء والتداخلات والجرعات المرجعية غير متاحة حتى اعتماد مصدر موثوق ومراجعة مختص.
