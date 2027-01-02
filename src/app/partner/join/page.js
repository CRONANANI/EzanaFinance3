import { PartnerJoinClient } from './PartnerJoinClient';
import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

export const metadata = { title: 'Set up your partner account | Ezana', robots: { index: false } };

/** The link's invitation is moved into a cookie by the middleware before this page renders. */
export default function PartnerJoinPage() {
  return (
    <div className="ez-canvas hc-page hc-partner hc-standalone">
      <PartnerJoinClient />
    </div>
  );
}
