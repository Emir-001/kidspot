import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountView } from '@/components/account/account-view';
import { AuthCallback } from '@/components/auth/auth-callback';
import { AuthComingSoon } from '@/components/auth/auth-states';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { SignInForm } from '@/components/auth/sign-in-form';
import { SignUpForm } from '@/components/auth/sign-up-form';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { safeNextPath } from '@/lib/auth/next-path';
import { pageMetadata } from '@/lib/seo';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export type AuthSearchParams = Promise<Record<string, string | string[] | undefined>>;
type AuthPageKind = 'signIn' | 'signUp' | 'account' | 'authCallback' | 'forgotPassword' | 'resetPassword';

const TITLES: Record<AuthPageKind, (t: ReturnType<typeof getDictionary>) => string> = {
  signIn: (t) => t.auth.signInTitle,
  signUp: (t) => t.auth.signUpTitle,
  account: (t) => t.account.title,
  authCallback: (t) => t.auth.callbackTitle,
  forgotPassword: (t) => t.auth.forgotTitle,
  resetPassword: (t) => t.auth.resetTitle,
};

/** Account pages are personal: never indexed, but still carry hreflang alternates. */
export function authMetadata(locale: Locale, kind: AuthPageKind): Metadata {
  const t = getDictionary(locale);
  return pageMetadata({
    title: TITLES[kind](t),
    description: t.meta.description,
    path: routes(locale)[kind],
    alternates: { tr: routes('tr')[kind], en: routes('en')[kind] },
    locale,
    noindex: true,
  });
}

async function nextFrom(searchParams: AuthSearchParams, fallback: string): Promise<string> {
  const raw = (await searchParams).next;
  return safeNextPath(Array.isArray(raw) ? raw[0] : raw, fallback);
}

function AuthShell({ title, lead, children, wide = false }: { title: string; lead?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`container-page py-10 sm:py-14 ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
      <h1 className="text-3xl font-bold">{title}</h1>
      {lead && <p className="mt-2 text-ink-muted">{lead}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export async function SignInPage({ locale, searchParams }: { locale: Locale; searchParams: AuthSearchParams }) {
  const t = getDictionary(locale).auth;
  const next = await nextFrom(searchParams, routes(locale).account);
  return (
    <AuthShell title={t.signInTitle} lead={t.signInLead}>
      {isSupabaseConfigured ? <SignInForm locale={locale} next={next} /> : <AuthComingSoon locale={locale} />}
    </AuthShell>
  );
}

export async function SignUpPage({ locale, searchParams }: { locale: Locale; searchParams: AuthSearchParams }) {
  const t = getDictionary(locale).auth;
  const next = await nextFrom(searchParams, routes(locale).account);
  return (
    <AuthShell title={t.signUpTitle} lead={t.signUpLead}>
      {isSupabaseConfigured ? <SignUpForm locale={locale} next={next} /> : <AuthComingSoon locale={locale} />}
    </AuthShell>
  );
}

export function ForgotPasswordPage({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  return (
    <AuthShell title={t.forgotTitle} lead={t.forgotLead}>
      {isSupabaseConfigured ? <ForgotPasswordForm locale={locale} /> : <AuthComingSoon locale={locale} />}
    </AuthShell>
  );
}

export function ResetPasswordPage({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  return (
    <AuthShell title={t.resetTitle} lead={t.resetLead}>
      {isSupabaseConfigured ? <ResetPasswordForm locale={locale} /> : <AuthComingSoon locale={locale} />}
    </AuthShell>
  );
}

export function AuthCallbackPage({ locale }: { locale: Locale }) {
  return (
    <AuthShell title={getDictionary(locale).auth.callbackTitle}>
      <AuthCallback locale={locale} />
    </AuthShell>
  );
}

export function AccountPage({ locale }: { locale: Locale }) {
  return (
    <AuthShell title={getDictionary(locale).account.title} wide>
      <AccountView locale={locale} />
    </AuthShell>
  );
}
