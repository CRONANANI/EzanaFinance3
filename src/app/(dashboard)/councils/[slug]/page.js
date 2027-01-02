import { notFound } from 'next/navigation';
import { getPageUser } from '@/lib/supabase';
import { CouncilActions } from '@/components/councils/CouncilActions';
import { CouncilProfile } from '@/components/councils/CouncilProfile';
import { ActionButton } from '@/components/ds';
import k from '@/components/dashboard/kit/kit.module.css';
import { readCouncil } from '@/lib/councils/server';
import p from '@/components/professional/professional.module.css';
import '@/styles/home-canvas.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Council | Council Directory | Ezana' };

/** /councils/<address>: a council's page, for whoever may see it. Hidden and unknown read alike. */
export default async function CouncilPage({ params }) {
  const user = await getPageUser().catch(() => null);
  const c = await readCouncil(params.slug, user?.id || null).catch((e) => {
    if (e?.status === 503) return null; /* not open yet */
    throw e;
  });
  if (!c) notFound();
  const actions = (
    <CouncilActions
      id={c.id}
      slug={params.slug}
      state={c.view?.state || 'claimed'}
      signedIn={Boolean(user)}
      manages={c.manages}
      me={c.me}
      claim={c.claim}
    />
  );
  return (
    <div className="ez-canvas">
      <div className={k.page}>
        {c.view ? (
          <CouncilProfile view={c.view} actions={actions} />
        ) : (
          <div className={p.closed}>
            <h1 className={p.name}>This page is not in the directory</h1>
            <p className={p.note}>Only the people who keep it can see this.</p>
            <ActionButton href={`/councils/${params.slug}/manage`}>Edit this page</ActionButton>
          </div>
        )}
      </div>
    </div>
  );
}
