/**
 * The face of an Ezana Card. It draws what the server sent (cardOf, lib/professional/card.js) and
 * nothing else. `children` is the place of the QR code.
 */
import { VERIFIED_BY } from '@/lib/professional/model';
import s from './professional.module.css';

export function EzanaCard({ card, as: Name = 'p', children }) {
  return (
    <article className={s.card} aria-label={`Ezana Card of ${card.name}`}>
      <div className={s.cardTop}>
        <span className={s.cardBrand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the app's own mark */}
          <img src="/ezana-logo.svg" alt="" width={22} height={22} />
          Ezana
        </span>
        <span className={s.muted}>Professional card</span>
      </div>
      <div className={s.cardBody}>
        <div className={s.cardWho}>
          {card.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a member's own picture, any host
            <img className={s.photo} src={card.photo} alt="" width={72} height={72} />
          ) : null}
          <Name className={s.name}>{card.name}</Name>
          {card.headline ? <p className={s.headline}>{card.headline}</p> : null}
          {card.affiliation ? (
            <p className={s.cardAt}>
              <i className={`bi bi-check-circle ${s.checked}`} aria-hidden="true" />
              {card.affiliation.title}, {card.affiliation.at}
            </p>
          ) : null}
        </div>
        {children}
      </div>
      {card.credentials.length ? (
        <ul className={s.cardCreds}>
          {card.credentials.map((c) => (
            <li key={c.title + c.issuer + c.period}>
              <span>{c.title}</span>
              <span className={s.muted}>
                {[c.issuer, c.period, VERIFIED_BY[c.verifiedBy]].filter(Boolean).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
