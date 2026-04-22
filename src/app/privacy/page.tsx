import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import {
  Callout,
  Definition,
  LegalDocument,
  List,
  Paragraph,
  Section,
  SubSection,
} from "@/components/legal/LegalDocument";

export const metadata = {
  title: "Gizlilik Politikası · LingoFlow AI",
  description:
    "LingoFlow AI kullanıcı verilerini nasıl topladığını, işlediğini, Google Gemini API ve Supabase üzerinden nasıl sakladığını; KVKK ve çerez politikası dahil açıklar.",
};

const LAST_UPDATED = "22 Nisan 2026";

export default function PrivacyPage() {
  return (
    <div className="bg-background text-on-background flex min-h-dvh flex-col overflow-x-hidden">
      <LandingHeader />
      <main className="relative flex w-full flex-1 flex-col px-4 pt-24 pb-16 md:px-6 md:pt-28 md:pb-20">
        <LegalDocument
          title="Gizlilik Politikası"
          lastUpdated={LAST_UPDATED}
          intro={
            <>
              <Paragraph>
                Bu Gizlilik Politikası; LingoFlow AI web sitesi ve Chrome
                uzantısı kullanıldığında hangi verilerin toplandığını, bu
                verilerin nasıl işlendiğini ve hangi haklarınızın bulunduğunu
                açıklar. Aşağıdaki metin; web sitesi ziyaretçileri, kayıtlı
                kullanıcılar ve Chrome uzantısını yükleyen son kullanıcılar için
                geçerlidir.
              </Paragraph>
              <Callout>
                Kısa özet: LingoFlow AI Chrome uzantısı, yalnızca sizin
                açıkça seçip <strong>“Analiz Et”</strong> dediğiniz metin
                parçalarını işler. Gezinti geçmişinizi izlemez, sayfa içeriğini
                arka planda okumaz. Verileriniz Google Gemini API üzerinden
                kurumsal gizlilik şartlarıyla analiz edilir ve{" "}
                <strong>yapay zeka modellerinin eğitiminde kullanılmaz</strong>.
                Kişisel kütüphane verileriniz, Supabase üzerinde Satır Düzeyi
                Güvenlik (RLS) ile izole edilmiş biçimde saklanır.
              </Callout>
            </>
          }
        >
          <Section number={1} id="toplanan-veriler" title="Toplanan Veriler">
            <Paragraph>
              LingoFlow AI, hizmetin işleyebilmesi için aşağıdaki veri
              kategorilerini toplar:
            </Paragraph>
            <SubSection title="Hesap Bilgileri">
              <Paragraph>
                Kayıt sırasında sağladığınız e-posta adresi ve şifre; Supabase
                Auth altyapısı üzerinden hash’lenmiş olarak güvenli biçimde
                tutulur. Şifrenizin düz metin hâline, LingoFlow AI ekibi dahil
                hiç kimse erişemez.
              </Paragraph>
            </SubSection>
            <SubSection title="Analiz ve Öğrenme Verileri">
              <Paragraph>
                Çevirisini yaptığınız metinler, analiz edilen kelimeler,
                oluşturduğunuz kütüphane kayıtları, flashcard ilerlemesi ve
                öğrenme istatistikleri. Bu içerikler hesabınıza bağlı olarak
                tutulur ve size özel öğrenme deneyimi için kullanılır.
              </Paragraph>
            </SubSection>
            <SubSection title="Teknik Veriler">
              <Paragraph>
                IP adresi, tarayıcı türü, işletim sistemi, dil tercihi,
                kullanım istatistikleri ve içerik parmak izi (content
                fingerprint) gibi teknik veriler; kötüye kullanımı önlemek,
                performans ölçmek ve hata ayıklamak için işlenir.
              </Paragraph>
            </SubSection>
            <SubSection title="Uzantı Verileri">
              <Paragraph>
                Chrome uzantısı; yalnızca aktif olarak seçtiğiniz ve “Analiz
                Et” işlemini başlattığınız metin parçalarını işler. Ziyaret
                ettiğiniz sayfaların tam içeriği, gezinme geçmişiniz veya
                arka planda açtığınız sekmeler uzantı tarafından okunmaz.
              </Paragraph>
            </SubSection>
          </Section>

          <Section
            number={2}
            id="verilerin-kullanim-amaci"
            title="Verilerin Kullanım Amacı"
          >
            <List
              items={[
                "Yapay zekâ tabanlı dil analizi, çeviri ve dilbilgisi açıklaması sunmak.",
                "Kişiselleştirilmiş kelime kütüphanesi ve flashcard çalışma deneyimi sağlamak.",
                "Öğrenme istatistikleri üzerinden gelişiminizi takip edebilmenize yardım etmek.",
                "Hizmetin teknik olarak sürdürülmesi, hata ayıklama ve kötüye kullanımın önlenmesi.",
                "Size hizmete ilişkin önemli güncellemeler ve güvenlik bildirimleri iletmek.",
              ]}
            />
          </Section>

          <Section
            number={3}
            id="yapay-zeka"
            title="Yapay Zeka ve Veri İşleme Prensipleri"
          >
            <Paragraph>
              LingoFlow AI, dil analizi süreçlerinde Google Gemini API
              teknolojisini kullanır. Veri gizliliği konusundaki yaklaşımımız
              şu prensiplere dayanır:
            </Paragraph>
            <List
              items={[
                <>
                  <strong>Model eğitim yasağı:</strong> Gemini API üzerinden
                  gönderilen metinler, analiz verileri veya kullanıcı
                  etkileşimleri, Google’ın temel yapay zekâ modellerini
                  eğitmek için kullanılmaz.
                </>,
                <>
                  <strong>Anonimleştirme:</strong> API’ye iletilen istekler;
                  e-posta, kullanıcı adı gibi kimlik bilgilerinden arındırılmış
                  şekilde yalnızca dil analizi amacıyla gönderilir.
                </>,
                <>
                  <strong>Veri sahipliği:</strong> Analiz edilen metinler ve
                  oluşturulan kütüphane kayıtları size aittir. Dilediğiniz an
                  bu verileri sistemden kalıcı olarak silebilirsiniz.
                </>,
                <>
                  <strong>Amaç sınırlaması:</strong> AI çıktıları yalnızca
                  kullanıcıya öğrenme deneyimi sunmak amacıyla üretilir; üçüncü
                  taraf reklam veya profilleme hizmetlerine aktarılmaz.
                </>,
              ]}
            />
          </Section>

          <Section
            number={4}
            id="ucuncu-taraf"
            title="Üçüncü Taraf Paylaşımı"
          >
            <Paragraph>
              Hizmetin sağlanabilmesi için aşağıdaki altyapı sağlayıcıları ile
              sınırlı veri paylaşımı yapılır:
            </Paragraph>
            <SubSection title="Google Gemini API">
              <Paragraph>
                Seçtiğiniz metinler, yalnızca dil analizi yapılabilmesi amacıyla
                anonimleştirilmiş şekilde Gemini modellerine iletilir.
                Google’ın kurumsal gizlilik şartları uyarınca bu veriler
                modellerin eğitiminde kullanılmaz.
              </Paragraph>
            </SubSection>
            <SubSection title="Supabase">
              <Paragraph>
                Hesap bilgileri ve kütüphane verileri Supabase üzerinde,
                Satır Düzeyi Güvenlik (Row-Level Security / RLS) politikaları
                ile yalnızca ilgili kullanıcı tarafından erişilebilecek şekilde
                saklanır.
              </Paragraph>
            </SubSection>
            <Paragraph>
              Verileriniz reklam amaçlı satılmaz, pazarlama şirketleriyle
              paylaşılmaz ve hizmet dışında başka amaçlarla üçüncü taraflara
              aktarılmaz.
            </Paragraph>
          </Section>

          <Section
            number={5}
            id="veri-saklama-silme"
            title="Veri Saklama ve Silme"
          >
            <Paragraph>
              Hesap bilgileri ve öğrenme verileri, hesabınız aktif olduğu süre
              boyunca saklanır. Kullanıcılar diledikleri zaman hesaplarını ve
              tüm geçmiş verilerini silme hakkına sahiptir.
            </Paragraph>
            <List
              items={[
                "Hesabınızı uygulama içinden kendiniz kapatabilir ve verilerinizi silebilirsiniz.",
                "Hesap silindiğinde, kişisel olarak size bağlı analiz kayıtları ve kütüphane verileri kalıcı olarak kaldırılır.",
                "Yasal yükümlülüklerden kaynaklanan zorunlu saklama süreleri (örn. faturalama kayıtları) olması hâlinde, yalnızca bu amaçla sınırlı tutulan veriler geçici olarak saklanabilir.",
              ]}
            />
          </Section>

          <Section number={6} id="cerez-politikasi" title="Çerez Politikası">
            <Paragraph>
              LingoFlow AI; oturum yönetimi ve kullanıcı tercihlerinin
              (örneğin hedef dil ayarı) hatırlanması için çerezler kullanır.
            </Paragraph>
            <SubSection title="Zorunlu Çerezler">
              <Paragraph>
                Supabase Auth oturumunun korunması, kimlik doğrulama ve temel
                güvenlik için gereklidir. Bu çerezler devre dışı bırakılırsa
                hizmet çalışmayabilir.
              </Paragraph>
            </SubSection>
            <SubSection title="Tercih Çerezleri">
              <Paragraph>
                Seçtiğiniz hedef dil, tema ve arayüz tercihleri gibi değerleri
                hatırlar; böylece her ziyaretinizde aynı ayarları yeniden
                yapmak zorunda kalmazsınız.
              </Paragraph>
            </SubSection>
            <SubSection title="Analitik Çerezler">
              <Paragraph>
                Hizmetin nasıl kullanıldığını anlamak, performans sorunlarını
                tespit etmek ve ürünü geliştirmek amacıyla kullanılabilir.
                Analitik veriler; reklam amaçlı profilleme için kullanılmaz.
              </Paragraph>
            </SubSection>
          </Section>

          <Section number={7} id="kvkk" title="KVKK Aydınlatma Metni">
            <Paragraph>
              Türkiye Cumhuriyeti’nde ikamet eden kullanıcılar için 6698 sayılı
              Kişisel Verilerin Korunması Kanunu (“KVKK”) kapsamında aşağıdaki
              bilgilendirme yapılır.
            </Paragraph>
            <Definition term="Veri Sorumlusu">
              LingoFlow AI Ekibi.
            </Definition>
            <Definition term="İşleme Amacı">
              Üyelik işlemlerinin tesisi ve yönetilmesi, yapay zekâ destekli
              dil öğrenme hizmetinin sunulması, öğrenme performansının takibi
              ve hizmetin iyileştirilmesi.
            </Definition>
            <Definition term="Hukuki Sebep">
              Bir sözleşmenin kurulması veya ifası (Üyelik Sözleşmesi) ve
              kullanıcının açık rızası.
            </Definition>
            <Definition term="Aktarım">
              Kişisel veriler; hizmet sağlayıcılarımız olan Google (Gemini
              API) ve Supabase altyapıları üzerinden, yukarıda tanımlanan
              amaçlarla sınırlı olarak işlenir. Reklam amaçlı üçüncü taraflarla
              paylaşılmaz.
            </Definition>
            <Paragraph>
              <strong>Haklarınız:</strong> KVKK’nın 11. maddesi uyarınca;
              kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse
              buna ilişkin bilgi talep etme, eksik veya yanlış işlenmişse
              düzeltilmesini isteme, silinmesini veya yok edilmesini isteme ve
              bu kapsamdaki taleplerin üçüncü kişilere bildirilmesini isteme
              haklarınız saklıdır. Taleplerinizi aşağıdaki iletişim adresi
              üzerinden iletebilirsiniz.
            </Paragraph>
          </Section>

          <Section number={8} id="haklariniz" title="Kullanıcı Haklarınız">
            <List
              items={[
                "Verilerinize erişim talep etme ve bir kopyasını isteme.",
                "Yanlış veya eksik verilerin düzeltilmesini isteme.",
                "Verilerinizin silinmesini veya işlenmesinin kısıtlanmasını isteme.",
                "Açık rıza ile başlamış işlemelerde rızanızı geri çekme.",
                "Olası bir veri ihlali durumunda bilgilendirilme.",
              ]}
            />
          </Section>

          <Section
            number={9}
            id="degisiklikler"
            title="Politikadaki Değişiklikler"
          >
            <Paragraph>
              Bu Gizlilik Politikası, hizmetin gelişimi veya yasal
              düzenlemelere uyum amacıyla zaman zaman güncellenebilir. Önemli
              değişiklikler olduğunda, yürürlüğe girmeden önce uygun araçlarla
              (uygulama içi bildirim veya e-posta) size duyurulur. Son
              güncelleme tarihi bu sayfanın başında belirtilmiştir.
            </Paragraph>
          </Section>

          <Section number={10} id="iletisim" title="İletişim">
            <Paragraph>
              Gizlilik, KVKK veya veri talepleriniz için bizimle aşağıdaki
              e-posta adresi üzerinden iletişime geçebilirsiniz:
            </Paragraph>
            <Paragraph>
              <a
                href="mailto:contact@example.com"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                contact@example.com
              </a>
            </Paragraph>
          </Section>
        </LegalDocument>
      </main>
      <LandingFooter />
    </div>
  );
}
