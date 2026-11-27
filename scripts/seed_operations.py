"""Append a realistic operational dataset to the local FoodOrder Compose database."""

from collections import Counter, defaultdict
from datetime import datetime, time, timedelta, timezone
import hashlib
import json
import math
from pathlib import Path
import random
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]
PSQL = ["docker", "compose", "exec", "-T", "database", "psql", "-X", "-U",
        "foodorder", "-d", "foodorder", "-v", "ON_ERROR_STOP=1"]
PREFIX = "ops26-"
MARKER = PREFIX + "import"
WIB = timezone(timedelta(hours=7))
RNG = random.Random(267119)
HOURS = {
    "Nusantara": (8, 21), "Korea": (11, 21), "Jepang": (11, 22),
    "Western": (10, 22), "Italia": (11, 22), "Sehat": (8, 20),
    "Kopi & Roti": (7, 20), "Dessert": (10, 21), "Timur Tengah": (10, 22),
    "Tionghoa": (8, 21), "Asia Tenggara": (10, 21),
}

# Coordinates represent neighborhoods. Street numbers and contact details are synthetic.
NEIGHBORHOODS = [
    ("Kemang", "Jakarta Selatan", "Jl. Kemang Selatan", -6.262, 106.813),
    ("Cipete", "Jakarta Selatan", "Jl. Cipete Raya", -6.278, 106.798),
    ("Tebet", "Jakarta Selatan", "Jl. Tebet Barat Dalam", -6.229, 106.848),
    ("Pancoran", "Jakarta Selatan", "Jl. Pancoran Barat", -6.247, 106.841),
    ("Cikajang", "Jakarta Selatan", "Jl. Cikajang", -6.237, 106.809),
    ("Panglima Polim", "Jakarta Selatan", "Jl. Panglima Polim V", -6.252, 106.792),
    ("Menteng", "Jakarta Pusat", "Jl. Cikini Raya", -6.190, 106.839),
    ("Bendungan Hilir", "Jakarta Pusat", "Jl. Bendungan Hilir", -6.213, 106.812),
    ("Karet", "Jakarta Selatan", "Jl. Karet Pedurenan", -6.225, 106.830),
    ("Rawamangun", "Jakarta Timur", "Jl. Balai Pustaka", -6.199, 106.891),
    ("Cikoko", "Jakarta Selatan", "Jl. Cikoko Barat", -6.244, 106.855),
    ("Palmerah", "Jakarta Barat", "Jl. Palmerah Barat", -6.209, 106.796),
    ("Cilandak", "Jakarta Selatan", "Jl. Terogong Raya", -6.290, 106.793),
    ("Pasar Minggu", "Jakarta Selatan", "Jl. Raya Ragunan", -6.284, 106.836),
    ("Matraman", "Jakarta Timur", "Jl. Kayu Manis", -6.203, 106.862),
    ("Grogol", "Jakarta Barat", "Jl. Dr. Muwardi", -6.165, 106.786),
    ("Sunter", "Jakarta Utara", "Jl. Danau Sunter Utara", -6.139, 106.873),
    ("Tanah Abang", "Jakarta Pusat", "Jl. K.H. Mas Mansyur", -6.201, 106.811),
]

# name | cuisine | neighborhood index | cover photo | price level | description
RESTAURANTS = """Rantang Kemang|Nusantara|0|nasi|1|Lauk rumahan dengan porsi satu orang dan paket rantang untuk makan bersama.
Teras Sambal Kecombrang|Nusantara|1|chicken|2|Ayam, ikan dan sambal racikan harian dari dapur kecil di Cipete.
Warung Lada Ireng|Nusantara|2|beef|1|Menu Jawa dengan bumbu lada, sayur lodeh dan lauk yang berganti mengikuti stok pasar.
Pawon Cikoko|Nusantara|10|satay|1|Sate dan lauk bakar arang, dengan pilihan sambal terpisah untuk pengantaran.
Lauk Pagi Ragunan|Nusantara|13|nasi|1|Nasi dan lauk sarapan disiapkan sejak pagi, cocok dibawa ke kantor.
Kedai Rasa Terogong|Nusantara|12|chicken|2|Paket ayam bakar dan lauk pendamping untuk makan siang keluarga.
Mandu & Banchan|Korea|4|korean|2|Dapur Korea dengan mandu panggang, mangkuk nasi dan banchan musiman.
Janchi Tebet|Korea|2|bowl|2|Hidangan Korea rumahan dengan jjigae, kimchi dan paket makan siang.
Nori di Polim|Jepang|5|sushi|2|Sushi roll, donburi dan lauk goreng dengan saus yang dikemas terpisah.
Kumo Donburi|Jepang|8|bowl|2|Mangkuk nasi dengan pilihan protein panggang, acar dan sayur segar.
Ume Dapur Cikini|Jepang|6|noodle|3|Comfort food Jepang, dari udon berkaldu sampai paket karaage untuk berbagi.
Sela Burger|Western|3|burger|2|Smash burger dan sandwich ayam dengan saus racikan rumah.
Roast & Stack|Western|11|burger|2|Burger, roti panggang dan kentang berbumbu untuk makan malam santai.
Forno Benhil|Italia|7|pizza|3|Pizza oven batu dan pasta segar dengan topping sederhana.
Farina Cikini|Italia|6|pasta|3|Pasta yang dibuat dalam batch kecil, dengan saus yang dimasak setiap pagi.
Kebun di Mangkuk|Sehat|12|salad|2|Mangkuk sayur musiman, protein panggang dan dressing yang bisa dipilih.
Dapur Legum|Sehat|8|bowl|2|Menu praktis tinggi serat berbahan kacang, biji-bijian dan sayur panggang.
Seduh Sebelah|Kopi & Roti|2|coffee|1|Kedai kopi lingkungan dengan roti panggang dan minuman susu dingin.
Ruang Fermentasi|Kopi & Roti|7|toast|2|Pastry mentega, sourdough dan kopi untuk sarapan atau camilan sore.
Piring Gula|Dessert|4|dessert|2|Puding, kue potong dan kotak camilan manis yang disiapkan dalam batch kecil.
Nara Manis|Dessert|15|dessert|2|Kue berbasis cokelat, buah dan teh, tersedia per potong atau untuk berbagi.
Zaitun & Bara|Timur Tengah|0|beef|3|Nasi berbumbu, ayam panggang dan roti pipih dengan cocolan buatan dapur.
Dapur Lada Sichuan|Tionghoa|16|noodle|2|Mi dan nasi tumis dengan pilihan minyak cabai serta lauk pendamping.
Wajan Kayu Manis|Asia Tenggara|14|noodle|2|Mi tumis, nasi aromatik dan lauk berempah dari dapur Asia Tenggara.
Nasi Ulam Matraman|Nusantara|14|nasi|1|Nasi ulam, semur dan lauk kering untuk santap pagi.
Atap Dim Sum|Tionghoa|9|bowl|2|Kukusan kecil dengan pangsit dan roti isi untuk pesanan satuan atau sekotak.
Lemon Basil Cilandak|Asia Tenggara|12|salad|2|Mangkuk nasi, salad herba dan minuman segar.
Minyak Wijen Sunter|Tionghoa|16|noodle|2|Mi rumahan dan lauk wajan untuk makan siang keluarga."""

