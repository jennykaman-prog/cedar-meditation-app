import { getT } from '@/lib/i18n/server';
import { AuthForm } from '@/components/auth/auth-form';

export const metadata = { title: 'New password' };

export default async function ResetPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-sm px-6 pt-16">
      <h1 className="mb-6 text-3xl font-semibold">{t('auth.newPassword')}</h1>
      <AuthForm mode="reset" />
    </div>
  );
}
