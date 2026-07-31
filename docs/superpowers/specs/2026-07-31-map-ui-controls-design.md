# HatayArıza Harita Kontrolleri ve İşaretçi Tasarımı

Tarih: 31 Temmuz 2026
Durum: Görsel yön, etkileşimler ve teknik yaklaşım kullanıcı tarafından onaylandı

## 1. Amaç

Bu çalışma, vatandaşların haritayı mümkün olduğunca geniş görmesini ve arıza bildirme akışına hızlı erişmesini korurken arama, seçili arıza detayı ve sistem bildirimlerini daha kontrollü hale getirir.

Ana hedefler:

- Arama ve arıza detayının ihtiyaç olmadığında haritayı kaplamamasını sağlamak.
- Sistem bildirimlerinin kullanıcı tarafından kapatılabilmesini sağlamak.
- Arıza tiplerini harita üzerinde yalnızca renkle değil ikonla da ayırt etmek.
- Seçili arızaya tek eylemle haritada odaklanmak.
- **Arıza Bildir** eylemini her panel durumunda kolay erişilebilir tutmak.

## 2. Kapsam

Bu tasarım aşağıdaki değişiklikleri kapsar:

1. Arama panelinin açılıp kapanması.
2. Seçili arıza detay panelinin açılıp kapanması.
3. Durum ve uyarı bildirimlerinin kapatılması.
4. Arıza tipine göre ikonlu harita işaretçileri.
5. Arıza detayından seçili koordinata animasyonlu harita odağı.
6. Mobil ve masaüstü için farklı ilk panel durumları.
7. Klavye, ekran okuyucu ve dokunmatik kullanım desteği.

## 3. Kapsam Dışı

- Yeni arıza tipi eklemek veya mevcut tipleri yeniden adlandırmak.
- Arama sağlayıcısını ya da Google Maps entegrasyonunu değiştirmek.
- Bildirim geçmişi veya kalıcı bildirim merkezi oluşturmak.
- Arıza detayını ayrı sayfa, modal veya birleşik çekmeceye taşımak.
- Kullanıcı hesabı, rol veya yeni yönetim işlevleri eklemek.

## 4. Seçilen Tasarım Yönü

Seçilen yaklaşım: **Akıllı kompakt paneller**.

Arama ve arıza detayı birbirinden bağımsız, küçük bir kontrol üzerinden açılıp kapanabilen yüzen yüzeyler olarak kalır. Bu yaklaşım, harita üzerindeki bağlamı korur ve vatandaşı ayrı bir ekran ya da büyük bir çekmece içine taşımaz.

Alternatif olarak değerlendirilen birleşik çekmece ve ikon + modal yaklaşımı seçilmemiştir. Birleşik çekmece bağımsız görevleri gereksiz biçimde birleştirir; modal yaklaşımı ise hızlı arıza bildirimini ve harita bağlamını zayıflatır.

## 5. Arama Paneli

### İlk durum

- Mobil görünümde arama paneli kapalı başlar.
- Masaüstü görünümde arama paneli açık başlar.
- İlk durum istemci ekran genişliğine göre belirlenir.
- Kullanıcı paneli açtıktan veya kapattıktan sonra aynı oturumdaki yeniden render ve normal state değişimleri bu tercihi bozmaz.

### Kapalı durum

- Panel, büyüteç ikonu ve **Adres ara** metni içeren kompakt bir düğme olarak görünür.
- Düğme en az 44×44 piksel dokunma alanına sahip olur.
- Düğme arama panelinin mevcut konumunu korur; haritada yeni bir gezinme noktası oluşturmaz.

### Açık durum

- Mevcut adres arama alanı, sonuç listesi, yükleniyor, sonuç yok ve hata durumları korunur.
- Başlık alanında paneli kapatmaya yarayan açık bir kontrol bulunur.
- Mobilde bir arama sonucu seçildiğinde panel otomatik kapanır ve harita seçilen konuma odaklanır.
- Masaüstünde sonuç seçildiğinde panel açık kalır.
- Panelin açılması arama alanına odak taşır; kapanması odağı açma düğmesine geri verir.

