# دروب فيفاء · Fayfa Trails

اختر «ابدأ من بوابة سوق النفيعة». بعد البوابة يتفرّع الطريق عند دكان يواجهك. على اليسار رواق مظلّل بجوار درج من 16 درجة. للوصول إلى شجرة التالقة، خذ الممر الأيمن واتبع صف الدكاكين.

عند التالقة تصعد 22 درجة إلى الجلسة فوق المقهى. للوصول إلى المطلّ، تابع السير بعد الشجرة وانزل أربع درجات أو اسلك المنحدر الجانبي. في الأسفل جلستان وبيت الطايف. يلتقي الممرّان خلف البيت ويقودان إلى المطلّ قيد الإنشاء على المستوى نفسه.

يمكنك أيضًا البدء من مطل بردان واستكشاف جبال فيفاء بمنطقة جازان بالسيارة أو مشيًا. للوصول إلى السوق من الخريطة، اختر سوق النفيعة ثم «انتقل إليها مباشرة». أوقف السيارة واضغط E للنزول. السباق متاح أيضًا من شاشة البداية.

تتضمن هذه النسخة شجرة التالقة وحجر السوق ونماذج عجلات ونباتات أُعدت ببلندر، وخريطة M مرسومة من تضاريس اللعبة وطرقها، وإضاءة وخامات محسّنة وقطرات مطر ومسّاحات في المقصورة. بيانات GlobalBuildingAtlas المضمّنة **للاستخدام غير التجاري**. راجع [نسب الأعمال والرخص](assets/ACKNOWLEDGMENTS.md) قبل نشر الملفات.

![طريق بردان بين المدرجات، لقطة من داخل اللعبة](assets/world/poster.jpg)

| الحركة | الكمبيوتر | الجوال والآيباد |
| --- | --- | --- |
| القيادة | WASD أو الأسهم، وSpace لفرامل اليد | عجلة القيادة يسارًا والدواسات يمينًا |
| النزول والركوب | E والسيارة واقفة | الزر البرتقالي |
| المشي والجري | WASD وShift | ذراع يسارًا، وزر الجري يمينًا |
| النظر | الفأرة | السحب في أي مكان فارغ |
| الكاميرا والكاميرا الجوية | C وV | الأزرار الجانبية |
| الخريطة والوجهات | M | زر الخريطة |
| استعادة الموضع | R | زر الاستعادة |

## ما هو حقيقي وما هو تقريبي

| الطبقة | المصدر | الدقة |
| --- | --- | --- |
| الارتفاعات | Copernicus GLO-30 بمقياس 1:1 | 30 مترًا أفقيًا، والتفاصيل الأصغر مولّدة |
| الطرق وأسماء المعالم | OpenStreetMap | المسار موثق. العرض والميول ملساء، والحواجز والجدران مولّدة |
| المباني | 8 مخططات من OpenStreetMap و68 من GlobalBuildingAtlas | 58 تصحيحًا و10 إضافات من الأطلس. بقية المواقع تقديرية وكذلك الواجهات والأدوار |
| منتزها بردان والدفرة | الحدود من OpenStreetMap | 22 موقعًا تقديريًا تحوّلت إلى مرافق للمنتزهين. لاسترجاع توزيع المباني الأصلي عطّل «تحديث المباني والمنتزهات» من إعدادات البداية |
| الغطاء النباتي | Sentinel-2 وESA WorldCover | 10 أمتار، وأماكن الأشجار مولّدة |
| سوق النفيعة | موقع السوق ووصف صاحب المشروع و11 صورة مرجعية ومقاطع لزوّار السوق | يضم مخطط اللعبة 36 دكانًا و29 مقطعًا للمشاة وخمسة سلالم فيها 62 درجة إجمالًا. الأبعاد والمواقع تقريبية |
| ممشى البن الخولاني | دبوس المزرعة من الدليل السياحي | يمتد الممر داخل اللعبة قرابة 207 أمتار. صُممت منعطفاته لتتبع التضاريس بين الحقول |

