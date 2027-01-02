import { notFound } from 'next/navigation';
import { ApplyForm } from '@/components/councils/ApplyForm';
import { readForm } from '@/lib/councils/server';
import p from '@/components/professional/professional.module.css';
import s from '@/components/councils/councils.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Apply to an investment council | Ezana',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
const day = (v) =>
  new Date(v).toLocaleString('en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Toronto',
  });

/** /apply/<form>: a council's own application page. No account is needed. */
export default async function ApplyPage({ params }) {
  const form = await readForm(params.slug).catch((e) => {
    if (e?.status === 503) return null;
    throw e;
  });
  if (!form) notFound();
  const early = form.opens && Date.parse(form.opens) > Date.now();
  const closed = form.open
    ? null
    : early
      ? `Applications open on ${day(form.opens)}, Eastern Time.`
      : 'Applications are closed.';
  return (
    <div className={`${p.page} ${s.narrow}`}>
      <div className={p.view}>
        <header>
          <p className={p.muted}>
            {form.council}, {form.university}
          </p>
          <h1 className={p.name}>{form.title}</h1>
          {form.open && form.closes ? (
            <p className={p.muted}>Closes {day(form.closes)}, Eastern Time</p>
          ) : null}
        </header>
        {form.intro ? <p className={p.prose}>{form.intro}</p> : null}
        {form.eligibility ? (
          <section>
            <h2 className={p.title}>Who can apply</h2>
            <p className={p.prose}>{form.eligibility}</p>
          </section>
        ) : null}
        <ApplyForm slug={params.slug} form={form} closed={closed} />
      </div>
    </div>
  );
}
