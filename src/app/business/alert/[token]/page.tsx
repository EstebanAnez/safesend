import { ChangeAlertView } from '@/components/ChangeAlert/ChangeAlertView';
import { DemoShell } from '@/components/DemoShell/DemoShell';

export const metadata = { title: 'Was this you? · SafeSend Payee Check' };

export default async function ChangeAlertPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <DemoShell maxWidth={560} nav={false}>
      <ChangeAlertView token={token} />
    </DemoShell>
  );
}
