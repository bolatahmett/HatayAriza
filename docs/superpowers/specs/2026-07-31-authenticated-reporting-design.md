# Kimlik Doğrulamalı Arıza Bildirme Tasarımı

Tarih: 31 Temmuz 2026  
Durum: Kullanıcı tarafından onaylandı

## Amaç

Harita ve açık arıza keşfini herkes için erişilebilir tutarken arıza bildirme, arıza doğrulama, doğrulamayı geri alma ve kullanıcının kendi bildirimini silme işlemlerini doğrulanmış Google veya Apple hesabına bağlamak. Böylece anonim cihaz kimliğine dayalı mevcut koruma, hesap tabanlı sahiplik ve denetlenebilirlikle değiştirilir.

## Onaylanan kapsam

- Harita, marker popup'ları, tür özetleri ve arıza listeleri giriş yapmadan görüntülenebilir.
- `Arıza Bildir` ve `Onayla` eylemleri giriş gerektirir.
- Google ile giriş ve Apple ile giriş Supabase Auth üzerinden sağlanır.
- Girişten sonra kullanıcının başlattığı işlem otomatik olarak devam eder.
- Oturum mobil tarayıcıda kalıcı tutulur; her işlemde yeniden giriş istenmez.
- Kullanıcının e-posta adresi moderasyon amacıyla saklanır fakat halka açık hiçbir yanıta veya görünüme eklenmez.
- Uygulama içi yönetici paneli bu çalışmanın kapsamında değildir. Gerektiğinde inceleme Supabase yönetim araçları üzerinden yapılır.

## Değerlendirilen yaklaşımlar

### Supabase Auth ve veritabanı seviyesinde yetkilendirme — seçilen yaklaşım

Google ve Apple OAuth oturumları Supabase Auth tarafından yönetilir. Arıza ve doğrulama sahipliği `auth.uid()` ile belirlenir; RLS politikaları ve veritabanı fonksiyonları girişsiz yazmayı reddeder. Mevcut Supabase veri katmanıyla doğrudan bütünleştiği için en az ek altyapıyla güçlü sunucu tarafı güvenlik sağlar.

### Yalnızca arayüzde giriş kontrolü — reddedildi

Arayüz girişsiz kullanıcıyı durdursa bile anonim Supabase RPC ve tablo izinleri doğrudan çağrılabilir. Bu yaklaşım kötüye kullanımı gerçek anlamda engellemez.

### Ayrı Next.js API yetkilendirme katmanı — ertelendi

Tüm yazma işlemlerinin özel bir API üzerinden geçirilmesi güvenli olabilir ancak bu proje için ek sunucu kodu, oturum doğrulama katmanı ve bakım yükü oluşturur. Mevcut Supabase RLS modeli aynı güvenlik sınırını daha sade sağlar.

## Mobil kullanıcı akışı

### Herkese açık kullanım

- Kullanıcı giriş yapmadan haritayı hareket ettirebilir, marker'ları ve popup ayrıntılarını açabilir.
- Tür bazlı arıza sayılarını ve sıralı arıza listelerini inceleyebilir.
- Giriş gerektiren eylemler görünür kalır; böylece kullanıcı uygulamanın temel amacını anlayabilir.

### Giriş gerektiren eylem

1. Girişsiz kullanıcı `Arıza Bildir` veya bir arızanın `Onayla` eylemine dokunur.
2. Haritanın üzerinde mobil uyumlu bir alt pencere açılır.
3. Pencerede `Google ile devam et` ve `Apple ile devam et` seçenekleri, veri kullanımına ilişkin kısa açıklama ve iptal kontrolü bulunur.
4. Başlatılan eylem, hedef arıza kimliği gibi yalnızca gerekli bilgilerle süreli ve tek kullanımlık olarak tarayıcı oturumunda saklanır.
5. Kullanıcı seçilen OAuth sağlayıcısına yönlendirilir.
6. Başarılı dönüşte Supabase oturumu oluşturulur ve bekleyen eylem bir kez devam ettirilir.
7. Bekleyen işlem tüketildikten, süresi dolduktan veya kullanıcı iptal ettikten sonra silinir.

### Eylemi sürdürme davranışı

- `Arıza Bildir` için giriş tamamlandığında arıza oluşturma akışı açılır ve haritanın önceki görünümü mümkün olduğunca korunur.
- Kullanıcı formu doldurduktan sonra oturumu sona ererse taslak korunur; yeniden girişin ardından gönderim tekrar denenebilir.
- `Onayla` için giriş tamamlandığında ilgili rapor doğrulanır, harita aynı marker'a odaklanır ve popup güncel sayıyla açılır.
- OAuth başarısız olur veya iptal edilirse hiçbir yazma işlemi yapılmaz; kullanıcı önceki harita bağlamına döner.
- Uygulama tekrar yüklenirse süresi dolmuş veya daha önce tüketilmiş bir eylem yeniden çalıştırılmaz.

