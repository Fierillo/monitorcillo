import type { Metadata } from 'next';
import { getIndicators } from '@/lib/indicators';
import JsonLd from '@/components/JsonLd';
import { websiteJsonLd } from '@/lib/seo';
import IndicatorsTable from '@/components/IndicatorsTable';
import FeedbackButton from '@/components/FeedbackButton';
import VersionChangelog from '@/components/VersionChangelog';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export const revalidate = 21600; // 6 hours

export default async function Home() {
  const data = await getIndicators();

    return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center p-1 sm:p-4">
      <JsonLd data={websiteJsonLd()} />
      <header className="w-full max-w-full mb-4 sm:mb-8 text-center border-b border-imperial-gold/40 pb-5 mt-2 sm:mt-4">
        <div className="mb-2 flex items-center justify-between gap-2 px-1 sm:px-4">
          <VersionChangelog />
          <FeedbackButton context={{ surface: 'general_table', path: '/' }} />
        </div>
        <h1 className="imperial-title text-2xl sm:text-4xl uppercase text-imperial-gold-light">
          Monitorcillo de la Economia Argentina
        </h1>
        <div className="imperial-divider" aria-hidden="true"><span /></div>
        <p className="mt-3 text-sm italic text-imperial-cyan sm:text-base">
          &ldquo;El precio de la libertad es la eterna vigilancia&rdquo; - Wendell Phillips
        </p>
      </header>
      <main className="w-full sm:w-[96%] max-w-[1800px] flex flex-col gap-8">
        <IndicatorsTable data={data} />
      </main>
    </div>
  );
}
