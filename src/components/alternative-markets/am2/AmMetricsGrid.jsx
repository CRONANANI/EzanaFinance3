'use client';

import { useEffect, useRef, useState } from 'react';
import { readAccountChoice, readLocalChoice, saveChoice } from '@/lib/user-preferences/display';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { AmSpark } from './AmSpark';
import { AmPct } from './AmPct';

const storeKey = (cls) => `alt-markets.overview.${cls}`;

/**
 * The overview line under the price strip: four figures, each chosen by the reader. The name of a
 * figure is its picker, so changing one takes one click; the choice is kept with the account.
 * `options` are the page's own sample figures (its headline figures, then every listed asset).
 */
export function AmMetricsGrid({ assetClass, options, defaults, starOf }) {
  const [picked, setPicked] = useState(defaults);
  /* A choice made before the account answers is not undone by the answer. */
  const touched = useRef(false);

  useEffect(() => {
    const valid = (v) =>
      Array.isArray(v) &&
      v.length === defaults.length &&
      v.every((id) => options.some((o) => o.id === id));
    const local = readLocalChoice(storeKey(assetClass));
    if (valid(local)) setPicked(local);
    let gone = false;
    readAccountChoice(storeKey(assetClass)).then((saved) => {
      if (!gone && !touched.current && valid(saved)) setPicked(saved);
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once; the page remounts per class
  }, []);

  const choose = (slot, id) => {
    /* Choosing one that is already shown swaps the two, so nothing appears twice. */
    touched.current = true;
    const next = [...picked];
    const other = next.indexOf(id);
    if (other >= 0) next[other] = next[slot];
    next[slot] = id;
    setPicked(next);
    saveChoice(storeKey(assetClass), next);
  };

  const items = options.map((o) => ({ value: o.id, label: o.label }));
  return (
    <ul className="am2-overview" aria-label="Market overview, sample figures">
      {picked.map((id, slot) => {
        const m = options.find((o) => o.id === id);
        return (
          <li key={slot}>
            <span className="am2-overview-name">
              <EzDropdown
                label={`Figure ${slot + 1}: ${m.label}. Change`}
                size="sm"
                options={items}
                value={id}
                onChange={(next) => choose(slot, next)}
                className="am2-overview-pick"
              />
              {m.row ? starOf?.(m.row) : null}
            </span>
            <span className="am2-overview-value">
              {m.mood ? m.mood.num : m.value}
              {m.mood ? (
                <span className="am2-muted am2-overview-word">{m.mood.label}</span>
              ) : (
                <AmPct ch={m.delta} />
              )}
            </span>
            {m.mood ? null : (
              <AmSpark values={m.sparkline} positive={m.positive} w={64} h={24} label={m.label} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