## 6. Arıza Detay Paneli

### İlk durum

- Hem mobil hem masaüstünde detay paneli kapalı başlar.
- Rapor mevcut değilse kapalı özet yerine mevcut boş/yakındaki rapor davranışı korunur.
- Bir harita işaretçisine tıklamak ilgili raporu seçer, detay panelini açar ve haritayı rapor koordinatına odaklar.

### Kapalı durum

- Seçili rapor varsa arıza tipi ikonu, kısa tip adı ve açma kontrolünden oluşan ince bir özet gösterilir.
- **Arıza Bildir** birincil eylemi kapalı durumda da görünür ve kullanılabilir kalır.
- Kapalı yüzey özellikle mobilde haritanın büyük bölümünü örtmez.

### Açık durum

- Mevcut arıza tipi, açıklama, durum, tarih, doğrulama ve silme yetenekleri korunur.
- Başlıkta paneli kapatma kontrolü bulunur.
- Arıza tipinin harita işaretçisinde kullanılan ikonu detay başlığında da gösterilir.
- Yeni **Haritada göster** düğmesi seçili arızanın koordinatına animasyonlu biçimde odaklanır.
- **Haritada göster** eylemi panelin açık/kapalı durumunu değiştirmez.
- Silme veya veri güncellemesi sonucunda seçili rapor artık mevcut değilse panel güvenli biçimde varsayılan duruma döner.

## 7. Kapatılabilir Durum Bildirimleri

- `StatusNotice` başarı, bilgi, uyarı ve hata tonlarını korur.
- Her görünür bildirimde erişilebilir adı olan bir kapatma düğmesi bulunur.
- Kapatma yalnızca ekrandaki mevcut bildirim örneğini gizler.
- Daha sonra oluşan yeni bir olay veya farklı içerik aynı bildirim alanını tekrar gösterebilir.
- Bildirimin kapatılması alttaki işlem sonucunu, form state'ini veya veri state'ini geri almaz.
- Asenkron mesajlar uygun `aria-live` davranışını korur; kapatma düğmesi klavyeyle erişilebilir olur.

## 8. Arıza Tipi İşaretçileri

Arıza tipi ile ikon eşlemesi tek bir metadata kaynağında tanımlanır:

| Arıza tipi | Lucide ikonu | Anlam |
| --- | --- | --- |
| Su | `Droplets` | Su kesintisi veya kaçak |
| Elektrik | `Zap` | Elektrik arızası |
| Yol | `Construction` | Yol ve altyapı çalışması |
| İnternet | `Wifi` | İnternet veya iletişim sorunu |
| Kanalizasyon | `Waves` | Kanalizasyon ve atık su |
| Diğer | `TriangleAlert` | Diğer altyapı sorunları |

Görsel kurallar:

- Mevcut kategori renkleri korunur.
- Her işaretçi renkli pin veya daire yüzeyinde beyaz kategori ikonu gösterir.
- İşaretçi yalnızca renge bağımlı olmaz.
- Seçili işaretçi yaklaşık %15 büyür; beyaz halka ve belirgin gölge alır.
- İkon dekoratif olduğunda erişilebilirlik ağacına eklenmez; işaretçinin mevcut açıklayıcı Türkçe erişilebilir etiketi korunur.
- Renk, ikon ve etiket eşlemesi `MapCanvas` ile detay panelinde tekrarlanmaz; aynı metadata kaynağından okunur.

## 9. Bileşen Sorumlulukları

### `IncidentMap`

- Arama panelinin açık/kapalı state'ini yönetir.
- Detay panelinin açık/kapalı state'ini yönetir.
- Görünür durum bildirimini ve kapatma eylemini yönetir.
- İşaretçi seçimi sırasında rapor seçimi, detay açılması ve harita odağını koordine eder.
- Mobil/masaüstü ilk panel durumunu yalnızca ilk istemci başlangıcında belirler.

