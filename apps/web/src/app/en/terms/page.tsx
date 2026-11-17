import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal-page';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Terms of Use',
  description: 'The rules for using the KidSpot website and app, user content, and the limits of our responsibility.',
  path: routes('en').terms,
  locale: 'en',
  alternates: { tr: routes('tr').terms },
});

const SECTIONS = [
  { id: 'scope', title: 'Scope and acceptance' },
  { id: 'service', title: 'Description of the service' },
  { id: 'account', title: 'Account and age limit' },
  { id: 'content', title: 'Review and photo rules' },
  { id: 'venue-information', title: 'Accuracy of venue information' },
  { id: 'prohibited', title: 'Prohibited uses' },
  { id: 'intellectual-property', title: 'Intellectual property' },
  { id: 'liability', title: 'Limitation of liability' },
  { id: 'termination', title: 'Suspension and termination' },
  { id: 'governing-law', title: 'Governing law' },
  { id: 'contact', title: 'Changes and contact' },
];

/** English rendering of `app/(tr)/kullanim-kosullari/page.tsx`. Keep both in sync; the Turkish text is authoritative. */
export default function TermsPageEn() {
  return (
    <LegalPage
      locale="en"
      title="Terms of Use"
      path={routes('en').terms}
      updated="11 November 2026"
      sections={SECTIONS}
    >
      <h2 id="scope">Scope and acceptance</h2>
      <p>
        These terms govern the use of the website and mobile app (the “Service”) provided by [Company Name]
        (“KidSpot”). By using the Service you accept these terms. Details on how personal data is processed are in the{' '}
        <Link href={routes('en').privacy}>Privacy Policy</Link>.
      </p>

      <h2 id="service">Description of the service</h2>
      <p>
        KidSpot is an information platform that helps parents discover and compare kid-friendly venues and share their
        experiences. KidSpot is not the operator of the venues; any reservation, sale or service contract is between you
        and the venue.
      </p>

      <h2 id="account">Account and age limit</h2>
      <ul>
        <li>You must be at least 18 years old to open an account. The Service is not directed at children.</li>
        <li>People under 13 cannot open an account under any circumstances.</li>
        <li>You are responsible for the accuracy of your account details and the confidentiality of your password.</li>
      </ul>

      <h2 id="content">Review and photo rules</h2>
      <p>Reviews and photos should help other parents. The content you share must:</p>
      <ul>
        <li>Be based on an experience from a venue you actually visited;</li>
        <li>
          <strong>Not show children’s faces in a recognisable way</strong> (including your own child);
        </li>
        <li>Not contain other people’s personal data, insults, hate speech or misleading information;</li>
        <li>Clearly state any interest you have in the venue (employee, owner, sponsored visit).</li>
      </ul>
      <p>
        Content may be moderated before or after publication. We may remove content that breaks these rules and may
        inform the user who reported it and the author of the content. You remain the owner of your content; however,
        you grant KidSpot a worldwide, royalty-free, non-exclusive licence to use it so that we can display it as part
        of the Service.
      </p>

      <h2 id="venue-information">Accuracy of venue information</h2>
      <p>
        We try to keep information such as opening hours, prices and facilities up to date, but venues may change it. We
        recommend confirming critical details (e.g. accessibility, allergens, seasonal opening) with the venue before
        you visit. A “Verified venue” badge shows that our team checked the venue’s information on a given date; it is
        not a guarantee of safety or quality.
      </p>

      <h2 id="prohibited">Prohibited uses</h2>
      <ul>
        <li>Writing or commissioning fake reviews, or manipulating ratings;</li>
        <li>Scraping the Service with automated tools without permission or copying data in bulk;</li>
        <li>Attempting to disrupt the security or operation of the Service;</li>
        <li>Using the Service for unlawful purposes.</li>
      </ul>

      <h2 id="intellectual-property">Intellectual property</h2>
      <p>
        The KidSpot name, logo, design and software belong to [Company Name]. Map data is © OpenStreetMap contributors
        and is subject to the relevant licences.
      </p>

      <h2 id="liability">Limitation of liability</h2>
      <p>
        The Service is provided “as is”. KidSpot cannot be held responsible for incidents at venues, services offered by
        venues or user content. This limitation does not apply in cases of intent or gross negligence, nor to the extent
        that mandatory consumer protection law does not permit it.
      </p>

      <h2 id="termination">Suspension and termination</h2>
      <p>
        We may suspend accounts that break these terms after notice, or immediately in the case of serious violations.
        You can delete your account at any time from the app settings.
      </p>

      <h2 id="governing-law">Governing law</h2>
      <p>
        These terms are governed by the laws of the Republic of Türkiye. For applications you make as a consumer, the
        Consumer Arbitration Committees and Consumer Courts are competent. Consumers living in the EU continue to benefit
        from the mandatory consumer protection provisions of their country of residence. [Competent court and
        arbitration provisions to be determined with legal counsel.]
      </p>

      <h2 id="contact">Changes and contact</h2>
      <p>
        When we update the terms we change the “Last updated” date and announce significant changes before they take
        effect. You can write to <a href="mailto:destek@kidspot.example">destek@kidspot.example</a> with any questions.
      </p>
      <p>
        This English text is a courtesy translation of the Turkish Terms of Use. If the two differ, the Turkish text
        prevails.
      </p>
    </LegalPage>
  );
}
