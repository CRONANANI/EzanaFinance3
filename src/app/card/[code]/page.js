import { getCurrentUser } from '@/lib/supabase';
import { readCard } from '@/lib/professional/network';
import { EzanaCard } from '@/components/professional/EzanaCard';
import { CardActions } from '@/components/professional/CardActions';
import s from '@/components/professional/professional.module.css';

export const dynamic = 'force-dynamic';

/* The same words for every card, so a link preview never says whose it is. */
export const metadata = {
  title: 'Ezana Card | Ezana',
  description: 'A professional card on Ezana.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * /card/<code>: what a QR code on a card opens. It signs nobody in and connects nobody. A card that
 * was turned off, replaced or never existed reads the same.
 */
export default async function CardPage({ params }) {
  let viewer = null;
  let found = null;
  try {
    viewer = await getCurrentUser();
    found = await readCard(params.code, viewer?.id || null);
  } catch (e) {
    if (e?.digest) throw e;
  }
  return (
    <div className={`${s.page} ${s.cardPage}`}>
      {found?.card ? (
        <div className={s.view}>
          <EzanaCard card={found.card} as="h1" />
          <CardActions
            code={params.code}
            page={found.page}
            mine={found.mine}
            signedIn={Boolean(viewer)}
            connection={found.connection}
            employers={found.employers}
          />
        </div>
      ) : (
        <div className={s.closed}>
          <h1 className={s.name}>This card is not in use</h1>
          <p className={s.note}>
            Its owner may have turned it off or given it a new address. Ask them for the new one.
          </p>
        </div>
      )}
    </div>
  );
}
