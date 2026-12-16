import { getT } from '@/lib/i18n/server';
import { AuthForm } from '@/components/auth/auth-form';

export const metadata = { title: 'Reset password' };

export default async function ForgotPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-sm px-6 pt-16">
      <h1 className="mb-6 text-3xl font-semibold">{t('auth.forgot')}</h1>
      <AuthForm mode="forgot" />
    </div>
  );
}
