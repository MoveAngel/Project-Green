import { useMemo } from 'react';
import { HeroCarousel } from '@/components/home/HeroCarousel';
import { HeroStatsBar } from '@/components/home/HeroStatsBar';
import { StartIndex } from '@/components/home/StartIndex';
import { LinkButton, TextLink } from '@/components/ui/Button';
import { useDistricts, useRegencyMeta } from '@/hooks/useDistricts';
import { useDocumentTitle } from '@/hooks/useUtils';

/** Home (§6): asymmetric split hero with framed plates, figures strip, "Mulai dari" index. */
export function HomePage() {
  useDocumentTitle('Beranda');
  const meta = useRegencyMeta();
  const districts = useDistricts();
  const bySlug = useMemo(() => (districts.data ? new Map(districts.data.map((d) => [d.slug, d])) : null), [districts.data]);

  return (
    <>
      <section className="hero-min mx-auto flex max-w-page items-center px-4 pb-16 pt-24 md:px-6 lg:px-8 lg:py-12">
        <div className="grid w-full grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-6">
          <div className="enter flex flex-col justify-center gap-6 lg:col-span-5">
            <p className="text-meta text-ink-3">Kabupaten Bogor, Jawa Barat</p>
            <h1 className="font-display text-hero-sm text-ink-1 sm:text-hero-md lg:text-hero">
              Peta batas 40 kecamatan Kabupaten Bogor
            </h1>
            <p className="max-w-subhead text-subhead text-ink-2">
              Telusuri batas wilayah, luas dan profil tiap kecamatan di atas citra satelit, peta topografi atau OpenStreetMap
            </p>
            <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:gap-6">
              <LinkButton to="/peta" variant="primary" size="hero" className="h-12 w-full sm:h-11 sm:w-auto">
                Buka peta
              </LinkButton>
              <TextLink to="/info-wilayah" className="justify-center sm:justify-start">
                Lihat info wilayah
              </TextLink>
            </div>
          </div>
          <div className="flex justify-start lg:col-span-7 lg:justify-center">
            <HeroCarousel districts={bySlug} />
          </div>
        </div>
      </section>
      <HeroStatsBar meta={meta.data} isLoading={meta.isLoading} isError={meta.isError} />
      <StartIndex />
    </>
  );
}