بحسب وصف صاحب المشروع، يخلو جانبا بيت الطايف من الدكاكين. وضعنا الرواق التجاري الثاني عند الفرع الأيسر قرب المدخل، وموقعه وطوله تقديريان. اللعبة لا تصلح للملاحة الفعلية.

## التشغيل من السورس

```sh
npm ci
npm start
```

| الأمر | النتيجة |
| --- | --- |
| `npm start` | يبني مجلد `site/` ويشغله محليًا |
| `npm test` | اختبارات السباق والعالم المفتوح |
| `npm run build` | مجلد `site/` للنشر، وملف `Fayfa Trails.html` الذي يعمل بدون اتصال |
| `npm run build:race` | ملف `Fayfa Rush.html` للسباق وحده |

ملفات العالم المفتوح في [src/world](src/world)، وواجهته في [app.mjs](src/app.mjs) و[app.html](src/app.html) و[app.css](src/app.css). لإعادة بناء البيانات الجغرافية راجع [geo/prepare.py](geo/prepare.py). المصادر والرخص في [ACKNOWLEDGMENTS](assets/ACKNOWLEDGMENTS.md).

### In English

Fayfa Trails is a drive and walk across a 24 km² map of Fayfa in Jazan. The original road graph is unchanged. Building updates use eight OSM and 68 GlobalBuildingAtlas footprints. Other sites, park furniture, storeys and the market are estimates. The bundled atlas data is for noncommercial use. Disabling the update restores the old residential layout. The updated market remains available in both modes.

### Rebuilding the map and the optional exports

The checked-in layers and Blender exports suffice for `npm ci`, `npm test` and `npm run build`. The standalone HTML does not need a server. The following optional commands run at the project root. Blender 5.3 was used for the separate, simplified, editable map. In-game terrain and materials are rendered in WebGL.

```sh
node geo/survey.mjs ../map.json --preview
blender --background --factory-startup --python blender/map.py -- ../map.json ../Fayfa-Map.blend
node geo/earth.mjs ../Fayfa-Earth.kml
```

