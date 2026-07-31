# HatayArıza Profesyonel Arayüz Tasarımı

Tarih: 30 Temmuz 2026  
Durum: Tasarım ve teknik kapsam kullanıcı tarafından onaylandı

## 1. Amaç

HatayArıza'nın birincil kullanıcıları Hatay'da yaşayan vatandaşlardır. Ana ürün hedefi, bir vatandaşın bulunduğu veya haritada seçtiği noktadaki altyapı sorununu birkaç saniye içinde bildirebilmesidir.

Yeni deneyim:

- Mobil öncelikli ve harita merkezli olacak.
- Tek baskın eylem olarak **Arıza Bildir** sunacak.
- Kurumsal güven hissi verecek, ancak belediye operasyon paneline dönüşmeyecek.
- Mevcut arama, filtreleme, konum, fotoğraf, doğrulama ve gerçek zamanlı güncelleme yeteneklerini koruyacak.
- Türkçe, erişilebilir ve hata durumlarını açıklayan bir arayüz sağlayacak.

## 2. Kapsam Dışı

Bu çalışma aşağıdakileri eklemeyecek:

- Belediye personeli için yönetim paneli
- Kullanıcı hesabı veya kimlik doğrulama sistemi
- Yeni raporlama kategorileri
- Mesajlaşma, yorum, puan veya sosyal özellikler
- Yeni bir harita sağlayıcısı
- Yeni sayfa veya rota gerektiren geniş ürün özellikleri

## 3. Mevcut Durum İncelemesi

### Güçlü yönler

- Ürünün temel değeri anlaşılır: haritada sorunları görme ve bildirme.
- Yerel demo veri modu, gerçek kimlik bilgileri olmadan ürünü deneyimlemeyi sağlıyor.
- Supabase gerçek zamanlı güncellemeleri, fotoğraf yükleme ve cihaz bazlı doğrulama koruması için başlangıç altyapısı mevcut.
- Üretim derlemesi başarıyla tamamlanıyor.

### Öncelikli sorunlar

1. Mobil arayüzde arama, konum, zoom, rapor sayısı ve rapor listesi aynı harita alanında çakışıyor.
2. Demo modunda zoom kontrolleri iki kez gösteriliyor.
3. Gerçek Mapbox modundaki tıklama dinleyicisi ilk render'daki state'i tuttuğu için konum seçimi rapor formunu açmayabiliyor.
4. Sayfa açılır açılmaz konum izni isteniyor; bu, güven ve görev akışı açısından erken.
5. Bildirim formu erişilebilir bir dialog/alt panel davranışına sahip değil; odak yönetimi, Escape ile kapanma ve arka planın etkisizleştirilmesi eksik.
6. Arama, veri yükleme, fotoğraf yükleme, gönderim ve doğrulama hataları kullanıcıya açıklanmıyor.
7. Bileşen 563 satırda harita, veri, form, arama, filtre, panel sürükleme ve gerçek zamanlı güncellemeleri birlikte yönetiyor.
8. Arayüz ve belge dili İngilizce; `html` dili de `en` olarak ayarlı.
9. Mobil yakınlaştırmayı engelleyen `maximumScale: 1` erişilebilirlik riski oluşturuyor.
10. Supabase'in herkese açık genel update politikası, istemci tarafı doğrulama limitlerini ve durum alanını güvenilmez hale getiriyor.
11. Doğrulama sayısı okuma-sonra-yazma ile artırıldığı için eşzamanlı isteklerde değer kaybı yaşanabilir.
12. `npm run lint` interaktif kurulum ekranında kalıyor ve CI için güvenilir bir kontrol sağlamıyor.

## 4. Seçilen Görsel Yön

Seçilen yön: **Hızlı Konum**

Görsel referans:

`docs/superpowers/specs/assets/hatayariza-hizli-konum.png`

### Tasarım ilkeleri

- Harita ekranın baskın yüzeyi olacak.
- Üst bölüm; marka, kısa güven mesajı, adres araması ve kategori filtreleriyle sınırlı olacak.
- Alt panel yalnızca seçili veya yakındaki bir bildirimin kısa özetini gösterecek.
- **Arıza Bildir** butonu büyük, başparmakla erişilebilir ve ekranın en güçlü çağrısı olacak.
- Renk sistemi sıcak kırık beyaz, koyu lacivert, terracotta birincil aksan ve doğrulama için sınırlı turkuazdan oluşacak.
- Lucide ikonları kullanılacak; emoji, çizim veya yapay dekoratif öğe kullanılmayacak.
- Kartlar yalnızca bağımsız nesneler için kullanılacak; normal listeler ayırıcılarla tek yüzey üzerinde gösterilecek.

## 5. Ana Kullanıcı Akışı

### 5.1 Haritayı görüntüleme