## Oturum deneyimi

- Supabase istemcisinde oturum kalıcılığı ve token yenileme etkinleştirilir.
- Uygulama yüklenirken oturum durumu çözülene kadar giriş gerektiren eylem yanlışlıkla çalıştırılmaz.
- Oturum değişiklikleri merkezi bir auth bağlamında izlenir.
- Küçük bir hesap kontrolü kullanıcının giriş durumunu gösterir ve çıkış yapmasını sağlar.
- Çıkış yapıldığında özel kullanıcı bilgileri ve bekleyen eylemler temizlenir; haritanın herkese açık kullanımı sürer.

## Veri modeli

### Arızalar

- `reports` tablosuna Supabase Auth kullanıcısını gösteren nullable bir `user_id` alanı eklenir.
- Yeni kayıtların `user_id` değeri istemciden güvenilir kabul edilmez; veritabanı aktif `auth.uid()` değeriyle eşleştirir veya politika ile doğrular.
- Yeni arıza oluşturmak için doğrulanmış oturum zorunludur.
- Yeni bir arızayı yalnızca kaydı oluşturan kullanıcı silebilir.

### Doğrulamalar

- Yeni doğrulamalar anonim `device_token` yerine `user_id` ile ilişkilendirilir.
- Aynı `report_id` ve `user_id` çifti için yalnızca bir aktif doğrulama bulunabilir.
- Doğrulama ekleme ve geri alma fonksiyonları kullanıcı kimliğini parametre olarak almaz; aktif oturumdaki `auth.uid()` değerini kullanır.
- Doğrulama sayısı eski ve yeni doğrulamaların toplamından üretilmeye devam eder.

### E-posta ve kullanıcı bilgileri

- Doğrulanmış e-posta Supabase'in özel `auth.users` şemasında tutulur.
- E-posta `reports` tablosuna kopyalanmaz ve herkese açık sorgulara, marker popup'larına, listelere veya hata kayıtlarına dahil edilmez.
- Arıza ve doğrulama kayıtları yalnızca `user_id` taşır; yetkili incelemede bu kimlik Supabase yönetim araçlarıyla e-postaya bağlanabilir.
- Google/Apple sağlayıcı erişim ve yenileme anahtarları uygulama veritabanında saklanmaz.
- Apple kullanıcısı `E-postamı Gizle` seçerse Apple'ın sağladığı relay adresi saklanır. Gerçek e-posta elde edilmeye veya kullanıcı gizlilik tercihi aşılmaya çalışılmaz.

## Eski anonim kayıtların geçişi

- Mevcut anonim arızalar silinmez ve herkese açık haritada görünmeye devam eder.
- Mevcut doğrulamalar korunur; böylece geçmiş doğrulama sayıları değişmez.
- Eski cihaz kimliklerinden gerçek hesap sahipliği güvenilir biçimde çıkarılamadığı için geriye dönük kullanıcı eşleştirmesi yapılmaz.
- Eski arızaların `user_id` değeri boş kalır ve bu kayıtlar hesap üzerinden sahiplenilemez.
- Anonim yazma yetkileri geçiş tamamlandıktan sonra kaldırılır; eski istemci sürümleri yeni anonim kayıt oluşturamaz.

## Yetkilendirme ve güvenlik

- Herkese açık rol yalnızca gerekli rapor okuma alanlarına erişebilir.
- Rapor oluşturma, doğrulama, doğrulamayı geri alma ve sahip olunan raporu silme yalnızca `authenticated` rolüne verilir.
- RLS politikaları yeni raporda `user_id = auth.uid()` koşulunu uygular.
- `SECURITY DEFINER` kullanılan fonksiyonlar sabit `search_path`, null oturum kontrolü ve açık yetki kontrolleri taşır.
- İstemciden e-posta, kullanıcı kimliği veya sahiplik belirleyen başka bir değer güvenilir kabul edilmez.
- Mevcut günlük kötüye kullanım sınırları cihaz yerine kullanıcı hesabına uygulanır.
- Sunucudan dönen hatalar e-posta veya sağlayıcı ayrıntısı sızdırmadan kullanıcı dostu mesajlara dönüştürülür.
- OAuth geri dönüşü yalnızca izin verilen uygulama adreslerine yapılır; dış URL'ye açık yönlendirme kabul edilmez.

## Moderasyon ve gizlilik

- Giriş penceresi e-postanın hesap güvenliği, kötüye kullanım önleme ve yanlış bildirim incelemesi amacıyla tutulduğunu açıklar.
- Uygulama içi yönetici paneli yapılmaz.
- Yetkili inceleme Supabase Authentication kullanıcı listesi ve `user_id` ile ilişkili arıza kayıtları üzerinden yürütülür.
- Genel kullanıcılar başka kullanıcıların e-posta adresini veya kimlik sağlayıcı ayrıntılarını okuyamaz.
- Gelecekte yönetici paneli eklenirse yönetici yetkisi istemci tarafındaki e-posta listesine değil sunucu tarafından doğrulanan role dayanmalıdır.

