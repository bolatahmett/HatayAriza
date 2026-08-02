# HatayArıza Kompakt Harita Çalışma Alanı Tasarımı

Tarih: 2 Ağustos 2026  
Durum: Kullanıcı en uygun UX yönünün seçimini ve uygulanmasını devretti

## Amaç

Haritayı ekranın baskın yüzeyi haline getirirken açık bildirimleri, hesap işlemlerini ve harita araçlarını daha az yer kaplayan, kolay keşfedilen kontrollere dönüştürmek.

## Değerlendirilen Yaklaşımlar

1. **Kompakt açılır yüzeyler (seçilen):** Açık bildirimler varsayılan olarak özet çubuğu olur; hesap ve harita araçları bağımsız köşelere yerleşir. Harita alanını en çok koruyan ve mevcut etkileşim modelini en az bozan seçenektir.
2. **Kalıcı masaüstü yan paneli:** Liste taraması daha hızlıdır ancak kullanıcının şikâyet ettiği alan tüketimini masaüstünde sürdürür ve mobil için ikinci bir model gerektirir.
3. **Yalnızca ikonlardan oluşan kontrol katmanı:** En küçük yüzeyi sağlar ancak bildirim özeti, harita türü ve hesap durumunun keşfedilebilirliğini düşürür.

## Seçilen Yerleşim

- Adres arama kontrolü sol üstte kalır.
- Kullanıcı bilgisi ile giriş/çıkış eylemi arama sütunundan ayrılır ve sağ üstte yer alır.
- Konum, zoom ve harita türü kontrolleri sağ kenarda tek bir dikey araç grubu oluşturur.
- Açık bildirimler alt solda/mobilde altta varsayılan olarak kompakt başlık satırı şeklinde görünür.
- Kompakt satır açık arıza toplamını, aç/kapat kontrolünü ve her zaman erişilebilir **Arıza Bildir** eylemini taşır.
- Kullanıcı özeti açtığında mevcut kategori sayıları ve kategori → arıza listesi akışı aynı yüzey içinde görünür.

## Açık Bildirimler Davranışı

- İlk durum hem mobil hem masaüstünde kapalıdır.
- Kapalı yüzeyde `Açık bildirimler`, toplam açık arıza sayısı ve `Arıza Bildir` bulunur.
- Başlık düğmesi `aria-expanded` ve `aria-controls` kullanır.
- Açık durumda mevcut kategori kartları korunur; bir kategori seçildiğinde panel açık kalır ve arıza listesine geçer.
- Kategori görünümünden türlere dönme davranışı korunur.
- Panel açılıp kapanırken harita, filtre veya seçili rapor state'i sıfırlanmaz.
- Mobil açık panel yüksekliği sınırlandırılır; içerik kayar ve haritanın üst kısmı görünür kalır.

## Hesap Alanı

- Hesap kontrolü bağımsız bir sağ üst katmana taşınır.
- Kimliği doğrulanmış kullanıcı maskeli e-postasını ve `Çıkış yap` düğmesini birlikte görür.
- Anonim kullanıcı `Giriş yap` düğmesini görür.
- Yükleme ve kullanılamama durumları geniş metin satırları yerine aynı kompakt yüzey ailesinde gösterilir.
- Kontrol mobilde ekran dışına taşmaz; maskeli e-posta dar genişlikte kısaltılabilir fakat çıkış eylemi görünür kalır.

## Harita Kamera ve Tür Kontrolleri

- `MapCanvasHandle` şu komutları sunar:
  - `zoomIn(): void`
  - `zoomOut(): void`
  - `setMapType(mapType: 'roadmap' | 'satellite' | 'terrain'): void`
- Başlangıç zoom değeri `11.5`, minimum zoom `9`, maksimum zoom `22` olur.
- Görünür `Yakınlaştır` ve `Uzaklaştır` düğmeleri en az 44×44 piksel dokunma alanına sahiptir.
- Katman düğmesi bir seçim yüzeyi açar; seçenekler `Standart`, `Uydu`, `Arazi` olarak görünür.
- Seçili tür `aria-pressed` ile açıklanır ve düğme etiketi mevcut seçimi belirtir.
- Harita hazır değilken komutlar güvenli biçimde etkisiz kalır; uygulama hata vermez.
- Google Maps yerleşik harita türü ve zoom kontrolleri kapalı kalır; görsel dil mevcut HatayArıza kontrolleriyle tutarlı olur.

## Görsel Sistem

- Mevcut `paper`, `ink`, `terracotta`, `teal` ve `mist` renkleri korunur.
- Kontrol yüzeyleri `bg-paper/95`, ince `ink/10` kenarlık, `shadow-civic` ve `backdrop-blur` ailesini kullanır.
- Yuvarlatılmış yüzeyler, Lucide outline ikonları ve terracotta odak halkası korunur.
- Yeni görünür metinler yalnızca `Açık bildirimler`, toplam sayısı, `Standart`, `Uydu`, `Arazi`, `Yakınlaştır`, `Uzaklaştır` ve mevcut hesap/konum metinleridir.

## Responsive Kurallar

- 390×844 mobil görünümde arama sol üstte, hesap sağ üstte aynı satırda çakışmadan yer alır.
- Harita araçları sağ kenarda, hesap alanının altında ve alt bildirim yüzeyinin üstünde kalır.
- Mobil kapalı bildirim yüzeyi yalnızca kompakt satır ve birincil eylem yüksekliğini kullanır.
- 1280×720 masaüstünde bildirim yüzeyi en fazla 27rem genişlikte kalır; kapalı durumda iki satırı geçmez.
- Hiçbir durumda yatay sayfa kaydırması oluşmaz.

## Erişilebilirlik ve Hata Durumları

- Her ikon düğmesinin Türkçe erişilebilir adı vardır.
- Katman seçimi ve bildirim açma/kapama klavyeyle kullanılabilir.
- Katman yüzeyi dışarı tıklamaya bağımlı değildir; aynı düğmeyle açılıp kapanabilir.
- Harita yüklenemezse üst kontroller görünür kalabilir fakat komutlar güvenli biçimde no-op olur.
- Auth kullanılamıyorsa kısa durum metni `role=status` ile sunulur.

## Test ve Kabul Kriterleri

1. Açık bildirimler ilk renderda kapalıdır; toplam açık arıza sayısı ve `Arıza Bildir` görünürdür.
2. Özet düğmesi paneli açar/kapatır ve doğru `aria-expanded` değerini üretir.
3. Kategori ve arıza listesi davranışı açık panelde korunur.
4. Hesap kontrolü DOM yerleşiminde sağ üst katman içinde, arama panelinden bağımsızdır.
5. Harita seçenekleri `minZoom: 9` ve `maxZoom: 22` ile oluşturulur.
6. Yakınlaştırma/uzaklaştırma komutları Google Maps örneğinin mevcut zoom değerini birer adım değiştirir ve sınırları aşmaz.
7. `Standart`, `Uydu`, `Arazi` seçimleri doğru Google Maps map type değerini uygular.
8. 390×844 ve 1280×720 tarayıcı kontrollerinde yüzeyler çakışmaz; harita baskın kalır.
9. Mevcut rapor seçme, adres arama, konum bulma ve arıza bildirme akışları çalışmaya devam eder.
10. Test, lint ve production build komutları hatasız tamamlanır.