To regenerate the footprint layers, first run `node geo/survey.mjs ../original.json` without the preview flag. Supply the [LoD1 tile](https://data.source.coop/tge-labs/globalbuildingatlas-lod1/e040_n20_e045_n15.parquet) as `../gba.parquet`. Run `python geo/outlines.py ../gba.parquet ../original.json` with DuckDB and Shapely 2.1+ and repeat the checks and exports. See [asset licences](assets/ACKNOWLEDGMENTS.md). Existing Blender source scenes and export scripts for wheels and planting live in `blender/`. Source-wide MIT licensing applies to the program code, with the listed media and data under their respective terms.

---

# سباق فيفاء · Fayfa Rush

[العب الآن](https://fayfa-rush.n200n.chatgpt.site/) · [نزّل اللعبة](https://github.com/n201n/fayfa-rush/releases/latest/download/Fayfa-Rush.html) · [نزّل السورس ZIP](https://github.com/n201n/fayfa-rush/archive/refs/heads/main.zip) · [English](#english)

سباق سيارات في جبال فيفاء بمنطقة جازان. تسابق على طريق جبلي متخيّل بطول 6.78 كم، وجرّب الصعود أو النزول ضد خمسة منافسين أو حاول تحطيم أفضل وقت لك. بُنيت التضاريس من بيانات ارتفاعات المنطقة، وصُممت المنعطفات والقرى للعبة.

![سباق فيفاء في المتصفح، مع انعكاس السيارة على الطريق المبتل](docs/fayfa.jpg)

## العب مباشرة

على الجوال أو الآيباد، افتح [رابط اللعبة](https://fayfa-rush.n200n.chatgpt.site/) وأمسك الجهاز بالعرض. على الكمبيوتر، تقدر تنزّل ملف اللعبة وتفتحه بدون اتصال في متصفح يدعم WebGL 2. إذا ما سمعت صوتًا، المس أي مكان على الشاشة وتأكد أن الكتم غير مفعّل.

| الحركة | الكمبيوتر |
| --- | --- |
| التوجيه والتسارع والفرملة | الأسهم أو WASD |
| الانجراف والتسارع الإضافي | Space و Shift |
| تغيير الكاميرا | C أو الأرقام من 1 إلى 6 |
| تسجيل مقطع | O |
| إيقاف مؤقت | Esc |

## نزّل السورس وعدّل عليه

ثبّت [Node.js](https://nodejs.org/) بإصدار 22 أو أحدث. فك ضغط [ملف السورس](https://github.com/n201n/fayfa-rush/archive/refs/heads/main.zip) وافتح الطرفية داخل المجلد اللي فيه `package.json`، ثم شغّل الأمرين بالترتيب.

```sh
npm ci
npm start
```

افتح الرابط المحلي اللي يظهر في الطرفية. جرّب أول تعديل بتغيير اللون `#ff520e` في [قائمة ألوان السيارات](src/auto.mjs) إلى `#007f73`. احفظ الملف، حدّث الصفحة واختر اللون الأول في المرآب. لإيقاف الخادم اضغط `Ctrl+C`.

للتعديل بمساعدة الذكاء الاصطناعي، افتح مجلد المشروع كاملًا في محرر يدعم وكلاء البرمجة. ملف [AGENTS.md](AGENTS.md) يشرح للوكيل أوامر التشغيل، وأين يغيّر كل جزء، وكيف يتحقق من النتيجة. إذا ما قرأه المحرر تلقائيًا، أرفق الملف مع وصف التعديل المطلوب.

| إذا تبي تعدّل | ابدأ من |
| --- | --- |
| قيادة السيارة وسلوك المنافسين | [race.mjs](src/race.mjs) |
| تصميم الطريق والمنعطفات | [track.mjs](src/track.mjs) |
| الإضاءة والطقس | [light.mjs](src/light.mjs) |
| النصوص العربية والإنجليزية | [ui.mjs](src/ui.mjs) |
| أزرار اللمس واتجاه الجهاز | [handset.mjs](src/handset.mjs) |

شغّل `npm test` للتحقق من التعديلات و`npm run build:race` لإنتاج ملف `Fayfa Rush.html` يضم اللعبة وأصواتها ورسوماتها. الكود الأصلي متاح برخصة [MIT](LICENSE). راجع [مصادر الملفات](assets/ACKNOWLEDGMENTS.md) و[رخص المكتبات والخطوط](licences/) عند إعادة التوزيع.

## English

Race through the Fayfa mountains of Jazan, Saudi Arabia, on a fictional 6.78 km course built around sampled elevation data. Drive uphill or downhill, race five opponents or chase a personal best. Switch from Arabic to English in the main menu.

[Play in a browser](https://fayfa-rush.n200n.chatgpt.site/) · [Download the offline game](https://github.com/n201n/fayfa-rush/releases/latest/download/Fayfa-Rush.html) · [Download the source](https://github.com/n201n/fayfa-rush/archive/refs/heads/main.zip)

![A pack of cars climbing a wet mountain road in Fayfa Rush](docs/race.jpg)

### Run locally

Use Node.js 22 or newer and a WebGL 2 browser. Clone the repository, or extract the source ZIP and run the last two commands in the folder containing `package.json`.

```sh
git clone https://github.com/n201n/fayfa-rush.git
cd fayfa-rush
npm ci
npm start
```

Open the local URL printed in the terminal. Save an edit in `src/` and refresh the browser to rebuild. Try changing the first colour in [the paint list](src/auto.mjs) and selecting it in the garage. Stop the server with `Ctrl+C`. The game assets are included. No API key, account or external service is required for local play.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the simulation, asset, control and interface checks. |
| `npm run dev` | Write `site-debug/` with `window.trails` and `window.game` available for inspection. |
| `npm run build:race` | Write a portable `Fayfa Rush.html` with the game, media, fonts and notices embedded. |

Read the [gameplay and development guide](docs/GUIDE.md) for controls, recording, terrain generation and rendering. The [coding agent guide](AGENTS.md) maps changes to files and describes how to test them.

### Licensing

The original game code is available under the [MIT License](LICENSE). The [media credits](assets/ACKNOWLEDGMENTS.md) identify the source recordings, scans, elevation data and their terms. Keep the attributions with copies of the game, including the two CC BY 4.0 engine recordings. Three.js and the fonts have [their own notices](licences/).
