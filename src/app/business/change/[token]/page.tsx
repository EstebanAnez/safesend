import { DemoShell } from '@/components/DemoShell/DemoShell';
import { ChangeClient } from './ChangeClient';

export const metadata = { title: 'Change your payout wallet · SafeSend Payee Check' };

export default async function ChangePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <DemoShell maxWidth={560} nav={false}>
      <ChangeClient token={token} />
    </DemoShell>
  );
}