### `MapHeader`

- Kontrollü arama paneli olur.
- `expanded`, `onExpandedChange` ve gerekirse sonuç seçim callback'ini alır.
- Açma ve kapatma kontrollerinde `aria-expanded` ve `aria-controls` kullanır.
- Mevcut Google geocoding arama davranışını değiştirmez.

### `ReportPreviewSheet`

- Kontrollü açık/kapalı görünümü destekler.
- Kapalı özet, açık detay, **Arıza Bildir** ve **Haritada göster** eylemlerini sunar.
- Harita nesnesine doğrudan erişmez; odak talebini callback ile üst bileşene iletir.

### `StatusNotice`

- `onDismiss` callback'i alır.
- Görsel ton ve canlı bölge davranışını koruyarak kapatma düğmesini işler.

### `MapCanvas`

- Tip metadata'sından kategori ikonunu seçer.
- Seçili işaretçinin görsel durumunu uygular.
- Mevcut `flyTo(center, zoom?)` arayüzü üzerinden dışarıdan gelen odak isteklerini çalıştırır.

### Arıza metadata'sı

- `INCIDENT_META` etiket ve renk yanında ikon bilgisini de taşır.
- İkon eşlemesi TypeScript tarafından tüm arıza tipleri için zorunlu tutulur.

## 10. State ve Olay Akışı

### İşaretçi seçimi

1. Kullanıcı bir işaretçiye tıklar.
2. `MapCanvas` rapor kimliğini üst bileşene bildirir.
3. `IncidentMap` raporu seçer.
4. Detay panelini açar.
5. Haritayı rapor koordinatına uygun yakınlaştırma düzeyinde animasyonla taşır.

### Detaydan haritaya odaklanma

1. Kullanıcı **Haritada göster** düğmesine basar.
2. `ReportPreviewSheet` koordinatı değiştirmek yerine odak talebini callback ile bildirir.
3. `IncidentMap`, `MapCanvas` ref'i üzerinden `flyTo` çağırır.
4. Seçili rapor ve panel durumu değişmeden kalır.

### Bildirimi kapatma

1. Kullanıcı kapatma düğmesine basar.
2. `IncidentMap` yalnızca mevcut notice state'ini temizler.
3. Sonraki yeni olay yeni notice state'i oluşturabilir.

## 11. Responsive Davranış

- Mobil referans genişliği 390 pikseldir.
- Mobilde arama ve detay başlangıçta kapalı olduğu için ilk ekranda harita baskın kalır.
- Açık paneller güvenli alanları gözetir ve **Arıza Bildir** eylemini ekran dışına itmez.
- Masaüstünde arama açık, detay kapalı başlayarak keşif ve görüntüleme arasında denge kurar.
- Ekran genişliği oturum sırasında değiştiğinde kullanıcının bilinçli panel tercihi zorla sıfırlanmaz.
- Yatay sayfa kaydırması oluşmaz ve paneller harita kontrolleriyle çakışmaz.

## 12. Erişilebilirlik

- Tüm ikon düğmelerinde görünür veya ekran okuyucuya özel Türkçe ad bulunur.
- Açma kontrolleri `aria-expanded` ve `aria-controls` ile hedef paneli açıklar.
- Panel içeriği uygun kimlik ve bölge/başlık bağlantısına sahip olur.
- Arama açıldığında odak arama alanına, kapandığında tetikleyiciye döner.
- Klavyeyle açma, kapatma, bildirim kapatma ve harita odağı eylemleri çalışır.
- İşaretçi açıklamaları arıza tipi ve gerekli kısa bağlamı metin olarak verir.
- İkonlar tek başına anlam taşımaz; metin veya erişilebilir adla desteklenir.
- Hareket azaltma tercihi varsa odağa taşıma animasyonu uygun biçimde azaltılır ya da anlık yapılır.

## 13. Hata ve Sınır Durumları