# Each cuisine has its own mains, sides and choices, plus a shared drinks list.
MENUS = {
    "Nusantara": """Ayam Bakar Bumbu Rujak|Ayam dibakar setelah diungkep santan dan cabai, disajikan dengan nasi.|chicken|36000
Nasi Cumi Cabai Hijau|Cumi asin ditumis dengan cabai hijau, nasi hangat dan irisan mentimun.|nasi|39000
Ikan Suwir Kemangi|Ikan suwir berbumbu kuning dengan kemangi segar dan nasi putih.|nasi|35000
Nasi Daging Lada Hitam|Irisan sapi ditumis bersama bawang bombai dan lada hitam.|beef|46000
Nasi Ayam Serundeng|Ayam goreng ungkep dengan kelapa sangrai, sambal dan lalapan.|chicken|34000
Nasi Uduk Telur Balado|Nasi uduk santan, telur balado, bihun dan bawang goreng.|nasi|26500
Sate Ayam Bumbu Kacang|Delapan tusuk sate bakar arang dengan bumbu kacang dan lontong.|satay|37000
Soto Betawi Daging|Kuah susu dan rempah dengan potongan daging, tomat dan emping.|beef|49000
Nasi Liwet Teri Medan|Nasi gurih dengan teri tumis, daun kemangi dan tahu goreng.|nasi|29000
Ayam Geprek Sambal Ijo|Paha ayam tepung digeprek dengan sambal hijau, nasi dan lalap.|chicken|32500
Tempe Mendoan|Tempe tipis dengan adonan daun bawang dan cocolan kecap cabai.|chicken|15500
Perkedel Jagung|Jagung manis dan seledri digoreng dalam porsi tiga buah.|fries|14500
Urap Sayur|Kacang panjang, taoge dan bayam dengan parutan kelapa berbumbu.|salad|18000
Nasi Daun Jeruk|Nasi putih hangat dengan irisan daun jeruk dan bawang goreng.|nasi|11000""",
    "Korea": """Dakgalbi Rice Bowl|Ayam tumis gochujang, kol dan ubi di atas nasi hangat.|korean|49000
Kimchi Jjigae|Sup kimchi dengan tahu, daun bawang dan irisan daging sapi.|korean|56000
Japchae Sapi|Soun ubi dengan paprika, jamur, bayam dan irisan sapi.|noodle|49500
Dakgangjeong|Ayam goreng garing dengan saus bawang putih manis pedas.|chicken|47500
Gimbap Sayur|Gulungan nasi dan rumput laut isi bayam, telur dan acar lobak.|sushi|34000
Buldak Keju|Ayam saus pedas dengan keju leleh dan nasi putih.|korean|59000
Tumis Bulgogi Jamur|Irisan sapi dan jamur ditumis dengan saus pir dan kecap.|beef|64000
Kongnamul Bibimbap|Nasi, taoge berbumbu, bayam, telur dan gochujang terpisah.|bowl|47000
Mandu Ayam|Pangsit ayam dan kucai dipanggang, disajikan dengan saus cuka.|chicken|29000
Pajeon Daun Bawang|Pancake daun bawang yang renyah di pinggir, dengan kecap wijen.|korean|33000
Kimchi Sawi|Sawi putih fermentasi dengan cabai Korea dan bawang putih.|salad|16000
Oi Muchim|Mentimun dingin dengan daun bawang, cuka beras dan wijen.|salad|16000""",
    "Jepang": """Chicken Nanban Don|Ayam goreng berlapis saus nanban dan tartar telur di atas nasi.|bowl|48000
Gyudon Jahe|Irisan sapi dan bawang bombai dalam kuah dashi ringan.|beef|62000
Miso Butter Udon|Udon dengan kuah miso, mentega, jagung dan daun bawang.|noodle|49000
Katsu Kari Jepang|Ayam katsu, nasi hangat dan kari kentang wortel.|chicken|54500
Salmon Aburi Roll|Gulungan delapan potong dengan salmon bakar ringan dan mentimun.|sushi|72000
Torikatsu Sando|Roti susu isi ayam katsu, kol iris dan saus tonkatsu.|toast|45000
Tofu Teriyaki Don|Tahu panggang, brokoli dan nori di atas nasi dengan saus teriyaki.|bowl|40500
Niku Udon|Udon kuah dashi bening dengan irisan sapi dan daun bawang.|noodle|59000
Gyoza Ayam|Lima pangsit ayam dan kol dengan saus cuka dan shoyu.|chicken|32000
Edamame Garam Laut|Edamame kukus dengan taburan garam laut kasar.|salad|21000
Karaage Jahe|Potongan paha ayam marinasi bawang putih dan jahe.|chicken|37000
Onigiri Tuna Mayo|Nasi kepal rumput laut dengan isian tuna mayo.|sushi|24000""",
    "Western": """Smash Burger Bawang Karamel|Patty panggang datar, cheddar dan bawang karamel di bun kentang.|burger|53000
Crispy Ranch Chicken|Sandwich paha ayam renyah, selada dan saus ranch.|burger|46500
Mushroom Swiss Melt|Burger sapi dengan jamur tumis, keju Swiss dan mayo lada.|burger|64000
BBQ Pulled Beef Bun|Daging sapi suwir saus BBQ dengan acar mentimun.|burger|63000
Jalapeño Cheese Burger|Patty sapi, cheddar dan jalapeño acar di bun panggang.|burger|57500
Buttermilk Chicken Plate|Ayam marinasi buttermilk dengan kentang dan coleslaw.|chicken|61000
Grilled Cheese & Tomato|Sourdough panggang isi cheddar dan tomat panggang.|toast|39000
Chicken Caesar Wrap|Ayam panggang, romaine dan saus Caesar dalam tortilla.|salad|47000
Garlic Parmesan Fries|Kentang goreng dengan parmesan parut dan mentega bawang.|fries|29000
Onion Rings|Irisan bawang bombai berbalut tepung dengan saus mustard.|fries|26000
Apple Coleslaw|Salad kol dingin dengan apel, wortel dan dressing yoghurt.|salad|20000
Potato Wedges Paprika|Kentang iris tebal dibumbui paprika asap dan garam laut.|fries|24000""",
    "Italia": """Pizza Bianca Funghi|Pizza saus putih dengan jamur, mozzarella dan thyme.|pizza|85000
Pizza Sapi Panggang|Pizza saus tomat dengan sapi panggang tipis dan bawang merah.|pizza|98000
Pizza Pollo Pesto|Pizza basil pesto dengan ayam, tomat ceri dan mozzarella.|pizza|89000
Rigatoni Amatriciana|Rigatoni saus tomat pedas dengan smoked beef dan pecorino.|pasta|69000
Fettuccine Jamur|Fettuccine dengan jamur tumis, krim dan parmesan.|pasta|68000
Penne Arrabbiata|Penne saus tomat dengan cabai, bawang putih dan peterseli.|pasta|57000
Orecchiette Brokoli|Pasta kuping dengan brokoli, minyak zaitun dan remah panggang.|pasta|64000
Risotto Ayam Lemon|Risotto kaldu ayam dengan lemon dan parmesan.|bowl|72000
Focaccia Rosemary|Roti panggang minyak zaitun dengan rosemary dan garam.|toast|22500
Arancini Mozzarella|Bola risotto goreng isi mozzarella dengan saus tomat.|fries|34000
Caprese Tomat Ceri|Tomat ceri, mozzarella, basil dan minyak zaitun extra virgin.|salad|39000
Tiramisu Kopi|Ladyfinger, espresso dan mascarpone dengan taburan kakao.|dessert|43000""",
    "Sehat": """Bowl Ayam Lemon & Quinoa|Quinoa, ayam lemon, tomat ceri dan kol ungu.|bowl|49000
Tempe Miso Grain Bowl|Tempe panggang miso dengan beras merah, buncis dan wijen.|bowl|41500
Salad Tuna Kacang Putih|Tuna, kacang putih, romaine dan dressing lemon.|salad|52500
Bowl Udang Sambal Jeruk|Udang panggang, nasi pandan, jagung dan sambal jeruk.|bowl|59000
Tofu Sesame Crunch|Tahu panggang, nasi merah, kol dan dressing wijen.|bowl|43000
Roasted Pumpkin Salad|Labu panggang, arugula, kacang arab dan feta.|salad|47000
Ayam Yogurt Herba|Ayam marinasi yoghurt dengan ubi panggang dan selada.|chicken|51500
Bowl Lentil Tomat|Lentil berbumbu, tomat dan cacahan timun dengan nasi cokelat.|bowl|44000
Hummus Kacang Arab|Hummus dengan minyak zaitun dan roti pipih panggang.|toast|28500
Jagung Bakar Lada|Jagung panggang, lada hitam dan perasan jeruk nipis.|salad|20500
Sup Labu Jahe|Sup lembut dari labu panggang, jahe dan kaldu sayuran.|bowl|32500
Salad Timun Wijen|Timun segar, edamame dan saus wijen panggang.|salad|22000""",
    "Kopi & Roti": """Kopi Susu Pandan|Espresso, susu segar dan sirup pandan racikan kedai.|coffee|26000
Cold Brew Jeruk|Kopi seduh dingin dengan kulit jeruk dan sedikit gula.|coffee|29000
Latte Aren Oat|Espresso dan susu oat dengan gula aren cair.|coffee|34000
Cappuccino Kayu Manis|Espresso, foam susu dan kayu manis bubuk.|coffee|30000
Mocha Cokelat Hitam|Espresso dengan butiran cokelat hitam dan susu.|coffee|33000
Flat White|Dua shot espresso dengan lapisan susu tipis dan halus.|coffee|32000
Kouign-Amann|Pastry mentega berlapis karamel tipis, dipanggang pagi hari.|toast|28000
Sourdough Selai Nanas|Roti sourdough panggang dengan mentega dan selai nanas rumah.|toast|31000
Croissant Almond|Croissant panggang ulang dengan isian frangipane dan almond iris.|toast|35000
Focaccia Telur & Keju|Focaccia hangat isi telur lipat dan keju.|toast|39000
Banana Bread Kenari|Kue pisang potong dengan kenari sangrai.|dessert|23000
Brioche Kayu Manis|Brioche lembut dengan isian mentega kayu manis.|toast|27000""",
    "Dessert": """Basque Cheesecake Vanila|Cheesecake panggang dengan permukaan gosong tipis dan bagian tengah lembut.|dessert|42000
Puding Karamel Gula Aren|Puding susu dingin dengan karamel gula aren pahit manis.|dessert|28000
Chocolate Tart Ganache|Tart cokelat pekat dalam kulit pastry mentega.|dessert|39000
Bolkus Pandan Kelapa|Bolu kukus pandan dengan krim santan dan kelapa sangrai.|dessert|32000
Brownies Garam Laut|Brownies lembap dengan cokelat hitam dan garam laut.|dessert|31000
Strawberry Shortcake|Bolu vanila dengan potongan stroberi dan krim segar.|dessert|45000
Tiramisu Earl Grey|Bolu teh Earl Grey dengan mascarpone beraroma jeruk.|dessert|42000
Panna Cotta Markisa|Krim susu lembut dan saus markisa asam segar.|dessert|33000
Cookies Cokelat Kenari|Tiga cookies mentega dengan potongan cokelat dan kenari.|dessert|29000
Sablé Wijen Hitam|Biskuit mentega dengan wijen hitam sangrai.|dessert|24000
Roti Susu Karamel|Roti susu panggang dengan olesan karamel di tengah.|toast|27000
Donat Gula Kayu Manis|Dua donat lembut dengan taburan gula dan kayu manis.|dessert|23000""",
    "Timur Tengah": """Nasi Mandhi Ayam|Beras basmati berbumbu dengan ayam panggang dan acar.|chicken|58000
Kofta Sapi Panggang|Sapi cincang berbumbu jinten dengan nasi dan yoghurt.|beef|65000
Shawarma Ayam|Roti pipih isi ayam berbumbu, acar dan saus bawang.|toast|42000
Mujaddara|Nasi dengan lentil, bawang karamel dan yoghurt tawar.|bowl|38500
Shish Taouk|Ayam panggang marinasi lemon dengan salad herba.|satay|57000
Falafel Wrap|Roti pipih isi falafel, tomat, acar dan tahini.|toast|39500
Nasi Kabsah Sapi|Nasi rempah dengan daging sapi, kismis dan bawang goreng.|beef|74000
Salad Fattoush|Tomat, timun dan selada dengan sumac serta roti renyah.|salad|32000
Baba Ganoush|Terung bakar, tahini dan lemon dengan roti pipih.|toast|28000
Kentang Harra|Kentang tumis pedas, ketumbar dan perasan jeruk lemon.|fries|29000
Hummus Paprika|Kacang arab halus, tahini dan paprika asap.|bowl|31000
Baklava Pistachio|Pastry tipis isi pistachio dengan sirup jeruk.|dessert|34000""",
    "Tionghoa": """Mi Ayam Minyak Bawang|Mi telur dengan ayam kecap, pokcoy dan minyak bawang.|noodle|34000
Nasi Sapi Saus Tiram|Sapi tumis saus tiram, kailan dan nasi putih.|beef|54500
Dan Dan Mian|Mi dengan saus wijen pedas, daging cincang dan kacang.|noodle|46500
Mapo Tahu Sapi|Tahu lembut dengan sapi cincang, lada Sichuan dan nasi.|bowl|47500
Nasi Hainan Ayam|Nasi kaldu jahe dengan ayam kukus dan cabai terpisah.|nasi|42000
Kwetiau Sapi Wajan|Kwetiau tumis api besar dengan sapi, kucai dan taoge.|noodle|48500
Ayam Kung Pao|Ayam tumis cabai kering, paprika, daun bawang dan mete.|chicken|49000
Mi Kuah Pangsit|Mi tipis dengan pangsit ayam dan kuah daun bawang.|noodle|41000
Hakau Udang|Empat pangsit kukus isi udang dengan kulit bening.|bowl|33000
Bakpao Ayam Kecap|Dua bakpao lembut dengan isian ayam kecap manis.|toast|24500
Pangsit Goreng Kucai|Pangsit ayam goreng dengan kucai dan cocolan cabai.|chicken|26000
Kailan Bawang Putih|Kailan tumis dengan bawang putih cincang.|salad|24000""",
    "Asia Tenggara": """Pad Thai Udang|Mi beras tumis dengan udang, asam jawa, tauge dan kacang.|noodle|55000
Nasi Ayam Kemangi Thai|Ayam cincang tumis cabai dan kemangi dengan telur mata sapi.|nasi|47000
Laksa Ayam Santan|Mi dalam kuah santan berbumbu serai dengan ayam suwir.|noodle|49000
Nasi Lemak Ayam|Nasi santan dengan ayam goreng, teri, kacang dan sambal.|nasi|46000
Bun Ga Serai|Bihun dingin, ayam panggang serai, selada dan acar wortel.|salad|49500
Kari Hijau Tahu|Tahu dan terung dalam kari hijau santan dengan nasi.|bowl|42000
Mi Goreng Sambal Belacan|Mi wajan dengan udang, sayur dan sambal belacan.|noodle|48000
Nasi Sapi Lada & Jeruk|Irisan sapi lada hitam dengan jeruk nipis dan daun ketumbar.|beef|54000
Gỏi Cuốn Sayur|Tiga gulung kertas beras berisi sayur, bihun dan herba.|salad|27000
Sate Ayam Serai|Enam tusuk ayam berbumbu serai dengan cocolan kacang.|satay|34000
Tahu Goreng Saus Asam|Tahu renyah dengan saus asam manis dan ketimun.|chicken|23000
Ketan Mangga|Ketan santan dengan mangga dan wijen sangrai.|dessert|39000""",
}