## Sağlayıcı yapılandırması

- Google OAuth uygulaması için yetkili origin ve Supabase callback adresleri yapılandırılır.
- Apple için Services ID, web alan adı, callback adresi ve istemci gizli anahtarı yapılandırılır.
- Yerel geliştirme ve üretim dönüş adresleri Supabase izin listesine ayrı ayrı eklenir.
- Gizli değerler kaynak koduna veya `NEXT_PUBLIC_` değişkenlerine yazılmaz.
- Gerekli panel adımları ve ortam değişkenleri README'de belgelenir.
- Apple web OAuth gizli anahtarının süreli olması nedeniyle yenileme sorumluluğu operasyon notuna eklenir.

## Hata durumları

- Sağlayıcı reddi veya kullanıcı iptali: bekleyen yazma yapılmaz, giriş penceresi hata durumunu gösterir.
- Ağ kesintisi: kullanıcı aynı eylemi güvenli biçimde tekrar deneyebilir.
- Süresi dolmuş oturum: taslak veya hedef rapor korunur, yeniden giriş istenir.
- Daha önce doğrulanmış arıza: ikinci kayıt oluşturulmaz; güncel doğrulama durumu gösterilir.
- Silinmiş veya kapanmış hedef arıza: bekleyen onay iptal edilir ve anlaşılır bildirim gösterilir.
- OAuth dönüşünde geçersiz hedef: yalnızca uygulamanın güvenli varsayılan harita sayfasına dönülür.

## Test stratejisi

### Birim ve bileşen testleri

- Girişsiz kullanıcı için raporlama ve doğrulama eylemleri giriş penceresini açar.
- Giriş yapmış kullanıcı aynı eylemlere doğrudan devam eder.
- Bekleyen eylem doğru kaydedilir, bir kez tüketilir ve süresi dolunca reddedilir.
- OAuth hatası yazma işlemi üretmez.
- Çıkış özel oturum durumunu ve bekleyen eylemi temizler.
- E-posta hiçbir genel bileşen çıktısında veya report DTO'sunda bulunmaz.

### Veri katmanı testleri

- Girişsiz rol rapor ekleyemez, doğrulama yapamaz ve kayıt silemez.
- Giriş yapmış kullanıcı yalnızca kendi `user_id` değeriyle rapor oluşturabilir.
- Aynı kullanıcı aynı arızayı ikinci kez doğrulayamaz.
- Kullanıcı yalnızca kendi doğrulamasını geri alabilir ve kendi yeni raporunu silebilir.
- Eski anonim kayıtlar okunabilir ve sayımlara katılır.
- Genel okuma sorguları e-posta döndürmez.

### Uçtan uca doğrulama

- Mobil görünümde giriş penceresi, OAuth dönüşü ve devam eden işlem akışı kontrol edilir.
- Marker/popup bağlamının giriş yönlendirmesinden sonra korunması doğrulanır.
- Oturumun sayfa yenileme sonrasında devam ettiği doğrulanır.
- Lint, tür kontrolü, testler ve üretim derlemesi çalıştırılır.

## Kapsam dışı

- Uygulama içi yönetici veya moderasyon paneli
- E-posta/parola, SMS ya da anonim hesapla giriş
- Kullanıcıların birbirlerinin profil veya e-posta bilgilerini görmesi
- Eski anonim arızaların otomatik olarak yeni hesaplara devredilmesi
- Google veya Apple sağlayıcı token'larıyla başka servislerin çağrılması

## Kabul kriterleri

1. Harita ve tüm arıza keşif yüzeyleri girişsiz çalışır.
2. Girişsiz `Arıza Bildir` ve `Onayla` eylemleri Google/Apple giriş penceresini açar.
3. Başarılı girişten sonra bekleyen işlem yalnızca bir kez devam eder.
4. Oturum mobil tarayıcıda sayfa yenilemeleri arasında korunur.
5. Yeni arıza ve doğrulamalar doğrulanmış Supabase kullanıcı kimliğine bağlanır.
6. Aynı hesap aynı arızayı yalnızca bir kez doğrulayabilir.
7. Kullanıcı yalnızca kendi yeni bildirimini silebilir.
8. E-posta Supabase Auth'ta saklanır fakat halka açık hiçbir veri veya arayüzde görünmez.
9. Eski anonim arızalar ve doğrulama sayıları korunur.
10. Anonim kullanıcı doğrudan API çağrısıyla yazma işlemi gerçekleştiremez.
11. Google ve Apple yapılandırma adımları belgelenir ve gizli anahtarlar istemciye açılmaz.
12. Otomatik testler, lint, tür kontrolü ve üretim derlemesi geçer.
