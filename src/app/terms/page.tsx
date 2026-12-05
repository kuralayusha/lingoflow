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

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "contact@example.com";

export const metadata = {
  title: "Terms of Service · LingoFlow AI",
  description:
    "Terms of service for the LingoFlow AI website and Chrome extension, including user obligations, AI limits, and disclaimers.",
};

const LAST_UPDATED = "April 22, 2026";

export default function TermsPage() {
  return (
    <div className="bg-background text-on-background flex min-h-dvh flex-col overflow-x-hidden">
      <LandingHeader />
      <main className="relative flex w-full flex-1 flex-col px-4 pt-24 pb-16 md:px-6 md:pt-28 md:pb-20">
        <LegalDocument
          title="Terms of Service"
          lastUpdated={LAST_UPDATED}
          intro={
            <>
              <Paragraph>
                These Terms of Service (the &ldquo;Terms&rdquo;) apply to
                everyone who uses the LingoFlow AI website, application, and
                Chrome extension. By using the service, you acknowledge that
                you have read, understood, and agreed to the terms below.
              </Paragraph>
              <Callout>
                If you do not accept these Terms, please do not use the
                service. AI outputs are generated from statistical
                probabilities and are provided for educational purposes;
                they should not be used as a sole source for critical
                decisions.
              </Callout>
            </>
          }
        >
          <Section number={1} id="service-description" title="Service Description">
            <Paragraph>
              LingoFlow AI is a language-learning assistant that uses AI to
              analyze text selected by the user, offering translation,
              grammar explanations, and a personal word library. The
              service is available through the web app and a browser
              extension.
            </Paragraph>
          </Section>

          <Section
            number={2}
            id="account-responsibility"
            title="Account and User Responsibility"
          >
            <List
              items={[
                "You are responsible for providing accurate and up-to-date information at sign-up.",
                "You are responsible for keeping your credentials (such as your password) confidential and for all activity that takes place under your account.",
                "You may not use the service to analyze unlawful content, distribute malware, infringe on the rights of others, or compromise the integrity of the system.",
                "Automated scraping, excessive request volumes, or any usage that degrades service quality is prohibited.",
              ]}
            />
          </Section>

          <Section
            number={3}
            id="service-limits"
            title="Service Limits and Disclaimer"
          >
            <SubSection title="Nature of AI Outputs">
              <Paragraph>
                LingoFlow AI relies on large language models (LLMs) that
                are based on statistical probabilities. Grammar analysis,
                explanations, and translations are provided for{" "}
                <strong>educational purposes</strong>. They do not
                guarantee 100% accuracy or academic precision and should
                be double-checked using the user&rsquo;s own judgement.
              </Paragraph>
            </SubSection>
            <SubSection title="Extension Access Scope">
              <Paragraph>
                The Chrome extension becomes active only when the user
                explicitly triggers the &ldquo;Analyze&rdquo; action. It
                does not continuously listen to page data, collect
                browsing history, or read page contents in the
                background. The extension&rsquo;s technical scope is
                limited to the permissions published on the Chrome Web
                Store.
              </Paragraph>
            </SubSection>
            <SubSection title="Data Storage">
              <Paragraph>
                User data is stored on Supabase with Row-Level Security
                (RLS) policies so that only the relevant user can access
                it. Direct access by third parties, including system
                administrators, is technically restricted.
              </Paragraph>
            </SubSection>
            <SubSection title="Disclaimer of Liability">
              <Paragraph>
                LingoFlow AI cannot be held liable, directly or
                indirectly, for service interruptions, maintenance
                windows, third-party provider errors, inaccuracies in AI
                outputs, or any consequences resulting from decisions
                made based on those outputs. The service is provided
                &ldquo;as is&rdquo;, without any express or implied
                warranties.
              </Paragraph>
            </SubSection>
          </Section>

          <Section
            number={4}
            id="intellectual-property"
            title="Intellectual Property"
          >
            <Paragraph>
              The LingoFlow AI software, interface design, brand, prompt
              architecture, and algorithms belong to the developer.
              Copying the software in whole or in part, reverse-engineering
              it, training a competing product with it, or publicly
              distributing it is not permitted.
            </Paragraph>
            <Paragraph>
              Responsibility for the copyright of any text or content
              submitted to the service rests with the user. The user
              represents that they have the necessary rights for the
              content they submit to the service.
            </Paragraph>
          </Section>

          <Section
            number={5}
            id="pricing"
            title="Pricing and Subscriptions"
          >
            <Paragraph>
              LingoFlow AI may offer both free and paid plans. The
              current pricing and scope of the paid plans are described
              in the pricing section on the landing page. Plan changes
              and subscription cancellations can be managed from your
              account settings. Once a payment has been processed, no
              refund is issued for the used portion of the period unless
              otherwise stated.
            </Paragraph>
          </Section>

          <Section
            number={6}
            id="service-changes"
            title="Service Changes and Termination"
          >
            <List
              items={[
                "LingoFlow AI reserves the right to change, suspend, or terminate features of the service with prior notice, or without notice where strictly required.",
                "Accounts that violate these Terms or applicable laws may be suspended or closed without prior warning.",
                "Users may close their account at any time; when an account is closed, the related data is removed as described in the Privacy Policy.",
              ]}
            />
          </Section>

          <Section
            number={7}
            id="governing-law"
            title="Governing Law and Jurisdiction"
          >
            <Paragraph>
              These Terms are governed by the laws of the Republic of
              your country of residence. For any disputes arising out of these Terms, and
              without prejudice to mandatory consumer-protection
              legislation, the courts and enforcement offices of Istanbul
              the competent local courts shall have jurisdiction.
            </Paragraph>
          </Section>

          <Section
            number={8}
            id="updates"
            title="Updates to These Terms"
          >
            <Paragraph>
              These Terms may be updated as the service evolves or as
              required by legal or security needs. Material changes will
              be announced through appropriate channels (in-app
              notification or email) before they take effect. Continued
              use of the service after such updates constitutes
              acceptance of the revised Terms.
            </Paragraph>
          </Section>

          <Section number={9} id="contact" title="Contact">
            <Paragraph>
              For any questions or requests related to these Terms,
              please contact us at:
            </Paragraph>
            <Paragraph>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {CONTACT_EMAIL}
              </a>
            </Paragraph>
            <Paragraph>
              For data privacy and KVKK requests, please also see the{" "}
              <Link
                href="/privacy"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </Paragraph>
          </Section>
        </LegalDocument>
      </main>
      <LandingFooter />
    </div>
  );
}