DRINKS = """Teh Melati Dingin|Teh melati seduh dengan pilihan kadar gula.|drink|12500
Es Serai Jeruk Nipis|Serai, jeruk nipis dan sedikit gula tebu.|drink|18000
Soda Markisa|Markisa asam manis dengan soda dan irisan lemon.|drink|23000
Teh Hitam Leci|Teh hitam dingin dengan leci dan sirup ringan.|drink|20500
Infused Water Lemon|Air dingin dengan lemon dan daun mint.|drink|14500
Teh Oolong Persik|Oolong dingin dengan persik dan sedikit gula.|drink|22000
Es Asam Gula Aren|Minuman asam jawa dingin dengan gula aren.|drink|16500
Cokelat Susu Dingin|Susu segar dengan kakao dan cokelat hitam.|drink|27000
Teh Chamomile|Chamomile seduh dengan irisan lemon terpisah.|drink|19000"""

FIRST = """Adit Aditya Agatha Akbar Alif Alika Amanda Andra Anindya Ardi Arief Arini Arum Aulia
Ayunda Bintang Bram Cahya Cantika Chandra Cinthia Daffa Dania Denny Desi Devan Dian Dinda Dwi
Ega Elang Emil Erwin Fani Fathan Febri Felicia Fikri Firda Fitri Galih Gita Haikal Hanif Hendra
Icha Ida Ihsan Ilham Ina Iqbal Irfan Intan Ismi Jalu Jeffry Johan Karin Kartika Kinan Lia Lintang
Lisa Lukman Marsha Mega Melati Mirna Nada Najwa Naufal Naya Niken Nina Nisa Novi Nurul Oki Petra
Prita Radit Raka Rara Ratih Reza Rio Rizka Rudi Salsa Salma Sandi Satrio Sekar Shafa Tania Theo
Tiara Tika Tio Tuti Vania Winda Wisnu Yogi Yosef Yulia Zahra Zidan""".split()
LAST = """Adinata Adiningsih Adiputra Agustina Aksara Ananda Ariani Arifin Arimbawa Astuti Aziza
Baskara Cahyadi Danendra Dewantara Dewanti Fadillah Fadli Gunadi Gunawan Hadi Halim Hamid Hananto
Handayani Hardi Hartadi Hartanto Herlina Hidayat Irawan Iskandar Kamila Kencana Kusuma Kurnia
Kusumawati Laksana Lestari Mahendra Maheswari Maulana Mulya Mulyani Nugraha Nurdin Oktaviani
Pambudi Pamungkas Paramita Permana Praba Praja Pranata Prasetya Pratama Priambodo Purnama Putra
Putri Ramadhan Ramli Rasyid Rinaldi Santoso Sasmita Setiawan Simanjuntak Situmorang Soedjono Sugiarto
Suharto Sukma Sulaiman Surya Sutanto Syah Tanjung Utama Utami Wardana Wicaksono Widiastuti
Widyatama Wulandari Yulianto Yusuf""".split()

ADDRESS_NOTES = {
    "Rumah": ["Bel warna hitam di samping pagar.", "Titip di teras jika hujan.",
              "Rumah satu tingkat, pagar kayu.", "Masuk dari jalan samping pos.",
              "Letakkan di bangku dekat pintu.", "Boleh titip ke satpam kompleks."],
    "Kantor": ["Antar ke lobi utama, saya turun.", "Bisa dititip ke resepsionis.",
               "Pakai pintu masuk pengantaran di sisi kiri.", "Lobi belakang dekat parkir motor."],
    "Apartemen": ["Titip di meja paket lobi.", "Ketuk pintu lobi, bel sedang mati.",
                  "Turun di area penjemputan Tower B.", "Saya ambil di rak pengantaran lobi."],
    "Kos": ["Masuk gang di sebelah toko kelontong.", "Titip dekat pintu masuk.",
            "Rumah kos berpagar biru, kamar di lantai dua."],
}

REVIEW_TEXT = {
    5: ["{dish} sampai hangat. Kemasan rapi dan sausnya aman sampai rumah.",
        "Pesan {dish} buat makan siang di kantor. Porsinya cukup dan datang sebelum istirahat habis.",
        "Ini kedua kalinya pesan {dish}. Rasanya konsisten, catatan saya juga dibaca.",
        "Suka {dish} di sini. Bumbunya terasa dan gak berlebihan.",
        "Tadi pesan {dish} buat makan bareng. Sampai lengkap, bungkusnya gampang dibagi.",
        "{dish} enak banget. Pengiriman sore ini juga lebih cepat dari perkiraan.",
        "Coba {dish} setelah rekomendasi teman. Besok bisa jadi pesan lagi."],
    4: ["{dish} enak dan porsinya pas. Cuma pengantaran tadi agak lama.",
        "Suka rasanya, tapi {dish} sudah agak dingin ketika sampai.",
        "{dish} sesuai pesanan. Lain kali mungkin saya ambil porsi yang lebih besar.",
        "Senang sausnya ditaruh terpisah. {dish} enak, agak asin sedikit buat saya.",
        "Pesanan lengkap. {dish} cukup oke, minumannya sedikit terlalu manis."],
    3: ["{dish} rasanya oke, tapi jarak dari siap sampai tiba cukup lama.",
        "Porsi {dish} lebih kecil dari yang saya bayangkan. Pengemasan cukup rapi.",
        "Catatan untuk {dish} sepertinya terlewat, tapi makanannya sampai lengkap."],
    2: ["{dish} datang dingin dan sausnya tumpah sedikit di kertas pembungkus.",
        "Pesanan {dish} sampai jauh lebih lama dari perkiraan, akhirnya harus dihangatkan lagi."],
    1: ["Salah satu kotak penyok dan {dish} tumpah di dalam tas pengantaran."],
}