- Arama başarısız olduğunda panel açık kalır ve mevcut hata mesajı kapatılabilir notice'tan bağımsız gösterilebilir.
- Seçili rapor silinirse detay eski veriyi göstermeye devam etmez.
- Koordinatı bulunmayan geçersiz bir raporda **Haritada göster** çalıştırılmaz ve kullanıcıya anlaşılır bir geri bildirim verilir.
- Harita henüz hazır değilse odak talebi uygulamayı bozmaz; buton geçici olarak devre dışı bırakılabilir veya istek güvenli biçimde yok sayılır.
- Bilinmeyen arıza tipi çalışma zamanında **Diğer** görünümüne güvenli biçimde düşer.
- Bir notice kapatıldıktan sonra aynı metin yeni bir kullanıcı eylemi sonucunda tekrar oluşursa yeniden gösterilir.

## 14. Test ve Doğrulama

### Otomatik testler

- Arama açma/kapama kontrolü doğru `aria-expanded` değerini ve panel görünürlüğünü üretir.
- Mobil ilk durumda arama kapalı, masaüstü ilk durumda açık olur.
- Mobil sonuç seçimi aramayı kapatır; masaüstü sonucu paneli açık tutar.
- Detay paneli ilk durumda kapalı özet gösterir ve **Arıza Bildir** erişilebilir kalır.
- İşaretçi seçimi doğru raporu seçer, detayı açar ve doğru koordinat/zoom ile odak talebi üretir.
- **Haritada göster** doğru koordinat ve zoom değerini iletir, panel state'ini değiştirmez.
- Notice kapatma yalnızca mevcut mesajı gizler; yeni notice yeniden görünür.
- Her arıza tipi doğru ikon metadata'sına sahiptir; bilinmeyen tip güvenli varsayılana düşer.
- Seçili ve seçili olmayan işaretçi stilleri doğru uygulanır.

### Tarayıcı doğrulaması

- 390×844 mobil ve 1280×720 masaüstü görünüm test edilir.
- Arama paneli açılır, adres aranır, sonuç seçilir ve beklenen responsive kapanma davranışı görülür.
- Her kategori işaretçisi doğru ikonla ve seçili durumda belirgin görünür.
- İşaretçi tıklaması detay panelini açar.
- Detay kapatılıp kompakt özetten yeniden açılabilir.
- **Haritada göster** seçili arızayı görünür ve uygun yakınlaştırılmış konuma getirir.
- Başarı/hata bildirimi kapatılır; sonraki yeni bildirim tekrar görünür.
- Tüm yeni kontroller klavye ile çalışır ve odak görünürdür.
- Tarayıcı konsolunda ilgili hata veya React uyarısı bulunmaz.
- Mobilde paneller **Arıza Bildir** eylemini veya haritanın çoğunu örtmez.

## 15. Kabul Kriterleri

Çalışma aşağıdaki koşulların tümü sağlandığında tamamlanmış sayılır:

1. Mobilde arama ve detay kapalı, masaüstünde arama açık ve detay kapalı başlar.
2. Kullanıcı arama ve detay panellerini bağımsız açıp kapatabilir.
3. Mobilde arama sonucu seçimi paneli kapatır; masaüstünde panel açık kalır.
4. **Arıza Bildir** detayı kapalıyken de erişilebilirdir.
5. Bir işaretçiye tıklamak ilgili detayı açar ve haritayı arızaya odaklar.
6. Detaydaki **Haritada göster** düğmesi doğru arızaya odaklanır ve panel durumunu değiştirmez.
7. Tüm arıza tipleri renk yanında ayırt edilebilir bir ikona sahiptir.
8. Seçili işaretçi boyut, halka ve gölgeyle belirginleşir.
9. Görünür bildirimler kapatılabilir ve yeni olaylar yeni bildirim gösterebilir.
10. Açma/kapama kontrolleri klavye ve ekran okuyucuyla anlaşılır biçimde çalışır.
11. Mobil ve masaüstü tarayıcı doğrulaması ile otomatik testler geçer.
