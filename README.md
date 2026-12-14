# AquaStudio 3D

**[Canlı demoyu aç](https://umutc4n.github.io/aquastudio-3d/)** · [İlk akvaryum](#ilk-akvaryum) · [Kurulum](#kurulum) · [Mimari](#mimari)

AquaStudio 3D, tarayıcıda çalışan bir tatlı su ve deniz akvaryumu simülasyonudur. 24 balık türünden bir topluluk kurun, dört hazır temadan birini seçin veya 12 dekorla kendi düzeninizi oluşturun, suyun gün boyunca nasıl değiştiğini izleyin.

Bir parça yem dibe çöktüğünde onu bir çöpçü balığı yiyebilir. Yenmeden kalırsa parçalanır, suyun besin yükünü artırır ve ışık alan camlarda yosun gelişimini besler. Filtreyi, aydınlatmayı veya balık sayısını değiştirdiğinizde bu döngünün sonuçlarını **Tank → Su analizi** bölümünde görebilirsiniz.

[![AquaStudio 3D’de Mercan Resifi teması, kaya kemeri ve deniz balıkları](assets/mercan-resifi.png)](https://umutc4n.github.io/aquastudio-3d/)

<a id="ilk-akvaryum"></a>

## İlk akvaryum

1. **Dizayn** sekmesinde **Doğal Amazon** temasını seçin. Kumun üzerindeki bitkileri, kayaları ve hava taşını istediğiniz gibi yerleştirin.
2. **Balıklar** sekmesinden birkaç Neon Tetra ekleyin. Birine tıklayıp sürüden uzaklaştığında nasıl geri döndüğünü izleyin.
3. **Yem** verin. Tür panelinde her bireyin açlık ve stres değerlerini, **Tank** panelinde kalan yemi takip edin.
4. Aydınlatmayı **Oto** konumunda tutup hızı **4×** yapın. Gece ile gündüz arasında oksijen ve cam yosunu eğilimini karşılaştırın.

> [!TIP]
> Cama tutunan bir Cüce Vatoz ekleyin. Yosun biriktiğinde vatozun beslendiği bölgelerle manyetik sileceğin temizlediği şeritleri karşılaştırabilirsiniz.

## Kontroller

| İşlem | Nasıl yapılır? |
| --- | --- |
| Kamerayı çevirme ve yakınlaştırma | Sahneyi sürükleyin ve fare tekerleğini kullanın. |
| Balık seçme | Akvaryumdaki balığa veya tür panelinde **Balıklarım** listesindeki adına tıklayın. Ekleme ve seçim kamerayı yakınlaştırmaz. |
| Yakından izleme | Seçtiğiniz balık için **Takip Et** düğmesini kullanın. **Takibi bırak** önceki açıya döner. **Esc** ve paneli kapatma da takibi bitirir. **Kamerayı sıfırla** genel görünüme döner. |
| Ad değiştirme | **Balıklarım** listesindeki kaleme tıklayın. En fazla 24 karakter yazıp **Enter** veya onay işaretiyle kaydedin. **Esc** düzenlemeyi iptal eder. |
| Cinsiyet seçme | Tür panelinde **Yeni balık** satırından **Dişi**, **Erkek** veya **Rastgele** seçip **Ekle**’ye basın. Soldaki **+** ile hızlı eklemede ve doğumlarda cinsiyet rastgele belirlenir. |
| Dekor düzenleme | **Dizayn** sekmesinden dekor seçip kuma tıklayın. **R** döndürür, **Esc** yerleştirmeyi iptal eder, **Delete** seçili dekoru kaldırır. |
| Panel taşıma | Tutamağı sürükleyin veya tutamağa odaklanıp yön tuşlarını kullanın. **Shift** adımı büyütür, **Home** konumu sıfırlar. |
| Fotoğraf çekme | **H** ile izleme moduna geçin ve **PNG İndir** düğmesini kullanın. |
| Simülasyonu yönetme | Üst çubuktan duraklatın veya **0,5×**, **1×**, **2×**, **4×** hızlarından birini seçin. Duraklatıldığında kamera çalışır. |

## Su ve cam bakımı

Üst çubuktaki damla **berraklığı** gösterir. Berrak suyun içinde de amonyak birikebilir. **Tank** panelinde gazlar mg/L, azot bileşikleri mg N/L, tuzluluk ‰ olarak gösterilir. Su hacmi, nominal tank ölçülerinden kum ve su çizgisi hesaba katılarak tahmin edilir. Dekorların kapladığı hacim bu hesapta yer almaz.

| Gözlem | Simülasyonda ne oluyor? | İlgili kontrol |
| --- | --- | --- |
| Dipte yem kalıyor | Açlığa göre her seferinde 1–18 parça düşer. Tankta en fazla 40 parça bulunabilir. Yenmeyen yem ve sindirim atıkları zamanla parçalanır. | **Yem** ve kalan yem sayısı |
| Filtrenin debisi azalıyor | Süngerde biriken parçacıklar akışı yavaşlatır. Biyofiltrenin iki aşaması oksijen kullanarak amonyağı nitrite, nitriti nitrata dönüştürür. | **Motor** ve **Süngeri temizle** |
| Oksijen gece azalıyor | Bitkiler ve cam kolonileri ışıkta CO₂ ve azot tüketerek oksijen üretir. Solunum geceleri de sürer. Hava taşı sürekli, hazine sandığı aralıklı çalışır. | **Oto**, **Hava Taşı Difüzörü** |
| Camın bazı bölgeleri daha hızlı yeşeriyor | Işık, derinlik, bulanıklık, akıntı, besin ve komşu koloniler büyümeyi etkiler. Vatoz ve Yosun Blenny ağızlarının değdiği alanlarda beslenir. | **Cam Temizle** ön ve iki yan camı şeritler halinde siler. |
| Su seviyesi düşüyor | Buharlaşmayla su azalır ve tuz tankta kalır. | **Tamamla** eksik hacmi tatlı suyla geri getirir. |
| Atık ve çözünmüş maddeler birikiyor | Sifon dipteki kalıntıları ve çekilen sudaki yükü uzaklaştırır. Cama tutunmuş koloniler yerinde kalır. | **Su Yenile** önce eksik suyu tamamlar, seviyeyi 9,5 cm indirir ve aynı su tipinde taze su ekler. |

Cam yosunu yüzdesi, üç camdaki ortalama yoğunluğu yüzey alanına göre ağırlıklandırır. Eğilim, değişimi dakika başına yüzde puan olarak gösterir. Biyofiltre yüzdesi iki dönüşüm aşamasından kapasitesi daha düşük olanı, hava çıkışı sayısı o anda etkin olan kaynakları gösterir.

## Balıklar ve zaman

Tatlı su ve deniz suyu kataloglarında **12’şer tür** bulunur. Tür panelindeki birey satırlarında boy, yaş, cinsiyet, açlık, sağlık, stres ve varsa baskın stres nedeni görünür. Son sekiz olayı **Tank → Akvaryum günlüğü** bölümünde bulabilirsiniz.

- **Davranış** — Sürü büyüklüğü, yakındaki avcılar, su sıcaklığı, pH ve oksijen balıkların davranışını etkiler. Oksijen düştüğünde balıklar yüzeye yönelebilir. Uzun süren stres hastalığa, açlık ve ağır koşullar ölüme yol açabilir. Avlanma dışındaki ölümler organik yüke eklenir.
- **Büyüme ve üreme** — Beslenen yavrular büyür. Yeterli alana sahip, sağlıklı, aynı türden yetişkin dişi ve erkek bir gün uygun koşullarda kalırsa eşleşebilir. Kalabalık ve stres yavru gelişimini durdurabilir. Boy sürgüsü yeni balıkları ve yetişkinleri etkiler.
- **Bireyler** — Her balık otomatik bir ad alır. Aynı adlı balıkları numaralarından ayırt edebilirsiniz. Ad değişikliği mevcut cinsiyeti veya üreme durumunu değiştirmez. Sağlık uyarıları ve yeni yaşam olayları balığın adını kullanır.
- **Savunma** — Cüce Balon Balığı ve Dikenli Balon Balığı bir avcı yaklaştığında şişebilir. **Şişmeyi izle** kamerayı değiştirmeden hareketi başlatır. Duraklatma sırasında animasyon, zaman yeniden akınca ilerler.

| Saat | Otomatik ışık |
| --- | --- |
| 06.00–07.00 | Alacakaranlık |
| 07.00–18.00 | Gündüz |
| 18.00–20.00 | Gün batımı |
| 20.00–06.00 | Ay ışığı |

**1×** hızda bir gün dört dakika, **4×** hızda yaklaşık bir dakika sürer. Elle ışık seçmek aydınlatmayı sabitler. Saat ve yaş ilerlemeye devam eder. **Oto** gün döngüsüne geri döner.

## Kayıt ve taşıma

Tatlı su ve deniz suyu akvaryumları ayrı saklanır. Diğer tanka geçtiğinizde, sekmeyi gizlediğinizde veya uygulamayı kapattığınızda o tankın zamanı durur. İlk kez başka bir su tipine geçmek boş bir tank açar. Hazır tema yeni bir su tipinde başlangıç popülasyonu oluşturabilir.

- Uygulama her 10 simülasyon saniyesinde, önemli düzen değişikliklerinde ve sayfadan ayrılırken aynı tarayıcı ve adreste otomatik kayıt alır.
- Başka bir tarayıcıya veya cihaza taşımak için **Tank → Dışa Aktar** ile JSON dosyasını kaydedin. Hedefte **İçe Aktar** seçeneğini kullanın.
- Sürüm 2 kaydı balıkların adını, cinsiyetini, sağlığını, sindirimini, üremeyi, saati, su kimyasını, bitki büyümesini, cam kolonilerini, yemi, atıkları ve devam eden bakımı içerir. Eski sürüm 2 kayıtlarında adı olmayan balıklara mevcut numaralarından sabit bir ad atanır. Kamera, kabarcıklar ve geçici animasyonlar yeniden oluşturulur.

> [!IMPORTANT]
> İçe aktarma dosyadaki su tipine ait mevcut kaydı değiştirir. Önce bir kopya dışa aktarın. Aynı adreste iki sekme açıkken son kayıt öncekinin üzerine yazılabilir. Yerel sunucu ve GitHub Pages ayrı tarayıcı depoları kullanır.

## Kurulum

Yerel geliştirme için Node.js 22 veya üzeri, npm ve WebGL 2 destekli bir tarayıcı önerilir.

~~~sh
git clone https://github.com/umutc4n/aquastudio-3d.git
cd aquastudio-3d
npm ci
npm run dev
~~~

[Yerel akvaryumu açın](http://127.0.0.1:5177/). Geliştirme sunucusu 5177 numaralı bağlantı noktasını kullanır. Bu adres doluysa otomatik olarak başka bir bağlantı noktasına geçmez.

| Komut | Sonuç |
| --- | --- |
| `npm run build` | TypeScript denetimini çalıştırır. Vite üretim dosyalarını göreli yollarla `dist/` altına yazar. |
| `npm run preview` | Son derlemeyi yerel olarak sunar. Terminalde gösterilen adresi açın. |

Kaynak kod `main` dalındadır. [Canlı demo](https://umutc4n.github.io/aquastudio-3d/) ayrı bir [`gh-pages`](https://github.com/umutc4n/aquastudio-3d/tree/gh-pages) dalından yayınlanır ve kaynak kodun son sürümünden farklı olabilir.

## Mimari

React ve Tailwind CSS arayüzü, TypeScript sınıfları simülasyon durumunu, Three.js sahneyi ve hareketi yönetir.

| Alan | Sorumluluk |
| --- | --- |
| [App](src/App.tsx) ve [arayüz bileşenleri](src/components) | Kullanıcı komutlarını motora gönderir, tank ölçümlerini ve seçili bireyi gösterir. |
| [AquariumEngine](src/engine/AquariumEngine.ts) ve [SimulationClock](src/engine/SimulationClock.ts) | Girdiyi, zamanı, gün ışığını, kamera takibini, güncelleme sırasını ve kaynakların serbest bırakılmasını yönetir. |
| [FishManager](src/engine/FishManager.ts), [FishEntity](src/engine/FishEntity.ts) ve [balık modülleri](src/engine/fish) | Popülasyon, bireysel davranış, fizyoloji, yaşam döngüsü, animasyon ve çarpışma hesaplarını paylaşır. |
| [FishMeshFactory](src/engine/FishMeshFactory.ts) ve [tür kataloğu](src/data) | Katalog portreleri ve sahne için aynı tür tanımlarından gövde, yüzgeç, desen ve yüz modelleri üretir. |
| [WaterSystem](src/engine/WaterSystem.ts) ve [ekoloji modülleri](src/engine/ecology) | Sıcaklık, su seviyesi, bakım, besin bütçesi, gazlar, azot dönüşümleri ve cam hücrelerini yönetir. |
| [DecorManager](src/engine/DecorManager.ts), [ParticleSystem](src/engine/ParticleSystem.ts) ve [TankEnvironment](src/engine/TankEnvironment.ts) | Dekorların konumunu, hava çıkışlarını, yem ve atıkları, su yüzeyini ve aydınlatmayı sahneye taşır. |
| [LayoutStore](src/engine/LayoutStore.ts) ve [SimulationState](src/engine/SimulationState.ts) | JSON ve yerel kayıtları sahneye uygulamadan önce doğrular. |

<details>
<summary>Modelin varsayımları ve doğrulama sınırları</summary>

- **Ölçek ve çarpışma** — Bir sahne birimi 10 cm’dir. Balıkların görsel boyu eğrisel ölçeklenir. Hareketli gövde ve yüzgeçlerin sınırları her pozda yeniden hesaplanır. Kum yüzeyi ve dalganın en düşük noktası hesaba katılır. Dar alanda görsel ölçek sınırlanabilir. Kayıtlı biyolojik boy korunur.
- **Temas** — Katı dekor ve ekipman kutularla, balıklar arası temas yaklaşık yarıçaplarla modellenir. Bitkilerin arasından geçilebilir. Dolu bir tankta uygun boşluk kalmadığında cam, kum ve su sınırları önceliklidir.
- **Zaman ve su** — Su tek bir karışım olarak ele alınır. Kimya 0,25 saniyelik adımlarla güncellenir. Ön ve iki yan cam toplam 208 × 52 hücreden oluşur. Kare başına en fazla 0,2 gerçek saniye işlenir. Çok düşük kare hızında zaman yavaşlayabilir.
- **Yaşam döngüsü** — Elle eklenen balıklar hesaplanan ömürlerinin %16’sında başlar. Yavru gelişimi lepisteste 24, resif köpekbalığında 90, diğer türlerde 5 simülasyon günü sürer. Başarılı döngü başına bir yavru oluşur. Türlere özgü genetik, yumurta ve larva evreleri, hastalık etkenleri ve tedaviler ayrı ayrı modellenmez.
- **Savunma** — Balon balığının şişme, bekleme ve sönme döngüsü yaklaşık 5,1 saniyedir. Otomatik tepkiler arasında en az 8 simülasyon saniyesi vardır. Şişme oranı %55’e ulaştığında avcı hedefi bırakır.
- **Eski kayıtlar** — Etkin kayıt `aquastudio-3d-layout-v2` anahtarındadır. Su tipi değişince önceki tankın anahtarına su tipi eklenir. Sürüm 1 yalnızca düzen içerir. Eksik termostat 25,5 °C ve açık kabul edilir. Eski yerel kayıt boş, eski JSON varsayılan popülasyonla açılır.
- **Doğrulama** — Depoda otomatik test komutu yoktur. Görsel kontrolde ateş yılan balığının dar köşelerdeki dönüşlerini, su yenilenirken yüzey sınırını ve balon balığının şişerken dekorlara yaklaşmasını izleyin. Kayıt kontrolünde duraklatılmış iki tank arasında geçiş yapıp saatleri ve bireyleri karşılaştırın.

</details>

## Modelin dayandığı kaynaklar

Bu simülasyon eğitim ve gözlem amaçlıdır. Su değerleri, tür davranışları ve büyüme hızları sanal tank için ayarlanmıştır. Gerçek bir akvaryumun bakımı veya hastalık tedavisi için kullanılmamalıdır.

- **Filtrasyon ve cam kolonileri** — [Texas A&M su devridaimi ve filtrasyon ilkeleri](https://extension.rwfm.tamu.edu/wp-content/uploads/sites/8/2013/09/Principles-of-Water-Recirculation-and-Filtration-in-Aquaculture.pdf#page=2) ve [EPA yüzeye tutunan algler kılavuzu](https://www.epa.gov/sites/default/files/2019-03/documents/tech-guidance-streams-small_rivers.pdf#page=77).
- **Su kimyası** — [MSD Veterinary Manual](https://www.msdvetmanual.com/exotic-and-laboratory-animals/aquatic-systems/environmental-diseases-of-aquatic-animals-in-aquatic-systems) ve [USGS çözünmüş oksijen özeti](https://www.usgs.gov/water-science-school/science/dissolved-oxygen-and-water/). pH ve tamponlama basitleştirilmiştir. Besin birimi başına 8 mg azot bu modele özgü bir katsayıdır.
- **Balon balığı modelleri** — [Fluval cüce balon balığı profili](https://fluvalaquatics.com/ca/wp-content/uploads/2022/02/Species-Spotlight_Dwarf-Pufferfish_EN.pdf) ve [Florida Museum dikenli balon balığı profili](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/balloonfish/).
