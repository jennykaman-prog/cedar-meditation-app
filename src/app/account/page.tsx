import { getT } from '@/lib/i18n/server';
import { getAccess } from '@/lib/auth/guards';
import { AccountView } from '@/components/auth/account-view';

export const metadata = { title: 'Account' };

export default async function AccountPage() {
  const { t } = await getT();
  const access = await getAccess();
  return (
    <div className="mx-auto max-w-xl px-4 pt-8">
      <h1 className="mb-6 text-3xl font-semibold tracking-wide">{t('account.title')}</h1>
      <AccountView isEditor={access.isEditor} />
    </div>
  );
}
