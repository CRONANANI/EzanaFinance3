import { PartnerJoinClient } from './PartnerJoinClient';
import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

export const metadata = { title: 'Set up your partner account | Ezana', robots: { index: false } };

export default async function PartnerJoinPage(props) {
  const searchParams = await props.searchParams;
  const raw = searchParams?.invite ?? searchParams?.token;
  const token = typeof raw === 'string' ? raw : '';
  return (
    <div className="ez-canvas hc-page hc-partner hc-standalone">
      <PartnerJoinClient token={token} />
    </div>
  );
}