FLOW = ["PENDING_PAYMENT", "PENDING_RESTAURANT", "CONFIRMED", "PREPARING",
        "READY_FOR_PICKUP", "ON_DELIVERY", "COMPLETED"]
MESSAGES = {
    "PENDING_PAYMENT": ("Pesanan dibuat", "Selesaikan pembayaran sebelum batas waktu."),
    "PENDING_RESTAURANT": ("Pembayaran diterima", "Pesanan sudah dibayar dan menunggu konfirmasi dapur."),
    "CONFIRMED": ("Pesanan dikonfirmasi", "Dapur sudah menerima pesanan Anda."),
    "PREPARING": ("Dapur sedang memasak", "Pesanan sedang disiapkan."),
    "READY_FOR_PICKUP": ("Pesanan siap dijemput", "Pesanan sudah dikemas dan menunggu penjemputan."),
    "ON_DELIVERY": ("Pesanan dalam perjalanan", "Pesanan telah dijemput untuk diantar."),
    "COMPLETED": ("Pesanan selesai", "Pesanan sudah diantar. Terima kasih sudah memesan."),
    "REJECTED": ("Pesanan ditolak restoran", "Pesanan tidak dapat diproses."),
    "CANCELLED": ("Pesanan dibatalkan", "Pembatalan pesanan sudah dicatat."),
    "PAYMENT_EXPIRED": ("Pembayaran tidak selesai", "Silakan buat pesanan baru jika masih ingin melanjutkan."),
}

TABLES = {
    "food_categories": "id name emoji sort_order active",
    "restaurants": "id name description category address area image rating review_count price_level eta opening_hours is_open status latitude longitude radius_km created_at",
    "users": "id name email phone password_hash role restaurant_id status verified created_at",
    "addresses": "id user_id label recipient phone address notes area latitude longitude is_default",
    "menu_categories": "id restaurant_id name sort_order active",
    "menu_items": "id restaurant_id category_id name description price image available archived popular variants addons created_at",
    "promotions": "id code type value max_discount minimum quota used per_user_limit restaurant_id customer_id starts_at ends_at active",
    "carts": "user_id restaurant_id updated_at",
    "cart_items": "id user_id menu_item_id quantity note variant addons",
    "orders": "id order_number customer_id restaurant_id status payment_status items address_snapshot totals promo_snapshot total idempotency_key created_at updated_at expires_at restaurant_deadline",
    "order_history": "id order_id from_status to_status actor_id note created_at",
    "payments": "id order_id provider provider_reference amount status method paid_at created_at",
    "payment_events": "id payment_id event_id status payload created_at",
    "refunds": "id payment_id amount reason status provider_reference created_at",
    "promotion_usage": "id promotion_id user_id order_id discount",
    "notifications": "id user_id event_key title message order_id read_at created_at",
    "reviews": "id order_id restaurant_id user_id rating comment created_at",
    "audit_logs": "id actor_id action entity_type entity_id before_data after_data created_at",
    "background_jobs": "id job_type payload dedupe_key status attempts last_error available_at created_at completed_at",
}


def psql(sql):
    result = subprocess.run(PSQL + ["-Atq"], cwd=ROOT, input=sql.encode("utf-8"),
                            capture_output=True, check=False)
    if result.returncode:
        raise SystemExit(result.stderr.decode("utf-8", errors="replace"))
    return result.stdout.decode("utf-8").strip()


def query_json(sql):
    return json.loads(psql(sql))


def key(kind, *parts):
    return PREFIX + kind + "-" + "-".join(map(str, parts))


def code_for(value):
    return hashlib.sha256(value.encode()).hexdigest()[:10].upper()


def picture(value):
    return f"/images/{value}.jpg"


def option(identifier, name, price, active=True):
    return dict(id=identifier, name=name, price=price, active=active)


def distance(restaurant, address):
    lat1, lat2 = map(math.radians, (restaurant["latitude"], address["latitude"]))
    lon = math.radians(address["longitude"] - restaurant["longitude"])
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(lon / 2) ** 2
    return 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def field(value):
    if value is None:
        return r"\N"
    if isinstance(value, datetime):
        value = value.isoformat()
    elif isinstance(value, (dict, list, bool)):
        value = json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str)
    return str(value).replace("\\", "\\\\").replace("\t", r"\t").replace("\n", r"\n").replace("\r", r"\r")


