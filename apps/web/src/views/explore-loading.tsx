import { getDictionary, type Locale } from '@/i18n';

/** Skeleton for the explore page — mirrors the final layout to avoid layout shift. */
export function ExploreLoading({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <div className="container-page py-4 sm:py-10" aria-busy="true">
      <p className="sr-only" role="status">
        {t.common.loading}
      </p>
      <div className="skeleton h-5 w-40 max-md:hidden" />
      <div className="skeleton h-8 w-full max-w-xl md:mt-5 md:h-10" />
      <div className="skeleton mt-4 h-5 w-full max-w-2xl max-md:hidden" />
      <div className="mt-4 grid md:mt-8 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div className="space-y-3 md:space-y-5">
          <div className="skeleton h-11 w-full rounded-xl lg:h-40 lg:rounded-2xl" />
          <div className="skeleton h-11 w-56 rounded-xl" />
          <div className="grid gap-3 md:grid-cols-2 md:gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="card flex overflow-hidden md:block">
                <div className="skeleton w-28 shrink-0 rounded-none min-[400px]:w-32 md:aspect-[16/10] md:w-auto" />
                <div className="flex-1 space-y-3 p-3 md:p-4">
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
