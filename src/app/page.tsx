import { BentoSection } from "@/components/landing/BentoSection";
import { FeatureCardsSection } from "@/components/landing/FeatureCardsSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LearningLoopSection } from "@/components/landing/LearningLoopSection";
import { PricingSection } from "@/components/landing/PricingSection";
import { RevealSection } from "@/components/landing/RevealSection";
import { StatsSection } from "@/components/landing/StatsSection";

export default function Home() {
  return (
    <main className="flex min-h-full flex-1 flex-col">
      <LandingHeader />
      <RevealSection>
        <HeroSection />
      </RevealSection>
      <RevealSection id="features">
        <FeatureCardsSection />
      </RevealSection>
      <RevealSection>
        <LearningLoopSection />
      </RevealSection>
      <RevealSection>
        <BentoSection />
      </RevealSection>
      <RevealSection>
        <StatsSection />
      </RevealSection>
      <RevealSection id="pricing">
        <PricingSection />
      </RevealSection>
      <LandingFooter />
    </main>
  );
}