1. Kullanıcı uygulamayı açar.
2. Harita Hatay/Antakya merkezinde görünür.
3. Uygulama otomatik olarak konum izni istemez.
4. Üstteki arama ile mahalle veya adres aranabilir.
5. Kategori filtreleri hem harita işaretlerini hem rapor özetini günceller.

### 5.2 Arıza bildirme

1. Kullanıcı **Arıza Bildir** butonuna basar.
2. Harita konum seçme moduna geçer; açık ve yüksek kontrastlı bir yönerge gösterilir.
3. Kullanıcı haritada bir noktaya dokunur veya **Konumum** düğmesine basar.
4. Seçilen noktada görsel bir pin gösterilir.
5. Erişilebilir alt panel açılır.
6. Kullanıcı arıza türünü seçer, açıklama girer ve isteğe bağlı fotoğraf ekler.
7. Gönderim sırasında buton yükleniyor durumuna geçer ve tekrar gönderim engellenir.
8. Başarılı gönderimde panel kapanır, yeni rapor haritada görünür ve bir başarı bildirimi gösterilir.
9. Hata halinde panel ve kullanıcının verileri korunur; hata açıklanır ve tekrar deneme sunulur.

### 5.3 Rapor doğrulama

1. Kullanıcı bir rapor özetindeki **Doğrula** eylemine basar.
2. İşlem sürerken kontrol geçici olarak devre dışı kalır.
3. Başarı halinde sayı güncellenir ve durum ekran okuyucuya bildirilir.
4. Daha önce doğrulanmış, günlük limite ulaşmış veya sunucu hatası oluşmuş durumlar ayrı mesajlarla açıklanır.
5. Sunucu işlemi başarısız olursa istemci tarafındaki doğrulama kaydı kalıcılaştırılmaz.

## 6. Bileşen Mimarisi

Mevcut işlevler aynı Next.js App Router uygulaması içinde korunacak. Ana ekran aşağıdaki sorumluluklara ayrılacak:

- `IncidentMap`: veri ve ekran orkestrasyonu
- `MapCanvas`: Mapbox veya demo harita yüzeyi, işaretler ve konum seçimi
- `MapHeader`: marka, kısa güven mesajı ve arama
- `IncidentFilters`: kategori seçimi
- `MapControls`: tekil konum ve gereken harita kontrolleri
- `ReportPreviewSheet`: seçili/yakındaki rapor özeti ve birincil eylem
- `ReportComposer`: erişilebilir rapor formu ve alan doğrulamaları
- `StatusNotice`: yükleme, başarı, hata ve limit mesajları

Harita sağlayıcısına özgü kod `MapCanvas` içinde tutulacak. Form ve liste bileşenleri Mapbox API'sine doğrudan bağımlı olmayacak. Veri erişimi mevcut `src/lib` katmanından geçmeye devam edecek.

## 7. State ve Veri Akışı

- Raporlar, filtre, sıralama ve seçili konum ekran orkestrasyonunda tutulacak.
- Mapbox olay dinleyicileri güncel state'e ref veya kararlı callback üzerinden erişecek; ilk render state'ini kapatan callback kullanılmayacak.
- Harita kaynağı rapor veya filtre değiştiğinde tek bir dönüşüm fonksiyonuyla güncellenecek.
- Arama isteğinin boş, yükleniyor, sonuç, sonuç yok ve hata durumları ayrı temsil edilecek.
- Form gönderimi `idle`, `submitting`, `success` ve `error` durumlarına sahip olacak.
- Yerel depolama okumaları bozuk JSON'a karşı güvenli yardımcılar üzerinden yapılacak.
- Demo modundaki fotoğraf önizleme URL'leri gerektiğinde iptal edilecek ve sayfa yenilemesinde geçersiz blob URL'lerine güvenilmeyecek.

## 8. Güvenlik ve Veri Bütünlüğü

- Anonim kullanıcıların `reports` tablosunda genel update yapmasını sağlayan politika kaldırılacak; anonim erişim select ve doğrulanmış insert işlemleriyle sınırlı kalacak.
- `report_confirmations` tablosu rapor, anonim cihaz belirteci ve tarih bilgisini tutacak; aynı cihaz belirtecinin aynı raporu ikinci kez doğrulaması benzersiz kısıtla engellenecek.
- `confirm_report(report_id, device_token)` RPC'si aynı işlem içinde doğrulama kaydını ekleyip sayacı atomik artıracak ve cihaz belirteci başına günlük 50 doğrulama sınırı uygulayacak.
- İstemci, doğrudan `confirmation_count` yazmak yerine bu RPC'yi çağıracak.
- Rapor durumu güncelleme yetkisi anonim vatandaş arayüzüne verilmeyecek.
- Koordinat, arıza türü ve açıklama sınırları veritabanı ve istemci tarafında doğrulanacak.
- Anonim cihaz belirteci değiştirilebilir olduğu için bu mekanizma tam kimlik doğrulama yerine kötüye kullanımı azaltan bir koruma olarak belgelenecek.

