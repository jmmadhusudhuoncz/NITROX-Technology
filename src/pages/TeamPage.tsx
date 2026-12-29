import { TeamSection } from '../components/TeamSection';
import {
  AgencyButton,
  CharacterRevealText,
  CreativeArrowGraphic,
  WordRevealHeading,
} from '../components/AgencyMotion';

interface TeamPageProps {
  onNavigate: (path: string) => void;
}

export function TeamPage({ onNavigate }: TeamPageProps) {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* International Agency Hero Banner in Royal Blue (#164BFF), Deep Navy (#050814) & Neon Lime (#B7FF00) */}
        <section className="relative rounded-[32px] bg-gradient-to-br from-[#050814] via-[#1035C7] to-[#164BFF] text-white p-8 sm:p-12 lg:p-14 border-2 border-[#164BFF] overflow-hidden shadow-[0_28px_68px_-18px_rgba(8,13,32,0.5)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#B7FF00]/20 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 left-1/3 w-96 h-80 rounded-full bg-[#164BFF]/40 blur-[100px]"
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-4 max-w-3xl">
              <CharacterRevealText
                text="NITROX TECHNOLOGY · FOUR SPECIALIZED DEPARTMENT LEADS"
                immediate
                className="text-xs font-mono font-bold tracking-[0.2em] text-[#B7FF00] uppercase block"
              />
              <WordRevealHeading
                as="h1"
                text="Meet Our Agency Teams."
                highlightWord="Agency"
                highlightStyle="pill"
                immediate
                className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.05]"
              />
              <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
                Four specialized department heads leading Programming &amp; SEO, Creative &amp; 3D/Game/UI-UX,
                Marketing &amp; Graphics, and Project Management &amp; Cybersecurity.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <CreativeArrowGraphic variant="lime" size={48} className="hidden sm:block mr-2" />
              <AgencyButton
                variant="primary"
                showArrow
                onClick={() => onNavigate('/order?mode=book')}
              >
                Book a Specialist
              </AgencyButton>
              <AgencyButton
                variant="dark-outline"
                onClick={() => onNavigate('/projects')}
              >
                Explore Projects
              </AgencyButton>
            </div>
          </div>
        </section>

        {/* Dedicated Our Team Section — 4 Agency Department Directors */}
        <section aria-label="Our Teams" className="py-2 sm:py-4">
          <TeamSection
            variant="blue"
            surface="light"
            onNavigate={onNavigate}
            showHeader
            showBanner={false}
          />
        </section>
      </div>
    </div>
  );
}
