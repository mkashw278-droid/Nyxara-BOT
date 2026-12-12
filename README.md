# بوت سيرفر ماين كرافت — دليل التركيب على bot-hosting.net

## 1) إنشاء البوت في ديسكورد
1. ادخل https://discord.com/developers/applications ← New Application.
2. من تبويب **Bot**: اضغط Reset Token وانسخ التوكن.
3. في نفس الصفحة فعّل: **SERVER MEMBERS INTENT** و **MESSAGE CONTENT INTENT**.
4. من **OAuth2 → URL Generator**: اختر `bot` و `applications.commands` وصلاحية **Administrator**، وافتح الرابط لإضافة البوت لسيرفرك.

## 2) الرفع على bot-hosting.net
1. أنشئ سيرفر جديد (Node.js) من لوحة الاستضافة.
2. من **Files** ارفع كل ملفات هذا المجلد (أو ارفع الـ zip واضغط Unarchive).
3. أنشئ ملف باسم `.env` وضع فيه:
   `TOKEN=توكن_البوت`
4. من **Startup** اجعل ملف التشغيل (Main file) = `src/index.js`.
5. شغّل السيرفر. يثبّت المكتبات تلقائياً من package.json (وإذا ما ثبّتها نفّذ `npm install` من الـ Console).
6. بعد ما يطلع "✅ البوت شغال" الأوامر تظهر في السيرفر خلال ثواني.

## 3) أهم نقطة
رتبة البوت لازم تكون **فوق** الرتب اللي يعطيها (رتب المتجر / الترحيب / التقديم).

## 4) ترتيب الإعداد المقترح
- `/mc set ip:play.example.com port:25565 edition:Java name:اسم سيرفرك` ثم `/mc panel`
- `/shop-add name:VIP role:@VIP price:5000` (كرر لـ VIP+ و MVP و MVP+ و Booster)
- `/channels add type:الألعاب channel:#العاب` و `/channels add type:أوامر الأعضاء channel:#اوامر`
- `/ticket type-add` ثم `/ticket config` ثم `/ticket staff-add` و `/ticket ping-add` ثم `/ticket panel`
- `/ticket panel-text` لتعديل نص اللوحة بنافذة، و `/ticket open-text` لرسالة داخل التذكرة
- `/apply question-add` (حتى 5) ثم `/apply config` ثم `/apply panel`
- `/welcome set` و `/autorole role:@عضو`
- `/log all channel:#logs`
- `/join` (يدخل الفويس ويبقى 24/7) ثم `/quran` أو `/play`

## ملاحظات
- البيانات تُحفظ في `data/db.json` (لا تحذفه).
- الأغاني من يوتيوب قد تتعطل أحياناً حسب حماية يوتيوب؛ الروابط المباشرة (mp3) والقرآن شغالة دائماً.