## 9. Erişilebilirlik

- Belge dili `tr` olacak.
- Kullanıcı yakınlaştırması engellenmeyecek.
- Tüm ikon düğmelerinde benzersiz erişilebilir ad bulunacak.
- Dokunma hedefleri en az 44×44 piksel olacak.
- Alt panel, başlık ve açıklamaya bağlanmış gerçek dialog semantiği kullanacak.
- Açıldığında odak panele taşınacak, Tab odağı panel içinde kalacak, Escape kapatacak ve kapanınca odak tetikleyiciye dönecek.
- Hata mesajları alanlarla programatik olarak ilişkilendirilecek.
- Asenkron durum değişiklikleri uygun `aria-live` bölgesinde bildirilecek.
- Seçili kategori ve doğrulama durumu yalnızca renkle anlatılmayacak.
- Mobilde yatay sayfa kaydırması oluşmayacak.

## 10. Responsive Davranış

- 390×844 mobil görünüm ana referanstır.
- Küçük mobil ekranlarda alt panel içerikleri güvenli alanı aşmadan kendi içinde kaydırılabilir.
- Tablet ve masaüstünde harita baskın kalır; alt panel sınırlı genişlikte yüzen yüzeye dönüşebilir.
- Arama ve filtreler masaüstünde gereksiz tam genişliğe yayılmaz.
- Aynı eylem farklı katmanlarda yinelenmez.

## 11. Hata ve Boş Durumları

- Harita anahtarı yoksa demo modu açıkça ama baskın olmayan bir bilgi satırıyla belirtilir.
- Raporlar yüklenemezse harita kullanılabilir kalır ve tekrar deneme sunulur.
- Arama sonucu yoksa “Sonuç bulunamadı” gösterilir.
- Konum servisi desteklenmiyorsa veya izin reddedilirse kullanıcı haritadan manuel seçim yapabilir.
- Fotoğraf yüklenemezse açıklama ve konum kaybolmaz.
- Filtre sonucu boşsa kategoriye ait kayıt olmadığı açıklanır.
- Supabase gerçek zamanlı bağlantısı kesilirse mevcut veriler görünür kalır.

## 12. Doğrulama ve Test

### Otomatik kontroller

- ESLint yapılandırması interaktif olmayan biçimde çalışacak.
- TypeScript ve Next.js üretim derlemesi tamamlanacak.
- Vitest en küçük gerekli test altyapısı olarak eklenecek.
- Harita veri dönüşümü, güvenli localStorage okuma ve rapor doğrulama istemci akışı için hedefli birim testleri çalışacak.

### Tarayıcı kontrolleri

- Uygulama yüklenir, anlamlı ilk ekran görünür ve framework hata katmanı bulunmaz.
- Konsolda ilgili hata veya uyarı bulunmaz.
- 1280×720 masaüstü ve 390×844 mobil görünüm kontrol edilir.
- **Arıza Bildir → konum seç → form aç → zorunlu alan kontrolü → başarılı gönderim** akışı çalışır.
- Kategori filtresi harita ve özet içeriğini günceller.
- Arama sonucu seçimi haritayı ve seçili konumu günceller.
- Konum izni reddi manuel bildirim akışını engellemez.
- Rapor doğrulaması başarı, tekrar doğrulama ve hata durumlarında doğru geri bildirim verir.
- Klavye odağı, Escape ile kapanma ve dialog odak dönüşü doğrulanır.
- Görsel karşılaştırmada seçilen referansla hiyerarşi, renk, boşluk ve ana eylem uyumu kontrol edilir.

## 13. Kabul Kriterleri

Çalışma aşağıdaki koşulların tümü sağlandığında tamamlanmış sayılır:

1. Mobil ilk görünümde arama, filtreler, harita kontrolleri ve alt panel çakışmaz.
2. Ekranın birincil eylemi açıkça **Arıza Bildir**dir.
3. Bildirim iki kısa aşamada tamamlanabilir: konum seçme ve detay girme.
4. Gerçek Mapbox ve demo modunda konum seçimi formu açar.
5. Kullanıcıya haber verilmeden hata yutulmaz.
6. Arayüz metinleri ve belge dili Türkçedir.
7. Dialog, odak ve yakınlaştırma erişilebilirlik gereksinimleri karşılanır.
8. Anonim istemci genel rapor güncelleme yetkisine sahip değildir.
9. Doğrulama sayısı atomik sunucu işlemiyle artırılır.
10. Lint ve üretim derlemesi interaktif olmayan komutlarla çalışır.
11. Mobil ve masaüstü tarayıcı doğrulama akışları kanıtla tamamlanır.
