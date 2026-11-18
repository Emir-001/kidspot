import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal-page';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy Policy and Data Protection Notice',
  description:
    'Which personal data KidSpot processes, for what purpose and on what legal basis, what your rights are and how we use cookies.',
  path: routes('en').privacy,
  locale: 'en',
  alternates: { tr: routes('tr').privacy },
});

const SECTIONS = [
  { id: 'summary', title: 'In short' },
  { id: 'controller', title: 'Data controller' },
  { id: 'data-we-process', title: 'Data we process' },
  { id: 'account-data', title: 'Membership and account data' },
  { id: 'early-access', title: 'Early access list' },
  { id: 'purposes', title: 'Purposes and legal bases' },
  { id: 'children', title: 'Children’s privacy' },
  { id: 'transfers', title: 'Transfers and abroad' },
  { id: 'retention', title: 'Retention periods' },
  { id: 'rights', title: 'Your rights' },
  { id: 'cookies', title: 'Cookies' },
  { id: 'security', title: 'Security' },
  { id: 'changes', title: 'Changes and contact' },
];

/** English rendering of `app/(tr)/gizlilik/page.tsx`. Keep both in sync; the Turkish text is authoritative. */
export default function PrivacyPageEn() {
  return (
    <LegalPage
      locale="en"
      title="Privacy Policy"
      path={routes('en').privacy}
      updated="17 November 2026"
      sections={SECTIONS}
    >
      <h2 id="summary">In short</h2>
      <ul>
        <li>You do not need an account or to give any personal information to browse venues.</li>
        <li>For the early access list we only ask for your email address and, if you wish, your city.</li>
        <li>
          If you sign up, we process your email address, display name, year of birth, your reviews and photos, and a
          record of the consents you give.
        </li>
        <li>We do not sell your data and do not share it with third parties for advertising.</li>
        <li>
          KidSpot membership is for people aged 18 and over. We do not accept memberships from minors and do not keep
          their data.
        </li>
        <li>At any time you can ask to access, correct or delete your data.</li>
      </ul>

      <h2 id="controller">Data controller</h2>
      <p>
        Under Turkish Law No. 6698 on the Protection of Personal Data (“KVKK”) and, to the extent it applies, the EU
        General Data Protection Regulation (“GDPR”), the data controller is [Company Name], [Address], [MERSIS No]
        (“KidSpot”, “we”). You can reach us at <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a>.
      </p>

      <h2 id="data-we-process">Data we process</h2>
      <h3>When you visit the site</h3>
      <p>
        To deliver the site securely, technical records such as IP address, browser type, the page visited and the time
        are kept in server logs for a short period. Your location is used only if you use a feature such as “near me”
        and allow it in your browser; it is used momentarily for that search and is not stored.
      </p>
      <h3>When you create an account</h3>
      <p>
        Details of membership data are in the <a href="#account-data">Membership and account data</a> section below.
      </p>

      <h2 id="account-data">Membership and account data</h2>
      <p>When you create an account on the website or in the mobile app, we process the following data:</p>
      <ul>
        <li>
          <strong>Email address and password:</strong> to create your account, let you sign in and send you essential
          account messages (confirmation link, sign-in link). Your password is stored only as an irreversible hash at
          our authentication provider; we cannot see it.
        </li>
        <li>
          <strong>Display name (optional):</strong> shown publicly next to your reviews. If you leave it empty, your
          reviews appear as “A parent”.
        </li>
        <li>
          <strong>Year of birth:</strong> used only to verify the 18+ age limit. We do not ask for your full date of
          birth; your year of birth is not shown on your profile or in your reviews.
        </li>
        <li>
          <strong>Reviews, ratings and photos:</strong> the content you share, the visit date (optional) and your
          “helpful” marks are published publicly on venue pages. Reviews you report and the reason for the report are
          used for moderation only.
        </li>
        <li>
          <strong>Consent records:</strong> whether you accepted the Terms of Use and this policy and whether you
          agreed to optional marketing emails; the date of consent, the version of the text you accepted, and the IP
          address and browser information at the time of consent. These records are kept to be able to prove consent.
        </li>
        <li>
          <strong>Session cookies:</strong> strictly necessary authentication cookies are used to keep you signed in.
        </li>
      </ul>
      <h3>18+ age limit</h3>
      <p>
        KidSpot membership is only for people aged 18 and over. If the year of birth you select at sign-up shows that
        you are under 18, no account is created and the information you entered is not stored. Because we do not ask
        for your full date of birth, we err on the side of caution: people who turn 18 this year can join next year. An
        account that hits the age limit after its email has been confirmed is deleted immediately together with its
        profile data.
      </p>
      <h3>Your control over your account</h3>
      <p>
        On the Account page you can download a copy of your data (JSON), delete your reviews and permanently delete your
        account. You can withdraw marketing consent at any time without affecting your account.
      </p>

      <h2 id="early-access">Early access list</h2>
      <p>
        When you fill in the early access form we record your email address, optionally your city, your language
        preference and the time you gave consent. This data is processed <strong>only</strong> to let you know when
        KidSpot launches in your city, based on the <strong>explicit consent</strong> you give (KVKK Art. 5/1; GDPR Art.
        6(1)(a)). You can withdraw consent at any time through the link in every email or by writing to us; withdrawal
        does not affect the lawfulness of earlier processing.
      </p>

      <h2 id="purposes">Purposes and legal bases</h2>
      <ul>
        <li>
          <strong>Providing the service</strong> (account, reviews, favourites): establishment and performance of a
          contract (KVKK Art. 5/2-c; GDPR Art. 6(1)(b)).
        </li>
        <li>
          <strong>Security, abuse prevention and content moderation</strong>: legitimate interests (KVKK Art. 5/2-f;
          GDPR Art. 6(1)(f)).
        </li>
        <li>
          <strong>Legal obligations</strong> (e.g. records under Turkish Law No. 5651): expressly provided for by law
          and legal obligation (KVKK Art. 5/2-a, ç; GDPR Art. 6(1)(c)).
        </li>
        <li>
          <strong>Announcements and optional usage analytics</strong>: explicit consent (KVKK Art. 5/1; GDPR Art.
          6(1)(a)).
        </li>
      </ul>

      <h2 id="children">Children’s privacy</h2>
      <p>
        KidSpot is aimed at parents and does not target children. We do not allow people under 18 to open an account, so
        we do not offer child accounts with parental consent either. In line with the US Children’s Online Privacy
        Protection Act (COPPA), GDPR Art. 8 and related laws, we do not knowingly collect personal data from children.
      </p>
      <p>
        Photos uploaded by users must not show children’s faces in a recognisable way; such content is blurred or
        rejected before publication. If you believe a child’s personal data has reached us, write to{' '}
        <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> and we will delete it immediately once verified.
      </p>

      <h2 id="transfers">Transfers and abroad</h2>
      <p>
        We share your data with the providers (data processors) from which we obtain hosting, database, email delivery
        and authentication services only to the extent needed to provide the service and under data processing
        agreements. Some of these providers may have servers abroad. Transfers abroad are made with appropriate
        safeguards such as an adequacy decision, standard contractual clauses or an undertaking, in accordance with
        KVKK Art. 9 and Chapter V of the GDPR. PostHog (EU region, only with your explicit consent) is used for usage
        analytics and Sentry for error tracking, both as data processors. [List of providers and transfer mechanisms to
        be added.]
      </p>
      <p>We do not share your data with third parties except for lawful requests from competent public authorities.</p>

      <h2 id="retention">Retention periods</h2>
      <ul>
        <li>Early access list: until you withdraw consent, or at most 12 months after launch, whichever comes first.</li>
        <li>
          Account data, reviews and photos: for as long as your account remains open. When you delete your account, your
          sign-in is closed immediately and the remaining data is deleted within 30 days at the latest.
        </li>
        <li>
          Consent records: while your account is open and afterwards for the relevant limitation period, to serve as
          evidence in possible disputes [period to be added].
        </li>
        <li>
          Usage analytics events (only with your consent): at most 12 months. Error reports: at most 90 days. Details
          in the <a href="#cookies">Cookies</a> section.
        </li>
        <li>Server and security logs: for the period required by the relevant legislation [period to be added].</li>
      </ul>
      <p>When the period ends, data is deleted, destroyed or anonymised.</p>

      <h2 id="rights">Your rights</h2>
      <p>Under KVKK Art. 11 and GDPR Arts. 15–22 you have the right to:</p>
      <ul>
        <li>Learn whether your data is processed and access it,</li>
        <li>Learn the purpose of processing and whether it is used accordingly,</li>
        <li>Know the third parties to whom your data is transferred,</li>
        <li>Request correction of incomplete or inaccurate data,</li>
        <li>Request deletion or destruction of your data,</li>
        <li>Receive your data in a structured, machine-readable format (data portability),</li>
        <li>Object to processing based on legitimate interests and withdraw your consent,</li>
        <li>Claim compensation if you suffer damage.</li>
      </ul>
      <p>
        You can send your requests to <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a>. We conclude
        applications free of charge within 30 days at the latest. If you are not satisfied with the outcome, you may
        complain to the Turkish Personal Data Protection Board or to the supervisory authority of your EU country.
      </p>

      <h2 id="cookies">Cookies</h2>
      <p>We may use two kinds of cookies on the site:</p>
      <ul>
        <li>
          <strong>Strictly necessary cookies:</strong> required for the site to work and to remember your choices (e.g.{' '}
          <code>ks_consent</code>, which stores your cookie preference, 6 months; <code>sb-…-auth-token</code>, which
          keeps you signed in, until you sign out). No consent is needed for these. While you wait for the confirmation
          link during sign-up, your selections are kept only in your browser’s local storage for up to 7 days.
        </li>
        <li>
          <strong>Usage analytics (optional):</strong> used to measure anonymously how you use the site. It is active
          only if you choose “Accept all”; see <a href="#analytics">Usage analytics</a> below.
        </li>
      </ul>
      <p>
        You can change your preference at any time via the “Cookie preferences” link at the bottom of the page. We do
        not use advertising or cross-site tracking cookies.
      </p>

      <h3 id="analytics">Usage analytics (PostHog, with explicit consent only)</h3>
      <ul>
        <li>
          <strong>Provider and region:</strong> PostHog (data processor); data is kept on servers in the European Union
          (eu.i.posthog.com).
        </li>
        <li>
          <strong>Purpose:</strong> to understand which pages are used and how often searches and forms are completed,
          so we can improve the product. No advertising or profiling.
        </li>
        <li>
          <strong>Legal basis:</strong> explicit consent (KVKK Art. 5/1; GDPR Art. 6(1)(a)). Unless you choose “Accept
          all”, PostHog is not loaded and no request is sent.
        </li>
        <li>
          <strong>What is measured:</strong> page views, search and filter use (categories such as city and venue type;
          not the text you type or your coordinates), venue page views, the outcome of waitlist and sign-up steps (the
          kind of outcome; never your email, name, age or birth year) and review submissions (status and photo
          count). There is no session recording, no click or keystroke capture and no screenshots. If you are a member,
          events are linked only through a salted one-way hash of your user number; your email address is never sent.
        </li>
        <li>
          <strong>Retention:</strong> PostHog stores an identifier in your browser’s local storage (<code>ph_…</code>)
          for as long as your cookie choice is valid (at most 6 months). Events in PostHog are kept for at most 12
          months [period to be set in the PostHog project and confirmed by counsel].
        </li>
        <li>
          <strong>How to withdraw:</strong> use the “Cookie preferences” link at the bottom of the page and choose
          “Reject all” or “Necessary only”. Measurement stops immediately and PostHog data in your browser is deleted.
          We also honour your browser’s “Do Not Track” setting.
        </li>
      </ul>

      <h3 id="error-tracking">Error tracking (Sentry, cookieless)</h3>
      <p>
        To fix the places where the site breaks we collect technical error reports with Sentry. This service{' '}
        <strong>uses no cookies or local storage</strong>, records no sessions and sends no user ID or IP address;
        parameters in addresses such as location, email and verification codes, request headers and cookies are removed
        before anything is sent, and text you type is not collected. A report contains only the error message, where in
        the code it happened, the browser/device type and the page address. It therefore does not depend on cookie
        consent: it rests on our <strong>legitimate interest</strong> in keeping the site secure and working (KVKK Art.
        5/2-f; GDPR Art. 6(1)(f)) and runs even if you chose “Reject all”. Reports are kept in Sentry for at most 90
        days. You can object to this processing by writing to{' '}
        <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a>.
      </p>

      <h2 id="security">Security</h2>
      <p>
        We protect your data with encryption in transit (TLS), access authorisation, the principle of least privilege
        and regular security updates. Because no system is entirely risk-free, we will notify the relevant authorities
        and you of any data breach within the periods set out in the legislation.
      </p>

      <h2 id="changes">Changes and contact</h2>
      <p>
        When we update this policy we change the “Last updated” date and announce significant changes separately. You
        can write to <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> with any questions. For the rules of
        using the service, see the <Link href={routes('en').terms}>Terms of Use</Link>.
      </p>
      <p>
        This English text is a courtesy translation of the Turkish Privacy Policy. If the two differ, the Turkish text
        prevails.
      </p>
    </LegalPage>
  );
}
