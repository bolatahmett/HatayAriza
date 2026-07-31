# Harita Üzerinde Arıza Keşfi Tasarımı

Tarih: 31 Temmuz 2026  
Durum: Kullanıcı tarafından onaylandı

## Amaç

Haritadaki açık arızaların doğrulanma gücünü ve yaşını tek bakışta görünür yapmak; kullanıcıların arızaları tür bazında keşfedip en çok doğrulanandan başlayarak incelemesini sağlamak.

## Marker ve popup

- Her açık arıza marker'ında `✓ 4 · 5 sa` biçiminde doğrulanma sayısı ve aktiflik süresi sürekli görünür.
- Süre, raporun `created_at` zamanı ile mevcut zaman arasından türetilir ve saat/gün düzeyinde kompakt gösterilir.
- Marker seçildiğinde Google Maps üzerinde bir popup açılır.
- Popup; arıza türü, açıklama, durum, aktiflik süresi ve doğrulanma sayısını gösterir.
- Aynı anda yalnızca bir arıza popup'ı açık olur.
- Harita veya başka bir marker seçildiğinde mevcut popup kapanır ya da yeni seçime taşınır.
- Uzak zoom seviyelerinde etiket daha kompakt sunularak haritanın okunabilirliği korunur.

## Arıza listesi

- Mevcut alt panel, `Arıza Bildir` eylemini sabit tutan iki seviyeli bir keşif alanına dönüşür.
- İlk seviyede açık arızalar türlere göre sayılır ve `Su · 8`, `Elektrik · 3` biçiminde gösterilir.
- Sayısı sıfır olan türler listede gösterilmez.
- Bir tür seçildiğinde ikinci seviye yalnızca o türdeki açık arızaları gösterir.
- Arızalar doğrulanma sayısı yüksekten düşüğe sıralanır; eşitlikte daha yeni rapor önce gelir.
- `Türlere dön` kontrolü kategori özetine geri götürür.
- Liste sınırlı yükseklikte kayar; mobilde haritanın önemli kısmı görünür kalır.

## Liste-harita etkileşimi

- Bir liste satırı seçildiğinde ilgili rapor seçilir.
- Harita rapor koordinatına yakınlaşır.
- İlgili marker'ın popup'ı açılır.
- Marker seçimi de aynı raporu alt panelde seçili hale getirir.
- Mevcut doğrulama, doğrulamayı geri alma, silme ve arıza bildirme yetenekleri korunur.

## Bileşen sınırları

- Saf listeleme kuralları `report-view` katmanında tür sayımı ve sıralama yardımcıları olarak tutulur.
- Alt panel kategori ve rapor listesi durumunu sunar; harita API'sine doğrudan erişmez.
- `IncidentMap`, seçili tür/rapor state'ini ve panel-harita koordinasyonunu yönetir.
- `MapCanvas`, marker etiketi, Google Maps popup'ı ve `flyTo` davranışını yönetir.

## Erişilebilirlik ve responsive davranış

- Kategori ve arıza satırları gerçek düğmelerdir; klavye ile kullanılabilir ve görünür odak taşır.
- Sayılar ve marker bilgileri yalnızca görsel simgelere dayanmaz; erişilebilir adlarda metinle açıklanır.
- Popup içeriği kısa ve okunur kalır.
- Mobil referans görünümde panel kontrollü yüksekliğe ve kaydırılabilir listeye sahiptir.
- Masaüstünde panel mevcut sol-alt konumunu ve genişliğini korur.

## Testler

- Açık arızaların tür sayıları doğru hesaplanır; çözülen arızalar sayılmaz.
- Tür içi liste doğrulama sayısına ve eşitlikte tarihe göre sıralanır.
- Marker etiketi doğrulama sayısı ile aktiflik süresini gösterir.
- Marker seçimi doğru popup içeriğini açar.
- Tür seçimi doğru listeyi; `Türlere dön` kategori görünümünü açar.
- Liste satırı seçimi doğru koordinata zoom isteği gönderir ve popup'ı açar.
- Mobil ve masaüstü görünümde panel, marker ve popup tarayıcıda doğrulanır.

## Kabul kriterleri

1. Her açık arıza marker'ında doğrulama sayısı ve aktiflik süresi görünür.
2. Marker seçimi ayrıntı popup'ını açar.
3. Alt panel önce türleri ve açık arıza sayılarını gösterir.
4. Tür seçimi, arızaları en çok doğrulanandan en aza sıralar.
5. Liste satırı haritada ilgili arızaya yakınlaşır ve popup'ı açar.
6. `Arıza Bildir` eylemi her panel seviyesinde görünür ve çalışır.
7. Mevcut doğrulama, silme ve raporlama davranışları bozulmaz.
8. Otomatik testler, lint, üretim derlemesi ve responsive tarayıcı kontrolü geçer.
