'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { accountApi } from '@/lib/account-api';
import { editableVenueFromApi } from '@/lib/venue-form';
import { Notice } from '../form-bits';
import { useAuth } from '../auth/use-auth';

/**
 * "Edit" for the venue's owner/admins. The venue page is static (ISR), so
 * `canEdit` is checked here in the browser with the viewer's token. Renders
 * nothing for everyone else. After a save (`?updated=1`) it confirms the edit.
 */
export function VenueOwnerActions({ locale, slug }: { locale: Locale; slug: string }) {
  const t = getDictionary(locale);
  const auth = useAuth();
  const [canEdit, setCanEdit] = useState(false);
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (auth.status !== 'signedIn') return;
    let active = true;
    accountApi
      .venueForViewer(slug)
      .then((raw) => active && setCanEdit(editableVenueFromApi(raw)?.canEdit === true))
      .catch(() => active && setCanEdit(false));
    return () => {
      active = false;
    };
  }, [auth.status, slug]);

  useEffect(() => {
    // Read once on mount: the static page cannot know about the query string at build time.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUpdated(new URLSearchParams(window.location.search).get('updated') === '1');
  }, []);

  if (auth.status !== 'signedIn' || !canEdit) return null;
  return (
    <div className="space-y-3">
      {updated && <Notice tone="success">{t.account.venueSaved} {t.venueEditor.cacheNote}</Notice>}
      <Link href={routes(locale).venueEdit(slug)} className="btn btn-secondary">
        <Pencil className="h-4 w-4" aria-hidden="true" />
        {t.venueEditor.editButton}
      </Link>
    </div>
  );
}
