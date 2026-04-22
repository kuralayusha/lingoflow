import Link from "next/link";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import {
  Callout,
  LegalDocument,
  List,
  Paragraph,
  Section,
  SubSection,
} from "@/components/legal/LegalDocument";

export const metadata = {
  title: "Kullanım Koşulları · LingoFlow AI",
  description:
    "LingoFlow AI hizmetinin ve Chrome uzantısının kullanım koşulları, kullanıcı yükümlülükleri, yapay zekâ sınırları ve sorumluluk reddi.",
};

const LAST_UPDATED = "22 Nisan 2026";

export default function TermsPage() {
  return (
    <div className="bg-background text-on-background flex min-h-dvh flex-col overflow-x-hidden">
      <LandingHeader />
      <main className="relative flex w-full flex-1 flex-col px-4 pt-24 pb-16 md:px-6 md:pt-28 md:pb-20">
        <LegalDocument
          title="Kullanım Koşulları"
          lastUpdated={LAST_UPDATED}
          intro={
            <>
              <Paragraph>
                Bu Kullanım Koşulları (“Koşullar”), LingoFlow AI web sitesini,
                uygulamasını ve Chrome uzantısını kullanan tüm kullanıcılar
                için geçerlidir. Hizmeti kullanarak aşağıdaki şartları okuduğunuzu,
                anladığınızı ve kabul ettiğinizi beyan edersiniz.
              </Paragraph>
              <Callout>
                Koşulları kabul etmiyorsanız lütfen hizmeti kullanmayınız. AI
                çıktıları istatistiksel olasılıklara dayanır ve eğitim amaçlıdır;
                kritik kararlar için tek kaynak olarak kullanılmamalıdır.
              </Callout>
            </>
          }
        >
          <Section number={1} id="hizmet-tanimi" title="Hizmet Tanımı">
            <Paragraph>
              LingoFlow AI; kullanıcıların seçtiği metinleri yapay zekâ ile
              analiz ederek çeviri, dilbilgisi açıklaması ve kelime kütüphanesi
              deneyimi sunan bir dil öğrenme asistanıdır. Hizmet; web sitesi
              üzerinden ve tarayıcı uzantısı olarak sunulur.
            </Paragraph>
          </Section>

          <Section
            number={2}
            id="hesap-sorumlulugu"
            title="Hesap ve Kullanıcı Sorumluluğu"
          >
            <List
              items={[
                "Kayıt sırasında verdiğiniz bilgilerin doğru ve güncel olmasından siz sorumlusunuz.",
                "Hesap bilgilerinizin (şifre vb.) gizliliğini korumak ve hesabınızda gerçekleştirilen işlemlerden sorumlu olmak size aittir.",
                "Hizmeti; yasalara aykırı içerikleri analiz etmek, zararlı yazılım dağıtmak, başkalarının haklarını ihlal etmek veya sistemin bütünlüğünü bozmak için kullanamazsınız.",
                "Hizmeti, otomatik scraping, aşırı talep veya servis kalitesini düşürecek biçimde kullanmak yasaktır.",
              ]}
            />
          </Section>

          <Section
            number={3}
            id="hizmet-sinirlari"
            title="Hizmet Sınırları ve Sorumluluk Reddi"
          >
            <SubSection title="AI Çıktılarının Niteliği">
              <Paragraph>
                LingoFlow AI; istatistiksel olasılıklara dayalı büyük dil
                modellerini (LLM) kullanır. Sunulan dilbilgisi analizleri,
                açıklamalar ve çeviriler <strong>eğitim amaçlıdır</strong>.
                %100 doğruluk veya akademik kesinlik vaat edilmez; çıktılar
                kullanıcının kendi muhakemesiyle doğrulanmalıdır.
              </Paragraph>
            </SubSection>
            <SubSection title="Uzantı Erişim Sınırları">
              <Paragraph>
                Chrome uzantısı yalnızca kullanıcı “Analiz Et” işlemini açıkça
                tetiklediğinde aktif olur. Arka planda sürekli veri dinleme,
                gezinti geçmişi toplama veya sayfa içeriğini arka planda okuma
                yapılmaz. Uzantının teknik kapsamı, Chrome Web Store’da
                yayımlanan izinler ile sınırlıdır.
              </Paragraph>
            </SubSection>
            <SubSection title="Veri Depolama">
              <Paragraph>
                Kullanıcı verileri Supabase üzerinde, Satır Düzeyi Güvenlik
                (RLS) politikaları ile yalnızca ilgili kullanıcının erişebileceği
                biçimde tutulur. Sistem yöneticileri dahil üçüncü şahısların
                kütüphanenize doğrudan erişimi teknik olarak kısıtlanmıştır.
              </Paragraph>
            </SubSection>
            <SubSection title="Sorumluluk Reddi">
              <Paragraph>
                Servis kesintileri, bakım pencereleri, üçüncü taraf sağlayıcı
                hataları, AI çıktılarındaki yanlışlıklar veya bu çıktılara
                güvenerek alınan kararlardan doğabilecek sonuçlardan LingoFlow
                AI doğrudan veya dolaylı olarak sorumlu tutulamaz. Hizmet
                “olduğu gibi” (as-is) sunulur; açık veya zımni garanti
                verilmez.
              </Paragraph>
            </SubSection>
          </Section>

          <Section number={4} id="fikri-mulkiyet" title="Fikri Mülkiyet">
            <Paragraph>
              LingoFlow AI yazılımı, arayüz tasarımı, markası, prompt mimarisi
              ve algoritması geliştiriciye aittir. Yazılımın tamamını veya bir
              kısmını kopyalamak, tersine mühendislik uygulamak, rakip bir
              ürünü eğitmek veya kamuya arz etmek için kullanmak yasaktır.
            </Paragraph>
            <Paragraph>
              Kullanıcı tarafından hizmete girilen metinlerin ve oluşturulan
              içeriklerin telif sorumluluğu kullanıcıya aittir. Kullanıcı;
              hizmete yüklediği içerikler için gerekli haklara sahip olduğunu
              taahhüt eder.
            </Paragraph>
          </Section>

          <Section
            number={5}
            id="ucretlendirme"
            title="Ücretlendirme ve Abonelik"
          >
            <Paragraph>
              LingoFlow AI; ücretsiz ve ücretli planlar sunabilir. Ücretli
              planlara ilişkin güncel fiyatlandırma ve kapsam, ana sayfadaki
              fiyatlandırma bölümünde belirtilir. Plan değişiklikleri veya
              abonelik iptalleri hesabınızın ayarlar bölümünden
              yönetilebilir. Ödeme işlendikten sonra kullanılmış dönem için
              iade, aksi belirtilmediği sürece yapılmaz.
            </Paragraph>
          </Section>

          <Section
            number={6}
            id="servis-degisiklikleri"
            title="Servis Değişiklikleri ve Fesih"
          >
            <List
              items={[
                "LingoFlow AI; önceden haber vererek veya zorunlu durumlarda haberdar etmeksizin hizmetin özelliklerini değiştirme, askıya alma veya sonlandırma hakkını saklı tutar.",
                "Bu Koşullar’ı veya yasalarca korunan hakları ihlal eden hesaplar, önceden uyarı yapılmaksızın askıya alınabilir veya kapatılabilir.",
                "Kullanıcı dilediği zaman hesabını kendisi kapatabilir; hesap kapatıldığında ilgili veriler Gizlilik Politikası’nda belirtildiği şekilde kaldırılır.",
              ]}
            />
          </Section>

          <Section
            number={7}
            id="uygulanacak-hukuk"
            title="Uygulanacak Hukuk ve Yetki"
          >
            <Paragraph>
              Bu Koşullar, Türkiye Cumhuriyeti yasalarına tabidir. Koşullar’dan
              doğabilecek uyuşmazlıklarda, tüketicinin korunmasına ilişkin
              yasal düzenlemeler saklı kalmak kaydıyla, İstanbul (Çağlayan)
              mahkemeleri ve icra daireleri yetkilidir.
            </Paragraph>
          </Section>

          <Section
            number={8}
            id="kosullarin-guncellenmesi"
            title="Koşulların Güncellenmesi"
          >
            <Paragraph>
              Bu Koşullar; hizmetin gelişimi, yasal düzenlemeler veya
              güvenlik gerekleri doğrultusunda güncellenebilir. Önemli
              değişiklikler yürürlüğe girmeden önce uygun araçlarla (uygulama
              içi bildirim veya e-posta) duyurulur. Güncellemelerden sonra
              hizmeti kullanmaya devam etmeniz, yeni Koşullar’ı kabul ettiğiniz
              anlamına gelir.
            </Paragraph>
          </Section>

          <Section number={9} id="iletisim" title="İletişim">
            <Paragraph>
              Kullanım Koşulları ile ilgili sorularınız veya talepleriniz için
              bizimle iletişime geçebilirsiniz:
            </Paragraph>
            <Paragraph>
              <a
                href="mailto:contact@example.com"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                contact@example.com
              </a>
            </Paragraph>
            <Paragraph>
              Veri gizliliği ve KVKK talepleriniz için ayrıca{" "}
              <Link
                href="/privacy"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Gizlilik Politikası
              </Link>{" "}
              sayfasını inceleyebilirsiniz.
            </Paragraph>
          </Section>
        </LegalDocument>
      </main>
      <LandingFooter />
    </div>
  );
}
