'use client';

import { useEffect, useState } from 'react';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { AmSpark } from './AmSpark';
import { AmPct } from './AmPct';

const storeKey = (cls) => `ezana.alt-markets.overview.${cls}`;

/**
 * The overview line under the price strip: four figures, each chosen by the reader. The name of a
 * figure is its picker, so changing one takes one click; the choice is kept in this browser.
 * `options` are the page's own sample figures (its headline figures, then every listed asset).
 */
export function AmMetricsGrid({ assetClass, options, defaults }) {
  const [picked, setPicked] = useState(defaults);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storeKey(assetClass)) || 'null');
      if (
        Array.isArray(saved) &&
        saved.length === defaults.length &&
        saved.every((id) => options.some((o) => o.id === id))
      )
        setPicked(saved);
    } catch {
      /* storage unavailable or damaged: the defaults stand */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once; the page remounts per class
  }, []);

  const choose = (slot, id) => {
    /* Choosing one that is already shown swaps the two, so nothing appears twice. */
    const next = [...picked];
    const other = next.indexOf(id);
    if (other >= 0) next[other] = next[slot];
    next[slot] = id;
    setPicked(next);
    try {
      window.localStorage.setItem(storeKey(assetClass), JSON.stringify(next));
    } catch {
      /* a convenience only */
    }
  };

  const items = options.map((o) => ({ value: o.id, label: o.label }));
  return (
    <ul className="am2-overview" aria-label="Market overview, sample figures">
      {picked.map((id, slot) => {
        const m = options.find((o) => o.id === id);
        return (
          <li key={slot}>
            <EzDropdown
              label={`Figure ${slot + 1}: ${m.label}. Change`}
              size="sm"
              options={items}
              value={id}
              onChange={(next) => choose(slot, next)}
              className="am2-overview-pick"
            />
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