def build(reference):
    now = datetime.fromisoformat(reference["now"]).astimezone(WIB)
    settings = reference["settings"]
    rows = defaultdict(list)
    addresses = defaultdict(list)
    staff = defaultdict(list)
    menu = defaultdict(list)
    ratings = defaultdict(list)
    users = {}
    existing_ids = {item["id"] for item in reference["restaurants"]}
    restaurants = {}
    used_names = set()

    def put(table, *values):
        if len(values) != len(TABLES[table].split()):
            raise ValueError(f"Wrong number of fields for {table}")
        rows[table].append(dict(zip(TABLES[table].split(), values)))
        return rows[table][-1]

    def audit(actor, action, entity, identifier, before, after, at):
        put("audit_logs", key("audit", len(rows["audit_logs"])), actor, action, entity,
            identifier, before, after, at)

    def person(uid, role, joined, rid=None, status="ACTIVE", verified=True, name=None):
        while name is None or name in used_names:
            name = f"{RNG.choice(FIRST)} {RNG.choice(LAST)}"
        used_names.add(name)
        alias = re.sub(r"[^a-z.]", "", name.lower().replace(" ", "."))
        domain = RNG.choice(["kotakpos", "suratweb", "ruangmail", "jejaring"])
        if uid == key("customer", 1):
            domain = "kotakpos"
        phone = "08" + RNG.choice(["12", "13", "21", "52", "77", "78"]) + str(95000000 + len(users))
        users[uid] = put("users", uid, name, f"{alias}@{domain}.test", phone, reference["hash"],
                         role, rid, status, verified, joined)
        return users[uid]

    def address_for(user, loc, index, label):
        neighborhood, area, street, lat, lng = loc
        number = RNG.randint(2, 179)
        dwelling = {
            "Rumah": f"No. {number}{RNG.choice(['', '', 'A', 'B'])}",
            "Kantor": f"Kav. {number}, Lantai {RNG.randint(2, 19)}",
            "Apartemen": f"No. {number}, Unit {RNG.randint(2, 25)}{RNG.choice('ABCD')}",
            "Kos": f"Gang {RNG.choice(['II', 'III', 'V', 'VII'])} No. {number}",
        }[label]
        item = put("addresses", key("address", user["id"], index), user["id"], label, user["name"],
                   user["phone"], f"{street} {dwelling}, {neighborhood}, {area}",
                   RNG.choice(ADDRESS_NOTES[label] + ["", ""]), area,
                   round(lat + RNG.uniform(-0.009, 0.009), 6),
                   round(lng + RNG.uniform(-0.009, 0.009), 6), index == 0)
        addresses[user["id"]].append(item)

    def notification(uid, oid, event, title, message, at, delay=None):
        event_key = f"{oid}:{event}"
        payload = dict(user_id=uid, order_id=oid, event_key=event_key, title=title, message=message)
        jid = key("job", len(rows["background_jobs"]))
        if delay:
            put("background_jobs", jid, "NOTIFICATION", payload, f"{uid}:{event_key}",
                "PENDING", 0, None, at + delay, at, None)
        else:
            delivered = at + timedelta(seconds=RNG.randint(2, 10))
            read_at = delivered + timedelta(minutes=RNG.randint(1, 900))
            if read_at > now or RNG.random() < 0.10:
                read_at = None
            put("notifications", key("notification", len(rows["notifications"])), uid, event_key,
                title, message, oid, read_at, min(delivered, now))
            put("background_jobs", jid, "NOTIFICATION", payload, f"{uid}:{event_key}",
                "COMPLETED", RNG.choices([1, 2, 3], [96, 3, 1])[0], None, at, at, min(delivered, now))

    for index, (name, emoji) in enumerate([
        ("Timur Tengah", "🫓"), ("Tionghoa", "🥟"), ("Asia Tenggara", "🍛"),
    ], 10):
        if name not in reference["categories"]:
            put("food_categories", key("cuisine", index), name, emoji, index, True)
            audit("admin", "CATEGORY_CREATE", "food_category", key("cuisine", index), None,
                  {"name": name, "active": True}, now - timedelta(days=235))
    if "Dapur Virtual" not in reference["categories"]:
        put("food_categories", key("cuisine", 13), "Dapur Virtual", "🍽️", 13, False)

    for restaurant in reference["restaurants"]:
        restaurants[restaurant["id"]] = restaurant
    for index, line in enumerate(RESTAURANTS.splitlines(), 1):
        name, cuisine, loc, image, price_level, description = line.split("|")
        neighborhood, area, street, lat, lng = NEIGHBORHOODS[int(loc)]
        created = now - timedelta(days=RNG.randint(260, 470))
        status = {25: "PENDING", 26: "PENDING", 27: "REJECTED", 28: "SUSPENDED"}.get(index, "ACTIVE")
        if status in ("PENDING", "REJECTED"):
            created = now - timedelta(days=RNG.randint(3, 21))
        start, end = HOURS[cuisine]
        rid = key("restaurant", index)
        restaurants[rid] = put(
            "restaurants", rid, name, description, cuisine,
            f"{street} No. {RNG.randint(12, 158)}, {neighborhood}, {area}", area, picture(image),
            0, 0, int(price_level), RNG.randint(19, 43), f"{start:02}.00–{end:02}.00 WIB",
            status == "ACTIVE" and index not in (5, 11, 21), status, lat, lng,
            RNG.choice([7, 8, 9, 10, 12]), created,
        )
        audit("admin", "RESTAURANT_CREATE", "restaurant", rid, None,
              {"name": name, "status": "PENDING"}, created)
        if status != "PENDING":
            initial = "ACTIVE" if status == "SUSPENDED" else status
            audit("admin", "RESTAURANT_STATUS", "restaurant", rid, {"status": "PENDING"},
                  {"status": initial, "reason": "Verifikasi profil dan wilayah layanan"},
                  created + timedelta(days=2))
        if status == "SUSPENDED":
            audit("admin", "RESTAURANT_STATUS", "restaurant", rid, {"status": "ACTIVE"},
                  {"status": status, "reason": "Operasional cabang dihentikan sementara"},
                  now - timedelta(days=16))

    for user in reference["users"]:
        users[user["id"]] = user
        if user["restaurant_id"] is not None and user["status"] == "ACTIVE":
            staff[user["restaurant_id"]].append(user)
    for index in range(1, 521):
        uid = key("customer", index)
        joined = now - timedelta(days=RNG.randint(225, 500))
        user = person(uid, "CUSTOMER", joined, status="SUSPENDED" if index % 49 == 0 else "ACTIVE",
                      verified=index == 1 or RNG.random() < 0.87,
                      name="Nadira Larasati" if index == 1 else None)
        loc = NEIGHBORHOODS[0] if index == 1 else RNG.choice(NEIGHBORHOODS)
        label = "Rumah" if index == 1 else RNG.choices(["Rumah", "Apartemen", "Kos"], [65, 21, 14])[0]
        address_for(user, loc, 0, label)
        if index == 1 or RNG.random() < 0.49:
            address_for(user, RNG.choice(NEIGHBORHOODS), 1, "Kantor")
        if index == 1 or RNG.random() < 0.13:
            address_for(user, RNG.choice(NEIGHBORHOODS), 2, RNG.choice(["Rumah", "Apartemen", "Kos"]))
        if user["status"] == "SUSPENDED":
            audit("admin", "USER_STATUS", "user", uid, {"status": "ACTIVE"}, {"status": "SUSPENDED"},
                  now - timedelta(days=RNG.randint(3, 36)))
    for address in reference["addresses"]:
        addresses[address["user_id"]].append(address)

    for item in reference["menu"]:
        menu[item["restaurant_id"]].append(item)
    for slot, (rid, restaurant) in enumerate(restaurants.items(), 1):
        cuisine, status = restaurant["category"], restaurant["status"]
        originally_open = rid in existing_ids
        if originally_open and rid not in {f"r{i}" for i in range(1, 15)}:
            continue
        if cuisine not in MENUS:
            continue
        opened = (datetime.fromisoformat(restaurant["created_at"]) if originally_open
                  else restaurant["created_at"])
        manager = next((u for u in staff[rid] if u["role"] == "MANAGER"), None)
        if manager is None:
            manager = person(key("team", slot, 0), "MANAGER", opened, rid)
            staff[rid].append(manager)
        team_size = RNG.randint(3, 6) if status in ("ACTIVE", "SUSPENDED") else RNG.randint(1, 2)
        for index in range(1, team_size + 1):
            member = person(key("team", slot, index), "STAFF", opened, rid,
                            status="SUSPENDED" if index == team_size and slot % 5 == 0 else "ACTIVE")
            if member["status"] == "ACTIVE":
                staff[rid].append(member)
            audit(manager["id"], "STAFF_INVITE", "user", member["id"], None,
                  {"role": "STAFF", "restaurant_id": rid}, opened + timedelta(hours=index))
        main_title, side_title = {
            "Kopi & Roti": ("Kopi Racikan Kedai", "Roti & Pastry"),
            "Dessert": ("Kue Potong & Puding", "Biskuit & Roti"),
            "Jepang": ("Donburi, Udon & Sushi", "Lauk Kecil"),
            "Italia": ("Pizza & Pasta", "Antipasti & Hidangan Penutup"),
            "Sehat": ("Bowl & Salad", "Sayuran Pendamping"),
        }.get(cuisine, ("Hidangan Khas Dapur", "Lauk Pendamping"))
        titles = [main_title, side_title, "Teh & Seduhan", "Paket Makan Bersama", "Menu Musiman"]
        if cuisine in ("Dessert", "Kopi & Roti"):
            titles[3] = "Kotak untuk Berbagi"
        for group, title in enumerate(titles):
            put("menu_categories", key("menu-category", slot, group), rid, title,
                (4 if originally_open else 0) + group, group != 4 or slot % 3 != 0)
        dishes = [line.split("|") for line in MENUS[cuisine].splitlines()]
        main_count = len(dishes) - (6 if cuisine == "Kopi & Roti" else 4)
        drinks = RNG.sample([line.split("|") for line in DRINKS.splitlines()], RNG.randint(4, 7))
        combo_names = [
            ("Set Makan Siang Berdua", "Dua hidangan utama dan dua teh melati, dikemas terpisah."),
            ("Paket Satu Meja", "Tiga porsi dan dua lauk kecil untuk berbagi."),
            ("Bekal & Minum", "Satu porsi menu dapur dengan satu pilihan teh dingin."),
        ]
        if cuisine in ("Dessert", "Kopi & Roti"):
            combo_names = [
                ("Kotak Camilan Sore", "Empat potong pilihan dapur untuk dinikmati bersama."),
                ("Set Sela Kerja Berdua", "Dua minuman seduh dan dua camilan dari etalase."),
                ("Kotak Rapat Pagi", "Enam pilihan roti atau kue potong dalam satu kotak."),
            ]
        price_factor = RNG.choice([0.95, 1, 1, 1.05, 1.10])
        dishes_by_group = [dishes[:main_count], dishes[main_count:], drinks,
                           [[name, desc, dishes[0][2], str(base)] for (name, desc), base in
                            zip(combo_names, (91000, 129000, 57500))],
                           [["Pilihan Dapur Akhir Pekan",
                             f"Porsi terbatas dengan pilihan {dishes[-1][0].lower()} dan teh melati.",
                             dishes[-1][2], "49000"]]]
        for group, collection in enumerate(dishes_by_group):
            for index, (name, description, image, price) in enumerate(collection):
                mid = key("menu", slot, group, index)
                price = int(round(int(price) * price_factor / 500) * 500)
                variants, addons = [], []
                archived = group == 4 and slot % 5 == 0
                available = not archived and (group != 4 or slot % 3 != 0) and RNG.random() > 0.045
                popular = group == 0 and index in (slot % main_count, (slot + 3) % main_count)
                if image in ("coffee", "drink"):
                    variants = [option("regular", "Reguler", 0), option("large", "Gelas besar", 6500)]
                    addons = ([option("shot", "Shot espresso", 5500), option("oat", "Susu oat", 7500)]
                              if image == "coffee" else [option("lemon", "Irisan lemon", 2000)])
                elif group == 0 and image not in ("dessert", "toast"):
                    variants = [option("regular", "Porsi reguler", 0),
                                option("large", "Porsi besar", 10500 + slot % 3 * 2000, slot % 9 != 0)]
                    addons = {
                        "Italia": [option("parm", "Parmesan", 8000), option("mushroom", "Jamur", 6500)],
                        "Western": [option("cheese", "Cheddar", 7000), option("pickles", "Acar", 3500)],
                        "Sehat": [option("greens", "Sayur panggang", 6500), option("egg", "Telur", 5500)],
                    }.get(cuisine, [option("egg", "Telur", 5500), option("rice", "Nasi ekstra", 6500)])
                elif image == "dessert":
                    addons = [option("sauce", "Saus karamel", 4000), option("wrap", "Kotak hadiah", 8500)]
                item = put("menu_items", mid, rid, key("menu-category", slot, group), name, description,
                           price, picture(image), available, archived, popular, variants, addons,
                           opened + timedelta(days=0 if not originally_open else 2, minutes=index * 3))
                if available:
                    menu[rid].append(item)
                audit(manager["id"], "MENU_CREATE", "menu_item", mid, None,
                      {"name": name, "price": price, "category_id": item["category_id"]}, item["created_at"])

    customer_ids = [uid for uid, user in users.items() if user["role"] == "CUSTOMER" and
                    user["status"] == "ACTIVE" and addresses[uid]]
    customer_ids = [uid for uid in customer_ids if uid in ("customer", key("customer", 1))
                    or uid.startswith(PREFIX)]
    open_ids = [rid for rid, restaurant in restaurants.items()
                if restaurant["status"] == "ACTIVE" and restaurant["is_open"] and menu[rid]]
    historical_ids = [rid for rid, restaurant in restaurants.items()
                      if (restaurant["status"] == "ACTIVE" or rid == key("restaurant", 28))
                      and menu[rid]]
    scope = [rid for rid in open_ids if rid.startswith(PREFIX)]
    promos_by_restaurant = []
    promo_users = Counter()
    specs = [
        ("MAKANSIANG15", "PERCENT", 15, 24000, 45000, 680, 4, None, None, -120, 42, True),
        ("ONGKIRRINGAN", "FIXED", 8500, 8500, 55000, 450, 3, None, None, -70, 29, True),
        ("MAKANBERSAMA", "PERCENT", 18, 36000, 115000, 310, 3, None, None, -145, 58, True),
        ("MAKANSORE12", "FIXED", 12000, 12000, 70000, 220, 2, None, None, -185, -42, True),
        ("TEBUSMINGGU", "FIXED", 10000, 10000, 55000, 180, 2, None, None, -160, -70, False),
        ("AKHIRBULAN", "PERCENT", 12, 25000, 68000, 360, 2, None, None, 6, 29, True),
        ("RUANGMAKAN", "FIXED", 16000, 16000, 68000, 1, 1, None, None, -95, 12, True),
        ("LANGGANANNADIRA", "FIXED", 12000, 12000, 35000, 8, 2, "r1", key("customer", 1), -80, 24, True),
    ]
    for index, rid in enumerate(scope):
        slug = re.sub(r"[^A-Z]", "", restaurants[rid]["name"].upper().split()[0])[:9]
        promos_by_restaurant.append((slug + ("SANTAP" if index % 3 else "HEMAT"), "PERCENT",
                                     RNG.choice([10, 12, 15, 20]), RNG.choice([18000, 23000, 28000]),
                                     RNG.choice([45000, 60000, 75000]), RNG.randint(60, 190), 3,
                                     rid, None, -RNG.randint(36, 155), RNG.randint(20, 82), True))
    seen_codes = set(reference["promo_codes"])
    for index, spec in enumerate(specs + promos_by_restaurant):
        code, kind, amount, maximum, minimum, quota, limit, rid, uid, start, end, active = spec
        if code in seen_codes:
            code = f"{code}{code_for(key('promo', index))[:4]}"
        seen_codes.add(code)
        promo = put("promotions", key("promo", index), code, kind, amount, maximum, minimum,
                    quota, 0, limit, rid, uid, now + timedelta(days=start),
                    now + timedelta(days=end), active)
        audit("admin", "PROMO_CREATE", "promotion", promo["id"], None,
              {"code": code, "type": kind, "minimum": minimum}, min(promo["starts_at"], now) - timedelta(days=2))

    notes = {
        "nasi": ["Sambal dipisah ya.", "Nasi setengah porsi.", "Tidak pakai bawang goreng."],
        "bowl": ["Sausnya dibungkus terpisah.", "Tanpa daun bawang, terima kasih."],
        "coffee": ["Es sedikit.", "Gula setengah saja.", "Tanpa sirup tambahan."],
        "drink": ["Tidak terlalu manis.", "Es batu sedikit saja.", "Tidak perlu sedotan."],
        "burger": ["Acar dipisah.", "Saus sedikit.", "Potong dua bila bisa."],
        "pizza": ["Tolong tambahkan tisu.", "Potong delapan, ya."],
        "salad": ["Dressing dipisah.", "Tanpa alat makan."],
        "dessert": ["Tolong pisahkan kedua potong.", "Simpan dalam kotak terpisah ya."],
        "noodle": ["Kuah dipisah jika bisa.", "Cabe di wadah terpisah.", "Tidak pakai daun bawang."],
    }

    def line_items(rid, volume):
        items = menu[rid]
        weighted = [6 if x["popular"] else 1.5 if x["price"] > 27000 else 0.8 for x in items]
        selected = [RNG.choices(items, weighted)[0]]
        for _ in range(volume - 1):
            remaining = [x for x in items if x not in selected]
            if not remaining:
                break
            selected.append(RNG.choices(remaining, [2 if x["price"] <= 25000 else 1 for x in remaining])[0])
        lines = []
        for item in selected:
            variants = [v for v in item["variants"] if v["active"]]
            variant = (variants[0] if RNG.random() < 0.78 else RNG.choice(variants)) if variants else None
            chosen_addons = [a for a in item["addons"] if a["active"] and RNG.random() < 0.12]
            options = ([variant] if variant else []) + chosen_addons
            unit_price = item["price"] + sum(option["price"] for option in options)
            qty = RNG.choices([1, 2, 3, 4, 5], [73, 20, 5, 1.6, 0.4])[0]
            photo = Path(item["image"]).stem
            note = RNG.choice(notes.get(photo, ["Tidak perlu sendok plastik.", "Tolong pisahkan sausnya."])) if RNG.random() < 0.21 else ""
            lines.append(dict(menu_item_id=item["id"], name=item["name"], image=item["image"],
                              base_price=item["price"], unit_price=unit_price, restaurant_id=rid,
                              variant=variant["id"] if variant else "", addons=[a["id"] for a in chosen_addons],
                              option_labels=[o["name"] for o in options], quantity=qty, note=note,
                              line_total=unit_price * qty))
        return lines

    coverage = {
        rid: [(uid, address) for uid in customer_ids for address in addresses[uid]
              if distance(restaurants[rid], address) <= restaurants[rid]["radius_km"]]
        for rid in historical_ids
    }
    for index in range(1, 141):
        uid = key("customer", index)
        if uid not in customer_ids:
            continue
        candidates = [rid for rid in open_ids if distance(restaurants[rid], addresses[uid][0]) <= restaurants[rid]["radius_km"]]
        if not candidates:
            continue
        rid = "r1" if index == 1 and "r1" in candidates else RNG.choice(candidates)
        updated = now - timedelta(minutes=RNG.randint(1, 6300))
        put("carts", uid, rid, updated)
        for item in line_items(rid, RNG.randint(1, 4)):
            put("cart_items", key("cart-line", len(rows["cart_items"])), uid, item["menu_item_id"],
                item["quantity"], item["note"], item["variant"], item["addons"])

    def order(number, rid, uid, address, created, status):
        oid, pid = key("order", number), key("payment", number)
        ref = "SBX-" + oid
        order_number = f"FO-{created.astimezone(timezone.utc):%Y%m%d}-{code_for(oid)[:8]}"
        items = line_items(rid, RNG.choices([1, 2, 3, 4, 5], [28, 36, 22, 10, 4])[0])
        subtotal = sum(item["line_total"] for item in items)
        branch = restaurants[rid]
        km = distance(branch, address)
        terminal_error = status in ("CANCELLED", "REJECTED", "PAYMENT_EXPIRED")
        uses = [p for p in rows["promotions"] if p["starts_at"] <= created < p["ends_at"]
                and (p["active"] or p["ends_at"] < now) and p["used"] < p["quota"]
                and p["minimum"] <= subtotal and p["restaurant_id"] in (None, rid)
                and p["customer_id"] in (None, uid)
                and promo_users[p["id"], uid] < p["per_user_limit"]]
        promo = None
        discount = 0
        if uses and not terminal_error and RNG.random() < 0.33:
            promo = RNG.choices(uses, [6 if p["customer_id"] else 3 if p["restaurant_id"] else 1
                                       for p in uses])[0]
            raw = promo["value"] if promo["type"] == "FIXED" else subtotal * promo["value"] // 100
            discount = min(subtotal, promo["max_discount"], raw)
            put("promotion_usage", key("usage", number), promo["id"], uid, oid, discount)
            promo_users[promo["id"], uid] += 1
            promo["used"] += 1
        service = settings["service_fee"]
        delivery = settings["delivery_base"] + math.ceil(km) * settings["delivery_per_km"]
        tax = (subtotal - discount) * settings["tax_percent"] // 100
        total = subtotal - discount + service + delivery + tax
        totals = dict(subtotal=subtotal, discount=discount, delivery=delivery, service=service,
                      tax=tax, total=total, distance_km=math.floor(km * 10 + 0.5) / 10)
        method = RNG.choices(["QRIS", "VIRTUAL_ACCOUNT", "EWALLET"], [63, 20, 17])[0]
        expires = created + timedelta(minutes=settings["payment_minutes"])
        paid_at = created + timedelta(seconds=min(settings["payment_minutes"] * 60 - 1,
                                                   RNG.randint(24, 65 if status in FLOW[:-1] else 225)))
        rejected = status == "REJECTED"
        cancelled = status == "CANCELLED"
        paid = status not in ("PENDING_PAYMENT", "PAYMENT_EXPIRED") and not (cancelled and RNG.random() < 0.37)
        partial = status == "COMPLETED" and RNG.random() < 0.023
        refund = paid and (rejected or cancelled or partial)
        if status == "PAYMENT_EXPIRED":
            pay_status = RNG.choice(["FAILED", "EXPIRED", "EXPIRED"])
        elif refund:
            pay_status = "PARTIALLY_REFUNDED" if partial else "REFUNDED"
        else:
            pay_status = "PAID" if paid else "PENDING"
        deadline = paid_at + timedelta(minutes=settings["restaurant_minutes"]) if paid else None
        if status in FLOW:
            trail = FLOW[:FLOW.index(status) + 1]
        else:
            trail = FLOW[:2 if paid else 1] + [status]
        rejected_reasons = ["Ayam panggang habis selama persiapan.", "Stok bumbu utama tidak mencukupi.",
                            "Dapur terhenti sementara karena peralatan bermasalah.",
                            "Pesanan tidak dapat selesai sebelum toko tutup."]
        cancelled_reasons = ["Alamat pengantaran perlu diganti.", "Jadwal makan siang dimajukan.",
                             "Pesanan dibuat dua kali.", "Saya harus meninggalkan lokasi."]
        reason = RNG.choice(rejected_reasons if rejected else cancelled_reasons) if rejected or cancelled else ""
        operators = [u["id"] for u in staff[rid] if u["role"] == "STAFF"]
        managers = [u["id"] for u in staff[rid] if u["role"] == "MANAGER"]
        manager = managers[0] if managers else "admin"
        operator = RNG.choice(operators) if operators else manager
        at = created
        previous = None
        for step, state in enumerate(trail):
            actor, note = operator, ""
            if state == "PENDING_PAYMENT":
                actor, note = uid, "Pesanan dibuat"
            elif state == "PENDING_RESTAURANT":
                at, actor, note = paid_at, None, "Pembayaran terverifikasi"
            elif state in ("CONFIRMED", "REJECTED"):
                at += min(timedelta(seconds=RNG.randint(32, 280)), (deadline - paid_at) * 0.8)
                note = reason if rejected else "Pesanan diterima dapur"
            elif state == "PREPARING":
                at += timedelta(seconds=RNG.randint(40, 125))
            elif state == "READY_FOR_PICKUP":
                at += timedelta(minutes=RNG.randint(8, 24))
            elif state == "ON_DELIVERY":
                at += timedelta(minutes=RNG.randint(2, 8))
            elif state == "COMPLETED":
                at += timedelta(minutes=RNG.randint(4, 12) + math.ceil(2 * km))
                actor = manager
            elif state == "CANCELLED":
                at += timedelta(seconds=max(1, min(RNG.randint(15, 175),
                                settings["cancellation_minutes"] * 60 - 1 - (at - created).seconds)))
                actor, note = uid, reason
            elif state == "PAYMENT_EXPIRED":
                at = expires if pay_status == "EXPIRED" else paid_at
                actor, note = None, "Batas waktu pembayaran habis" if pay_status == "EXPIRED" else "Pembayaran gagal"
            at = min(at, now - timedelta(seconds=len(trail) - step))
            put("order_history", key("history", number, step), oid, previous, state, actor, note, at)
            if previous is None:
                audit(uid, "ORDER_CREATED", "order", oid, None, {"total": totals}, at)
            else:
                audit(actor, "ORDER_STATUS", "order", oid, {"status": previous},
                      {"status": state, "note": note}, at)
            title, message = MESSAGES[state]
            if state in ("PENDING_PAYMENT", "PENDING_RESTAURANT", "ON_DELIVERY", status):
                notification(uid, oid, state, title,
                             f"{order_number} · {message}" + (f" {note}" if state in ("CANCELLED", "REJECTED") else ""),
                             at, timedelta(minutes=8) if status == "PREPARING" and step == len(trail) - 1
                             and number % 2 == 0 else None)
            if state == "PENDING_RESTAURANT" and created >= now - timedelta(days=12):
                for employee in sorted({manager, operator}):
                    notification(employee, oid, "NEW_ORDER", "Pesanan baru", f"{order_number} telah dibayar.", at)
            previous = state
        updated = at
        if paid or status == "PAYMENT_EXPIRED":
            event_status = "PAID" if paid else pay_status
            event_id = "evt_" + code_for(pid)
            event_at = min(paid_at if paid else at, now)
            put("payment_events", key("event", number), pid, event_id, event_status,
                {"event_id": event_id, "reference": ref, "status": event_status, "amount": total}, event_at)
            audit(None, "PAYMENT_WEBHOOK", "payment", pid, {"status": "PENDING"},
                  {"status": event_status, "event": event_id}, event_at)
        if refund:
            fid = key("refund", number)
            amount = min(total - 1, RNG.choice([6500, 10000, 12500, 18000, 22000])) if partial else total
            reason = RNG.choice(["Satu minuman tidak terkirim.", "Pendamping tertumpah saat pengantaran.",
                                 "Selisih penggantian menu yang disepakati."]) if partial else reason
            requested = min(at + timedelta(minutes=RNG.randint(20, 180) if partial else 0), now)
            updated = min(requested + timedelta(seconds=RNG.randint(3, 45)), now)
            put("refunds", fid, pid, amount, reason, "SUCCEEDED", f"SBX-RF-{fid}", requested)
            put("background_jobs", key("job", len(rows["background_jobs"])), "REFUND", {"refund_id": fid},
                f"refund:{fid}", "COMPLETED", RNG.choices([1, 2], [94, 6])[0], None, requested,
                requested, updated)
            if partial:
                audit("admin", "REFUND_REQUESTED", "refund", fid, None, {"amount": amount, "reason": reason}, requested)
            audit(None, "REFUND_SUCCEEDED", "refund", fid, None,
                  {"amount": amount, "payment_status": pay_status}, updated)
            notification(uid, oid, "REFUND", "Pengembalian dana selesai",
                         f"Pengembalian Rp{amount:,} untuk {order_number} berhasil diproses.".replace(",", "."),
                         updated)
        put("orders", oid, order_number, uid, rid, status, pay_status, items, address, totals,
            dict(promo) if promo else None, total, key("checkout", number), created, updated, expires, deadline)
        put("payments", pid, oid, "SANDBOX", ref, total, pay_status, method, min(paid_at, now) if paid else None, created)
        if rid.startswith(PREFIX) and status == "COMPLETED" and RNG.random() < 0.47:
            rating = RNG.choices([1, 2, 3, 4, 5], [0.6, 2.4, 8, 24, 65])[0]
            review_at = min(now, at + timedelta(minutes=RNG.randint(20, 4200)))
            dish = max(items, key=lambda item: item["unit_price"])["name"]
            remark = RNG.choice(REVIEW_TEXT[rating]).format(dish=dish)
            put("reviews", key("review", number), oid, rid, uid, rating, remark, review_at)
            ratings[rid].append(rating)

    schedule = []
    dates = [now.date() - timedelta(days=days) for days in range(1, 211)]
    date_weights = [(2.5 if i <= 29 else 1.3 if i <= 99 else 0.8)
                    * (1.3 if d.weekday() in (4, 5, 6) else 1) * RNG.uniform(0.62, 1.38)
                    for i, d in enumerate(dates)]
    for _ in range(4160):
        day = RNG.choices(dates, date_weights)[0]
        branches = [rid for rid in historical_ids if
                    (rid not in existing_ids or day >=
                     datetime.fromisoformat(restaurants[rid]["created_at"]).astimezone(WIB).date() + timedelta(days=3))
                    and (rid != key("restaurant", 28) or day < (now - timedelta(days=16)).date())]
        rid = RNG.choices(branches, [23 if x == "r1" else 7 if x == "r2" else
                                     0.8 + (sum(x.encode()) % 12) / 8 for x in branches])[0]
        start, end = HOURS[restaurants[rid]["category"]]
        hours = range(start, end)
        hour = RNG.choices(hours, [5 if h in (11, 12, 18, 19) else 2.5 if h in (10, 13, 17, 20)
                                   else 1 for h in hours])[0]
        created = datetime.combine(day, time(hour, RNG.randrange(60), RNG.randrange(60)), WIB)
        status = RNG.choices(["COMPLETED", "REJECTED", "CANCELLED", "PAYMENT_EXPIRED"], [86, 3, 4, 7])[0]
        schedule.append((created, rid, status))
    for minute in range(72, min((now.hour - 7) * 60 + now.minute, 480), 11):
        created = now - timedelta(minutes=minute, seconds=RNG.randrange(60))
        rid = RNG.choices(open_ids, [10 if x == "r1" else 5 if x == "r2" else 1 for x in open_ids])[0]
        schedule.append((created, rid, "COMPLETED"))
    targets = [rid for rid in ("r1", "r2", *scope[:5]) if rid in open_ids]
    for rid in targets:
        for state, offset in zip(FLOW[:-1], (1, 2, 7, 10, 33, 44)):
            schedule.append((now - timedelta(minutes=offset, seconds=RNG.randrange(35)), rid, state))
    for index, (at, rid, state) in enumerate(sorted(schedule), 1):
        potential = coverage[rid]
        original_date = datetime.fromisoformat(users["customer"]["created_at"])
        demo = [(uid, address) for uid, address in potential if uid == key("customer", 1)
                or (uid == "customer" and at >= original_date)]
        if demo and (index % 25 == 0 or (rid == "r1" and state in ("PREPARING", "ON_DELIVERY"))):
            uid, address = RNG.choice(demo)
        else:
            uid, address = RNG.choice([(uid, address) for uid, address in potential
                                        if uid != "customer" or at >= original_date])
        order(index, rid, uid, address, at, state)

    for restaurant in rows["restaurants"]:
        scores = ratings[restaurant["id"]]
        if scores:
            restaurant["review_count"] = len(scores)
            restaurant["rating"] = round(sum(scores) / len(scores) + 1e-9, 2)
    added = {name: len(rows[name]) for name in TABLES if rows[name]}
    put("audit_logs", MARKER, "admin", "OPERATIONS_IMPORTED", "platform", "foodorder", None,
        {**added, "verified_preservation": True}, now)
    return rows


