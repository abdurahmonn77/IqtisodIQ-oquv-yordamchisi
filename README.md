# HIX — Harbiy iqtisodiy xavfsizlik o‘quv yordamchisi

Jamoat Xavfsizligi Universiteti talabalari yuklagan “Harbiy iqtisodiy xavfsizlik” materiallaridan javob izlaydigan, o‘zbek tilidagi o‘quv yordamchisi.

## Javoblar qanday ishlaydi

1. TXT, Markdown yoki matnli PDF matni brauzerda ajratiladi va qurilmadagi `localStorage` da saqlanadi. Asl PDF serverga yuklanmaydi.
2. Savol kiritilganda, brauzer materiallardan kalit so‘zlar bo‘yicha eng mos parcha nomzodlarini tanlaydi.
3. OpenAI sozlangan bo‘lsa, faqat savol va shu cheklangan parchalar xulosa uchun serverdan OpenAI Responses API ga yuboriladi. To‘liq fayl va boshqa materiallar yuborilmaydi. OpenAI javobida `store: false` ishlatiladi; xizmat provayderining ma’lumotlarni qayta ishlash shartlari baribir amal qiladi.
4. Model parchalar bilan asoslay olmasa, xulosa bermaydi. Xulosa ko‘rsatilganda, uning ostida asl, o‘zgartirilmagan manba matni va fayl/sahifa/satr joylashuvi beriladi. Model xatoga yo‘l qo‘yishi mumkin; asl parchani tekshiring.
5. API sozlanmagan yoki ulanmasa, platforma eski kalit-so‘z qidiruvi va aniq manba parchalariga qaytadi; xulosa to‘qib chiqarmaydi.

Mahalliy qidiruv dastlabki nomzodlarni saralaydi; model butun kitobni bevosita ko‘rmaydi. Atamalar o‘xshamasa, tegishli parcha qidiruvga tushmasligi mumkin. Semantik vektor qidiruvi hozircha yo‘q.

## Ishga tushirish

1. Node.js 18 yoki yangirog‘ini o‘rnating.
2. `.env.example` nusxasini `.env` nomi bilan yarating.
3. `.env` ichida `OPENAI_API_KEY` qiymatini o‘zingizning server tomondagi OpenAI API kalitingiz bilan to‘ldiring. Kalitni `app.js`, HTML yoki chatga yozmang. `OPENAI_MODEL` qiymatini kerak bo‘lsa o‘zgartiring.
4. Terminalda loyiha papkasidan `npm start` buyrug‘ini ishga tushiring.
5. Brauzerda `http://127.0.0.1:4173` sahifasini oching. AI holati yuqorida ko‘rinadi.

Paket o‘rnatish shart emas: Node.js serveri standart kutubxonalar va ichki `fetch` dan foydalanadi. API ishlatish OpenAI hisobida alohida API billingni talab qilishi mumkin; so‘rov narxi tanlangan model va yuborilgan matn hajmiga bog‘liq. API kaliti bo‘lmasa ham serverdagi mahalliy qidiruv ishlaydi.

## Maxfiylik va xavfsizlik

- Asl TXT/Markdown fayllar brauzerdan serverga yuklanmaydi; PDFning o‘zi saqlanmaydi. Ajratilgan manba matni shu qurilmada qoladi.
- AI xulosasi yoqilganida, savol va faqat tanlangan matn parchalar OpenAI API ga yuboriladi. Xulosa chat oynasida sahifa qayta yuklanguncha turadi; server ularni saqlamaydi yoki loglamaydi.
- API kaliti faqat server `.env` faylida bo‘ladi; `.env` Git e’tiborsiz ro‘yxatiga kiritilgan.
- Server sukut bo‘yicha faqat `127.0.0.1` da tinglaydi. Uni internetga/umumiy tarmoqqa autentifikatsiya, foydalanuvchi himoyasi, monitoring va kuchaytirilgan rate limiting qo‘shmasdan chiqarmang.
- Ushbu prototipda akkauntlar va ko‘p foydalanuvchili server saqlashi yo‘q.

## Fayl cheklovlari

Matnli PDFlar 15 MB, 500 sahifa va ajratilgan 500 000 belgi bilan cheklangan. PDF.js matnni brauzerda ajratadi; kutubxona CDN dan yuklanadi. Internet bo‘lmasa PDF import ishlamasligi mumkin. Skanerlangan/rastir PDF uchun OCR, Word importi va semantik qidiruv mavjud emas.

## Keyingi bosqich

Universitet miqyosida ishlatish uchun login, ruxsatlar, rate limit, xavfsiz hujjat bazasi, semantik qidiruv, audit va administrator boshqaruvi kerak. Ushbu MVP hozircha bitta lokal brauzer va bitta lokal server uchun.
-
