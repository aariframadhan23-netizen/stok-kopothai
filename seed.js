// Daftar barang & menu awal KO PO THAI (tanpa angka stok).
// Data stok dimasukkan lewat file backup (Lainnya → Backup & pindah HP → Pulihkan) atau lewat Hitung Fisik.
window.SEED = {"start":null,"items":[["BAKMIE","PCS"],["BAKMIE LEBAR","PCS"],["UDANG","PCS"],["BAKSO IKAN","PCS"],["POTATO DIRTY","PACK"],["BEEF SLICE 70","PACK"],["BEEF SUPREMEN 70 GR","PCS"],["BEEF DIRTY 40 GR","PCS"],["CHICKEN WINGS (KG)","KG"],["CHICKEN WINGS (PACK)","PACK"],["MINCED BEEF POCKET (GR)","GR"],["TIGER CRAYING POCKET","PCS"],["FRIED CHICKEN","PCS"],["PREMIX KOYUM","PACK"],["PREMIX KOYUM 1/2","PACK"],["PREMIX POYUM","PACK"],["EGG / TELUR","PCS"],["AIR LEMON/CONDYLIME","BOTOL"],["PASTE GREENCURRY","GR"],["MOZARELLA CHEESE","PACK"],["MINYAK POYUM","PACK"],["SAUS BANGKOK","PACK"],["CHILI OIL","PACK"],["NANJIM SAUCE","PACK"],["SANTAN","PACK"],["SUSU FN","PACK"],["CAKWE","PCS"],["KULIT PANGSIT","PACK"],["ISIAN PANGSIT","GR"],["GREEN MAYO","KG"],["MINYAK GORENG","LTR"],["TEPUNG MAIZENA","PACK"],["BERAS KETAN","KG"],["BERAS","GR"],["GULA","KG"],["MICIN","PACK"],["MINYAK WIJEN","BTL"],["OSYTER SAUCE","BTL"],["FISH SAUCE","BTL"],["SOY SAUCE","BTL"],["DARK SOY SAUCE","BTL"],["MERICA POWDER","PACK"],["ONION POWDER","PACK"],["GARLIC POWDER","PACK"],["KETUMBAR POWDER","PACK"],["DAUN BASIL","GR"],["DAUN BAWANG","GR"],["DAUN JERUK","GR"],["BAWANG PUTIH","GR"],["BAWANG MERAH","GR"],["CABE MERAH TW","GR"],["CABE RAWIT HIJAU","GR"],["CABE RAWIT MERAH","GR"],["CABE MERAH KERITING","GR"],["CABE MERAH KERING","GR"],["SEREH","GR"],["KACANG PANJANG","GR"],["JERUK NIPIS",""],["DAUN WANGSUY",""],["DAUN KUCAY",""],["PUFF PASTRY","PACK"],["MASCARPHONE","PACK"],["LADY FINGGER","PACK"],["SEA SALT","PACK"],["CHOCO POWDER","PACK"],["WHITE POWDER","PACK"],["MILLAC","PACK"],["THAITEA TIRAMISU","PACK"]],"open":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"days":{}};

// Menu dari tab BON KASIR (urutan kolom) + resep pemakaian bahan per 1 porsi.
// check:true = resep perkiraan, perlu dicek ulang oleh pemilik.
window.MENU_SEED = [
  ["Ko Yum Noodle (Bakmi Halus)", [["BAKMIE",1],["UDANG",2],["BAKSO IKAN",3],["EGG / TELUR",0.5]]],
  ["Ko Yum Noodle (Bakmi Lebar)", [["BAKMIE LEBAR",1],["UDANG",2],["BAKSO IKAN",3],["EGG / TELUR",0.5]]],
  ["Mineral Water", []],
  ["Thai Milk Tea", []],
  ["Oseng Beef Green Curry", [["BEEF SLICE 70",1]]],
  ["Supreme Beef Krapao", [["BEEF SUPREMEN 70 GR",1],["EGG / TELUR",2]]],
  ["Black Tea", []],
  ["Dirty Tots", [["BEEF DIRTY 40 GR",1],["POTATO DIRTY",1],["EGG / TELUR",1]]],
  ["Chicken Wings", [["CHICKEN WINGS (PACK)",1]]],
  ["Po Yum Noodle (Bakmi Halus)", [["BAKMIE",1],["UDANG",2],["BAKSO IKAN",3],["EGG / TELUR",0.5]]],
  ["Po Yum Noodle (Bakmi Lebar)", [["BAKMIE LEBAR",1],["UDANG",2],["BAKSO IKAN",3],["EGG / TELUR",0.5]]],
  ["Chinese Dough", [["CAKWE",2.5]], true],
  ["Fried Dumpling", [], true],
  ["Thai Fried Chicken", [["FRIED CHICKEN",1],["EGG / TELUR",1]]],
  ["Crying Tiger Pocket", [["TIGER CRAYING POCKET",1]]],
  ["Thai Milk Tea Slushy", []],
  ["Thai Omelette", [["EGG / TELUR",2]]],
  ["Tiramisu Thai Milk Tea", [], true],
  ["Egg (Tambahan)", [["EGG / TELUR",1]]]
];
