'use client';

/**
 * The card picker: a dialog listing the Team Hub pages on the left and that
 * page's cards on the right. Adding a card places it at the end of the canvas
 * and keeps the dialog open, so several can be added in one go; a placed card
 * can be taken off again from here.
 *
 * Only the cards the member's role may place are listed (cards.jsx `allow`),
 * and a page with none is left out.
 */
import { useEffect, useMemo, useState } from 'react';
import { Button, Modal } from '@/components/ds';
import { CANVAS_PAGES } from './cards';

export function CardPickerModal({ open, onClose, cards, placed, onAdd, onRemove }) {
  const pages = useMemo(
    () =>
      CANVAS_PAGES.map((p) => ({ ...p, cards: cards.filter((c) => c.page === p.id) })).filter(
        (p) => p.cards.length > 0,
      ),
    [cards],
  );
  const [pageId, setPageId] = useState(pages[0]?.id || null);
  useEffect(() => {
    if (open && !pages.some((p) => p.id === pageId)) setPageId(pages[0]?.id || null);
  }, [open, pages, pageId]);
  const page = pages.find((p) => p.id === pageId) || pages[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add component cards"
      size="880px"
      className="occ-picker"
      footer={
        <>
          <span className="occ-picker__count">
            <span className="tcc-mono">{placed.size}</span> on your Command Center
          </span>
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {pages.length === 0 ? (
        <p className="tcc-state">
          <span>There are no cards available for your role yet.</span>
        </p>
      ) : (
        <div className="occ-picker__body">
          <nav className="occ-picker__pages" aria-label="Team Hub pages">
            <ul>
              {pages.map((p) => {
                const count = p.cards.filter((c) => placed.has(c.id)).length;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="occ-picker__page"
                      aria-current={p.id === page?.id ? 'true' : undefined}
                      onClick={() => setPageId(p.id)}
                    >
                      <i className={`bi ${p.icon}`} aria-hidden="true" />
                      <span className="occ-picker__page-label">{p.label}</span>
                      <span className="occ-picker__page-count tcc-mono">
                        {count > 0 ? `${count}/${p.cards.length}` : p.cards.length}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <section className="occ-picker__cards" aria-label={`${page?.label} cards`}>
            <p className="occ-picker__lede">
              Cards from {page?.label}. Each shows the same data it shows on its page, scoped to
              your role.
            </p>
            <ul className="occ-picker__list">
              {page?.cards.map((c) => {
                const isPlaced = placed.has(c.id);
                return (
                  <li key={c.id} className="occ-picker__item">
                    <span className="occ-picker__ic" aria-hidden="true">
                      <i className={`bi ${c.icon}`} />
                    </span>
                    <span className="occ-picker__text">
                      <span className="occ-picker__name">{c.title}</span>
                      <span className="occ-picker__blurb">{c.blurb}</span>
                    </span>
                    {isPlaced ? (
                      <span className="occ-picker__placed">
                        <span className="occ-picker__added">
                          <i className="bi bi-check-lg" aria-hidden="true" />
                          Added
                        </span>
                        <button
                          type="button"
                          className="occ-picker__remove"
                          onClick={() => onRemove(c.id)}
                          aria-label={`Remove ${c.title} from your Command Center`}
                        >
                          Remove
                        </button>
                      </span>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        icon="bi-plus-lg"
                        onClick={() => onAdd(c.id)}
                        aria-label={`Add ${c.title}`}
                      >
                        Add
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}

export default CardPickerModal;
