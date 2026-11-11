import { getDictionary, type Locale } from '@/i18n';

/** Skeleton for the explore page — mirrors the final layout to avoid layout shift. */
export function ExploreLoading({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <div className="container-page py-8 sm:py-10" aria-busy="true">
      <p className="sr-only" role="status">
        {t.common.loading}
      </p>
      <div className="skeleton h-5 w-40" />
      <div className="skeleton mt-5 h-10 w-full max-w-xl" />
      <div className="skeleton mt-4 h-5 w-full max-w-2xl" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div className="space-y-5">
          <div className="skeleton h-11 w-40 rounded-xl" />
          <div className="skeleton h-40 w-full rounded-2xl" />
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="card overflow-hidden">
                <div className="skeleton aspect-[2/1] rounded-none sm:aspect-[16/10]" />
                <div className="space-y-3 p-4">
                  <div className="skeleton h-4 w-24" />
                  <div className="skeleton h-5 w-3/4" />
                  <div className="skeleton h-4 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="skeleton hidden h-[calc(100dvh-7rem)] rounded-2xl lg:block" />
      </div>
    </div>
  );
}
