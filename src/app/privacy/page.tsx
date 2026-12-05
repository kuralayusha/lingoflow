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

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "contact@example.com";

export const metadata = {
  title: "Privacy Policy · LingoFlow AI",
  description:
    "How LingoFlow AI collects, processes and stores user data via Google Gemini API and Supabase, including cookies and data subject rights.",
};

const LAST_UPDATED = "April 22, 2026";

export default function PrivacyPage() {
  return (
    <div className="bg-background text-on-background flex min-h-dvh flex-col overflow-x-hidden">
      <LandingHeader />
      <main className="relative flex w-full flex-1 flex-col px-4 pt-24 pb-16 md:px-6 md:pt-28 md:pb-20">
        <LegalDocument
          title="Privacy Policy"
          lastUpdated={LAST_UPDATED}
          intro={
            <>
              <Paragraph>
                This Privacy Policy explains what data is collected when you
                use the LingoFlow AI website and Chrome extension, how that
                data is processed, and what rights you have. It applies to
                website visitors, registered users, and end users who install
                the Chrome extension.
              </Paragraph>
              <Callout>
                Short summary: the LingoFlow AI Chrome extension only
                processes the text snippets that you explicitly select and
                send through the <strong>&ldquo;Analyze&rdquo;</strong>{" "}
                action. It does not track your browsing history or read full
                page contents in the background. Your data is processed via
                the Google Gemini API under enterprise privacy terms and is{" "}
                <strong>never used to train AI models</strong>. Your personal
                library data is stored in Supabase with Row-Level Security
                (RLS) so that only you can access it.
              </Callout>
            </>
          }
        >
          <Section number={1} id="data-we-collect" title="Data We Collect">
            <Paragraph>
              To operate the service, LingoFlow AI collects the following
              categories of data:
            </Paragraph>
            <SubSection title="Account Information">
              <Paragraph>
                The email address and password you provide at sign-up are
                stored securely through Supabase Auth, with passwords hashed
                on the server side. Nobody, including the LingoFlow AI team,
                can access your password in plain text.
              </Paragraph>
            </SubSection>
            <SubSection title="Analysis and Learning Data">
              <Paragraph>
                The texts you translate, the words you analyze, your personal
                library entries, and learning statistics.
                This content is tied to your account and is used to power
                your personalized learning experience.
              </Paragraph>
            </SubSection>
            <SubSection title="Technical Data">
              <Paragraph>
                IP address, browser type, operating system, language
                preference, usage statistics, and content fingerprints.
                These are processed for abuse prevention, performance
                monitoring, and debugging purposes.
              </Paragraph>
            </SubSection>
            <SubSection title="Extension Data">
              <Paragraph>
                The Chrome extension only processes the text snippets you
                actively select and submit through the &ldquo;Analyze&rdquo;
                action. It does not read the full content of the pages you
                visit, your browsing history, or tabs open in the background.
              </Paragraph>
            </SubSection>
          </Section>

          <Section
            number={2}
            id="how-we-use-data"
            title="How We Use Your Data"
          >
            <List
              items={[
                "To provide AI-powered language analysis, translation, and grammar explanations.",
                "To deliver a personalized word library experience.",
                "To help you track your progress through learning statistics.",
                "To keep the service running, debug issues, and prevent abuse.",
                "To send you important service updates and security notifications.",
              ]}
            />
          </Section>

          <Section
            number={3}
            id="ai-data-principles"
            title="AI and Data Processing Principles"
          >
            <Paragraph>
              LingoFlow AI uses the Google Gemini API for its language
              analysis. Our approach to data privacy rests on the following
              principles:
            </Paragraph>
            <List
              items={[
                <>
                  <strong>No model training:</strong> text, analysis data,
                  and user interactions sent through the Gemini API are not
                  used to train Google&rsquo;s foundation AI models.
                </>,
                <>
                  <strong>Anonymization:</strong> requests to the API are
                  sent without personal identifiers (such as email or
                  username) and are used solely for language analysis.
                </>,
                <>
                  <strong>Data ownership:</strong> the analyzed text and the
                  library entries you create belong to you. You can
                  permanently delete them from our systems at any time.
                </>,
                <>
                  <strong>Purpose limitation:</strong> AI outputs are
                  produced only to give you a learning experience; they are
                  not shared with advertising networks or profiling
                  services.
                </>,
              ]}
            />
          </Section>

          <Section
            number={4}
            id="third-parties"
            title="Third-Party Sharing"
          >
            <Paragraph>
              To deliver the service, we rely on a small set of
              infrastructure providers and share data with them only to the
              extent strictly necessary:
            </Paragraph>
            <SubSection title="Google Gemini API">
              <Paragraph>
                The text you submit is forwarded to Gemini models, in an
                anonymized form, solely for the purpose of language
                analysis. Under Google&rsquo;s enterprise privacy terms,
                that data is not used to train their models.
              </Paragraph>
            </SubSection>
            <SubSection title="Supabase">
              <Paragraph>
                Account information and library data are stored on Supabase
                with Row-Level Security (RLS) policies, so that each user
                can only access their own data.
              </Paragraph>
            </SubSection>
            <Paragraph>
              Your data is never sold for advertising, shared with
              marketing companies, or transferred to third parties for
              purposes outside of operating the service.
            </Paragraph>
          </Section>

          <Section
            number={5}
            id="retention-and-deletion"
            title="Data Retention and Deletion"
          >
            <Paragraph>
              Account information and learning data are retained as long as
              your account remains active. You may delete your account and
              all associated historical data at any time.
            </Paragraph>
            <List
              items={[
                "You can close your account and delete your data from inside the app.",
                "When your account is deleted, analysis records and library data tied to your identity are permanently removed.",
                "Where required by mandatory legal retention obligations (for example, billing records), only the strictly necessary data may be kept for the required period.",
              ]}
            />
          </Section>

          <Section number={6} id="cookies" title="Cookie Policy">
            <Paragraph>
              LingoFlow AI uses cookies for session management and to
              remember your preferences (such as the target language you
              selected).
            </Paragraph>
            <SubSection title="Essential Cookies">
              <Paragraph>
                Required to protect your Supabase Auth session, handle
                authentication, and provide basic security. If these
                cookies are disabled, the service may not work.
              </Paragraph>
            </SubSection>
            <SubSection title="Preference Cookies">
              <Paragraph>
                Remember values such as your target language, theme, and
                interface preferences, so that you don&rsquo;t have to
                reconfigure them on every visit.
              </Paragraph>
            </SubSection>
            <SubSection title="Analytics Cookies">
              <Paragraph>
                May be used to understand how the product is used, detect
                performance issues, and improve the service. Analytics
                data is not used for advertising-based profiling.
              </Paragraph>
            </SubSection>
          </Section>

          <Section
            number={7}
            id="gdpr"
            title="GDPR Notice (For Users in the EU, EEA, and UK)"
          >
            <Paragraph>
              If you are located in the European Union, the European
              Economic Area, or the United Kingdom, your personal data is
              processed in line with the EU General Data Protection
              Regulation (GDPR) and, where applicable, the UK GDPR.
            </Paragraph>
            <Definition term="Data Controller">
              The LingoFlow AI team is the controller of your personal
              data for the purposes described in this Policy.
            </Definition>
            <Definition term="Legal Bases (Art. 6 GDPR)">
              We rely on performance of a contract (Art. 6(1)(b)) to
              provide the service you signed up for, your consent
              (Art. 6(1)(a)) where explicitly requested (for example,
              certain optional analytics), and our legitimate interests
              (Art. 6(1)(f)) in securing the service, preventing abuse,
              and improving the product.
            </Definition>
            <Definition term="International Transfers">
              Our infrastructure providers (such as Google and Supabase)
              may process data outside of the EEA/UK. Where this happens,
              transfers rely on appropriate safeguards such as the
              European Commission&rsquo;s Standard Contractual Clauses
              (SCCs) and the UK&rsquo;s International Data Transfer
              Addendum.
            </Definition>
            <Paragraph>
              <strong>Your rights under the GDPR / UK GDPR include:</strong>
            </Paragraph>
            <List
              items={[
                "Right of access to your personal data (Art. 15).",
                "Right to rectification of inaccurate or incomplete data (Art. 16).",
                "Right to erasure – the right to be forgotten (Art. 17).",
                "Right to restriction of processing (Art. 18).",
                "Right to data portability in a structured, machine-readable format (Art. 20).",
                "Right to object to processing based on legitimate interests (Art. 21).",
                "Right to withdraw consent at any time, without affecting prior lawful processing (Art. 7(3)).",
                "Right to lodge a complaint with your local data protection supervisory authority.",
              ]}
            />
            <Paragraph>
              To exercise any of these rights, please contact us using the
              email address in the Contact section below.
            </Paragraph>
          </Section>

          <Section
            number={8}
            id="ccpa"
            title="CCPA / CPRA Notice (For California Residents)"
          >
            <Paragraph>
              If you are a California resident, the California Consumer
              Privacy Act (CCPA), as amended by the California Privacy
              Rights Act (CPRA), provides you with the following rights
              regarding your personal information:
            </Paragraph>
            <List
              items={[
                "Right to know what personal information we collect, use, disclose, and the sources and purposes of that collection.",
                "Right to delete the personal information we have collected about you, subject to certain legal exceptions.",
                "Right to correct inaccurate personal information that we maintain about you.",
                "Right to opt out of the sale or sharing of your personal information.",
                "Right to limit the use and disclosure of sensitive personal information to what is necessary to provide the service you requested.",
                "Right to non-discrimination when exercising any of the above rights.",
              ]}
            />
            <Callout>
              <strong>We do not sell your personal information</strong>{" "}
              and we do not &ldquo;share&rdquo; it for cross-context
              behavioral advertising as those terms are defined under the
              CCPA/CPRA.
            </Callout>
            <Paragraph>
              California residents can exercise these rights by contacting
              us at the email address in the Contact section. You may also
              designate an authorized agent to make a request on your
              behalf, subject to verification of their authority.
            </Paragraph>
          </Section>

          <Section
            number={9}
            id="kvkk"
            title="KVKK Notice (For Users in Türkiye)"
          >
            <Paragraph>
              The following notice is provided for users residing in
              Türkiye under the Turkish Personal Data Protection Law
              (Law No. 6698, &ldquo;KVKK&rdquo;).
            </Paragraph>
            <Definition term="Data Controller">
              The LingoFlow AI team.
            </Definition>
            <Definition term="Purpose of Processing">
              Establishing and managing membership, providing the
              AI-powered language learning service, tracking learning
              performance, and improving the service.
            </Definition>
            <Definition term="Legal Basis">
              Performance of a contract (the membership agreement) and
              the explicit consent of the user.
            </Definition>
            <Definition term="Transfers">
              Personal data is processed through our service providers
              Google (Gemini API) and Supabase, limited to the purposes
              above. It is not shared with third parties for advertising.
            </Definition>
            <Paragraph>
              <strong>Your Rights:</strong> under Article 11 of the KVKK
              you are entitled to learn whether your personal data is
              being processed, to request information about any such
              processing, to ask for incomplete or incorrect data to be
              corrected, to ask for your data to be deleted or destroyed,
              and to request that such actions be communicated to third
              parties. You can exercise these rights through the contact
              address below.
            </Paragraph>
          </Section>

          <Section number={10} id="your-rights" title="Your Rights (Summary)">
            <List
              items={[
                "Request access to your data and obtain a copy of it.",
                "Request correction of inaccurate or incomplete data.",
                "Request deletion of your data or restriction of its processing.",
                "Withdraw consent where processing is based on explicit consent.",
                "Be notified in the event of a potential data breach.",
              ]}
            />
          </Section>

          <Section
            number={11}
            id="changes"
            title="Changes to This Policy"
          >
            <Paragraph>
              We may update this Privacy Policy from time to time as the
              service evolves or as needed to comply with legal
              requirements. Material changes will be announced through
              appropriate channels (in-app notification or email) before
              they take effect. The latest revision date is shown at the
              top of this page.
            </Paragraph>
          </Section>

          <Section number={12} id="contact" title="Contact">
            <Paragraph>
              For privacy, KVKK, or other data-related requests, please
              reach out to us by email:
            </Paragraph>
            <Paragraph>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {CONTACT_EMAIL}
              </a>
            </Paragraph>
          </Section>
        </LegalDocument>
      </main>
      <LandingFooter />
    </div>
  );
}