REFERENCE_SQL = """
SELECT json_build_object(
  'now', statement_timestamp(),
  'settings', (SELECT data FROM settings WHERE id = 1),
  'hash', (SELECT password_hash FROM users WHERE id = 'customer' AND role = 'CUSTOMER'),
  'sandbox_role', (SELECT role FROM users WHERE id = 'admin'),
  'restaurants', (SELECT json_agg(r ORDER BY length(r.id), r.id) FROM restaurants r),
  'users', (SELECT json_agg(u ORDER BY u.id) FROM (
    SELECT id, role, restaurant_id, status, created_at FROM users
    WHERE id = 'customer' OR restaurant_id IS NOT NULL
  ) u),
  'addresses', (SELECT json_agg(a ORDER BY a.id) FROM addresses a WHERE user_id = 'customer'),
  'categories', (SELECT json_agg(name) FROM food_categories),
  'promo_codes', (SELECT coalesce(json_agg(code), '[]'::json) FROM promotions),
  'menu', (SELECT json_agg(row_to_json(m) ORDER BY m.id) FROM menu_items m
    JOIN menu_categories c ON c.id = m.category_id
    WHERE m.available AND NOT m.archived AND c.active)
);
"""


CHECKS = """
DO $checks$
BEGIN
  IF EXISTS (
    SELECT FROM orders o
    JOIN users u ON u.id = o.customer_id
    JOIN restaurants r ON r.id = o.restaurant_id
    LEFT JOIN payments p ON p.order_id = o.id
    JOIN LATERAL (
      SELECT sum((line->>'line_total')::bigint) AS subtotal,
             bool_and(m.id IS NOT NULL AND m.restaurant_id = o.restaurant_id
               AND m.created_at <= o.created_at
               AND (line->>'unit_price')::bigint * (line->>'quantity')::bigint =
                   (line->>'line_total')::bigint) AS valid
      FROM jsonb_array_elements(o.items) line
      LEFT JOIN menu_items m ON m.id = line->>'menu_item_id'
    ) lines ON true
    LEFT JOIN LATERAL (
      SELECT h.to_status, h.created_at FROM order_history h WHERE h.order_id = o.id
      ORDER BY h.created_at DESC, h.id DESC LIMIT 1
    ) history ON true
    WHERE o.id LIKE 'ops26-%' AND (
      p.id IS NULL OR p.amount <> o.total OR p.status <> o.payment_status
      OR o.total <> (o.totals->>'total')::bigint
      OR o.total <> lines.subtotal - (o.totals->>'discount')::bigint +
          (o.totals->>'delivery')::bigint + (o.totals->>'service')::bigint + (o.totals->>'tax')::bigint
      OR lines.subtotal IS DISTINCT FROM (o.totals->>'subtotal')::bigint OR lines.valid IS DISTINCT FROM true
      OR history.to_status IS DISTINCT FROM o.status OR history.created_at > o.updated_at
      OR o.created_at < u.created_at OR o.created_at < r.created_at
      OR (o.address_snapshot->>'user_id') IS DISTINCT FROM o.customer_id
      OR o.expires_at <= o.created_at OR p.paid_at > o.expires_at
    )
  ) THEN RAISE EXCEPTION 'Order, history, payment or item reconciliation failed'; END IF;

  IF EXISTS (
    SELECT FROM promotions p LEFT JOIN promotion_usage u ON u.promotion_id = p.id
    WHERE p.id LIKE 'ops26-%' GROUP BY p.id HAVING p.used <> count(u.id)
  ) OR EXISTS (
    SELECT FROM promotion_usage u JOIN promotions p ON p.id = u.promotion_id
    JOIN orders o ON o.id = u.order_id WHERE u.id LIKE 'ops26-%' AND (
      u.user_id <> o.customer_id OR u.discount <> (o.totals->>'discount')::bigint
      OR (p.restaurant_id IS NOT NULL AND p.restaurant_id <> o.restaurant_id)
      OR (p.customer_id IS NOT NULL AND p.customer_id <> u.user_id)
      OR o.created_at < p.starts_at OR o.created_at >= p.ends_at)
  ) THEN RAISE EXCEPTION 'Promotion ledger reconciliation failed'; END IF;

  IF EXISTS (
    SELECT FROM payments p LEFT JOIN refunds r ON r.payment_id = p.id AND r.status = 'SUCCEEDED'
    WHERE p.id LIKE 'ops26-%' GROUP BY p.id HAVING
      CASE p.status WHEN 'REFUNDED' THEN coalesce(sum(r.amount), 0) <> p.amount
        WHEN 'PARTIALLY_REFUNDED' THEN coalesce(sum(r.amount), 0) NOT BETWEEN 1 AND p.amount - 1
        ELSE coalesce(sum(r.amount), 0) <> 0 END
  ) THEN RAISE EXCEPTION 'Refund ledger reconciliation failed'; END IF;

  IF EXISTS (
    SELECT FROM restaurants r LEFT JOIN reviews v ON v.restaurant_id = r.id
    WHERE r.id LIKE 'ops26-%' GROUP BY r.id
    HAVING r.review_count <> count(v.id) OR r.rating <> coalesce(round(avg(v.rating), 2), 0)
  ) OR EXISTS (
    SELECT FROM reviews v JOIN orders o ON o.id = v.order_id WHERE v.id LIKE 'ops26-%'
    AND (o.status <> 'COMPLETED' OR o.customer_id <> v.user_id OR o.restaurant_id <> v.restaurant_id)
  ) THEN RAISE EXCEPTION 'Review reconciliation failed'; END IF;

  IF EXISTS (
    SELECT FROM carts c JOIN cart_items ci ON ci.user_id = c.user_id
    JOIN menu_items m ON m.id = ci.menu_item_id JOIN menu_categories mc ON mc.id = m.category_id
    WHERE c.user_id LIKE 'ops26-%' AND (m.restaurant_id <> c.restaurant_id OR
      NOT m.available OR m.archived OR NOT mc.active OR
      (jsonb_array_length(m.variants) > 0 AND NOT EXISTS (
        SELECT FROM jsonb_array_elements(m.variants) v WHERE v->>'id' = ci.variant AND (v->>'active')::boolean))
    )
  ) THEN RAISE EXCEPTION 'Cart reconciliation failed'; END IF;
END
$checks$;
"""


