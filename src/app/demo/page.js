import { Demonstration } from '@/components/demo/Demonstration';
import p from '@/components/professional/professional.module.css';

export const metadata = {
  title: 'Demonstration | Ezana',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/** /demo#k=<pass>: invented data for one prospect, until the pass ends. */
export default function DemoPage() {
  return (
    <div className={p.page}>
      <Demonstration />
    </div>
  );
}