def load(rows):
    # The same transaction snapshots previous rows, loads new rows, and validates both sets.
    preserved = {}
    for table in TABLES:
        identifier = "user_id" if table == "carts" else "id"
        preserved[table] = (
            f"SELECT '{table}' AS table_name, count(*) AS row_count, "
            f"md5(coalesce(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY t.{identifier}), '')) AS row_hash "
            f"FROM {table} t WHERE t.{identifier} NOT LIKE '{PREFIX}%'"
        )
    fingerprints = "\nUNION ALL\n".join(preserved.values())
    sql = [
        "BEGIN;",
        "SET LOCAL statement_timeout = '60s';",
        "SELECT pg_advisory_xact_lock(724702);",
        f"SELECT NOT EXISTS (SELECT FROM audit_logs WHERE id = '{MARKER}') AS import_needed \\gset",
        "\\if :import_needed",
        "LOCK TABLE " + ", ".join([*TABLES, "settings"]) + " IN SHARE ROW EXCLUSIVE MODE;",
        "CREATE TEMP TABLE previous_rows ON COMMIT DROP AS " + fingerprints + ";",
        "CREATE TEMP TABLE previous_settings ON COMMIT DROP AS TABLE settings;",
    ]
    for table, columns in TABLES.items():
        if not rows[table]:
            continue
        sql.append(f"COPY {table} ({', '.join(columns.split())}) FROM STDIN;")
        sql.extend("\t".join(map(field, item.values())) for item in rows[table])
        sql.append(r"\.")
    sql.extend([
        CHECKS,
        "CREATE TEMP TABLE remaining_rows ON COMMIT DROP AS " + fingerprints + ";",
        """
        DO $preserve$
        BEGIN
          IF EXISTS (TABLE previous_rows EXCEPT TABLE remaining_rows)
            OR EXISTS (TABLE previous_settings EXCEPT TABLE settings) THEN
            RAISE EXCEPTION 'Existing records changed during the import';
          END IF;
        END
        $preserve$;
        """,
        "\\endif",
        "COMMIT;",
        f"SELECT json_build_object('inserted', :'import_needed', 'counts', after_data)"
        f" FROM audit_logs WHERE id = '{MARKER}';",
        "",
    ])
    return psql("\n".join(sql)).splitlines()[-1]


def main():
    previous = psql(f"SELECT after_data FROM audit_logs WHERE id = '{MARKER}';")
    if previous:
        print(json.dumps({"inserted": False, "counts": json.loads(previous)}, indent=2))
        return
    reference = query_json(REFERENCE_SQL)
    if not reference["hash"] or reference["sandbox_role"] != "ADMIN" or not reference["addresses"]:
        raise SystemExit("The original local demo accounts and address are required.")
    sandbox_env = subprocess.run(["docker", "compose", "exec", "-T", "backend",
                                  "printenv", "PAYMENT_SANDBOX"], cwd=ROOT, capture_output=True,
                                 check=True).stdout.decode().strip().lower()
    if sandbox_env != "true":
        raise SystemExit("The local backend must be using sandbox payments.")
    result = json.loads(load(build(reference)))
    result["inserted"] = result["inserted"] == "t"
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
