'use client';

/**
 * Add to watchlist (Jan 1 2027): the star beside an asset's name and the dialog it opens.
 *
 *   const star = useAddToWatchlist();
 *   {star.starFor({ type: 'crypto', ticker: 'BTCUSD', name: 'Bitcoin' })}
 *   {star.dialog}   once on the page
 *
 * Ezana picks the list it expects the asset on and says why (src/lib/watchlist/predict-list.js);
 * the member can take any other list or a new one. The star is filled while a list holds the asset.
 */
import { useCallback, useMemo, useState } from 'react';
import { ActionButton, Input, Modal } from '@/components/ds';
import { cx } from '@/components/dashboard/kit';
import { useWatchlists } from '@/hooks/useWatchlists';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import { listTitle } from '@/lib/watchlist/list-title';
import { listsHolding, predictWatchlist } from '@/lib/watchlist/predict-list';
import s from './add-to-watchlist.module.css';

const NEW = 'new';

function Star({ asset, held, onOpen, className }) {
  return (
    <button
      type="button"
      data-native-button=""
      className={cx(s.star, held && s.on, className)}
      aria-haspopup="dialog"
      aria-label={
        held ? `${asset.name}: on your watchlist, change` : `Add ${asset.name} to a watchlist`
      }
      title={held ? 'On your watchlist' : 'Add to watchlist'}
      onClick={(e) => {
        /* The row under it picks the asset for the chart. */
        e.stopPropagation();
        onOpen(asset);
      }}
    >
      <i className={`bi ${held ? 'bi-star-fill' : 'bi-star'}`} aria-hidden="true" />
    </button>
  );
}

function Choice({ value, checked, onChoose, title, note, suggested }) {
  return (
    <label className={cx(s.atwChoice, checked && s.chosen)}>
      <input
        type="radio"
        name="watchlist-choice"
        value={value}
        checked={checked}
        onChange={() => onChoose(value)}
      />
      <span className={s.text}>
        <span className={s.name}>
          {title}
          {suggested ? <span className={s.tag}>Ezana suggests</span> : null}
        </span>
        <span className={s.note}>{note}</span>
      </span>
    </label>
  );
}

function AddDialog({ asset, api, onClose }) {
  const { watchlists, loading, error: loadError, addItem, removeItem, createList, refresh } = api;
  const [picked, setPicked] = useState(null);
  const [typed, setTyped] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const guess = useMemo(() => predictWatchlist(asset, watchlists), [asset, watchlists]);
  const holding = listsHolding(asset, watchlists);
  const heldIds = new Set(holding.map((h) => h.list.id));
  const open = watchlists
    .filter((l) => !heldIds.has(l.id))
    .sort((a, b) => (b.id === guess.listId) - (a.id === guess.listId));
  const choice =
    picked && (picked === NEW || open.some((l) => l.id === picked)) ? picked : guess.listId || NEW;
  const name = typed ?? guess.label ?? '';
  const failed = Boolean(loadError) && !watchlists.length;

  const add = async () => {
    setBusy('add');
    setError(null);
    let listId = choice;
    if (choice === NEW) {
      const made = await createList(listTitle(name));
      if (!made.ok) {
        setBusy(null);
        setError(
          made.status === 409
            ? 'You already have a watchlist with that name.'
            : 'Could not create the watchlist. Try again.',
        );
        return;
      }
      listId = made.listId;
      /* If the asset then fails to save, "Add" tries again on the list that now exists. */
      setPicked(listId);
    }
    const r = await addItem(listId, asset);
    setBusy(null);
    if (r.ok) onClose();
    else setError('Could not add it. Try again.');
  };
  const remove = async ({ list, item }) => {
    setBusy(list.id);
    setError(null);
    const r = await removeItem(list.id, { type: item.type, ticker: item.ticker });
    setBusy(null);
    if (!r.ok) setError('Could not remove it. Try again.');
  };

  const firstLoad = loading && !watchlists.length;
  return (
    <Modal
      open
      onClose={onClose}
      size="460px"
      title={`Add ${asset.name} to a watchlist`}
      footer={
        <>
          <ActionButton onClick={onClose}>Cancel</ActionButton>
          <ActionButton
            variant="primary"
            icon="bi-star"
            loading={busy === 'add'}
            disabled={firstLoad || failed || Boolean(busy) || (choice === NEW && !name.trim())}
            onClick={add}
          >
            {choice === NEW ? 'Create and add' : 'Add to watchlist'}
          </ActionButton>
        </>
      }
    >
      {firstLoad ? (
        <p className={s.note} role="status">
          Loading your watchlists.
        </p>
      ) : failed ? (
        <div className={s.held}>
          <span>Your watchlists could not load.</span>
          <ActionButton size="sm" onClick={() => refresh({ force: true })}>
            Retry
          </ActionButton>
        </div>
      ) : (
        <div className={s.body}>
          {holding.map((h) => (
            <div key={h.list.id} className={s.held}>
              <span>
                <i className="bi bi-star-fill" aria-hidden="true" /> On{' '}
                <strong>{h.list.label}</strong>
              </span>
              <ActionButton
                size="sm"
                loading={busy === h.list.id}
                disabled={Boolean(busy)}
                aria-label={`Remove ${asset.name} from ${h.list.label}`}
                onClick={() => remove(h)}
              >
                Remove
              </ActionButton>
            </div>
          ))}
          <fieldset className={s.choices}>
            <legend className={s.note}>
              Choose a list for {asset.name} ({displayTicker(asset.ticker)})
            </legend>
            {guess.listId ? null : (
              <Choice
                value={NEW}
                checked={choice === NEW}
                onChoose={setPicked}
                suggested
                title="New watchlist"
                note={guess.reason}
              />
            )}
            {open.map((l) => (
              <Choice
                key={l.id}
                value={l.id}
                checked={choice === l.id}
                onChoose={setPicked}
                suggested={l.id === guess.listId}
                title={l.label}
                note={
                  l.id === guess.listId
                    ? guess.reason
                    : `${l.stocks.length} ${l.stocks.length === 1 ? 'asset' : 'assets'}`
                }
              />
            ))}
            {guess.listId ? (
              <Choice
                value={NEW}
                checked={choice === NEW}
                onChoose={setPicked}
                title="New watchlist"
                note="Start a list with this asset"
              />
            ) : null}
          </fieldset>
          {choice === NEW ? (
            <Input
              id="add-watchlist-name"
              label="Name of the new watchlist"
              value={name}
              maxLength={60}
              onChange={(e) => setTyped(e.target.value)}
            />
          ) : null}
          {error ? (
            <p className={s.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

export function useAddToWatchlist() {
  const api = useWatchlists();
  const { watchlists } = api;
  const [asset, setAsset] = useState(null);
  const starFor = useCallback(
    (a, className) =>
      a ? (
        <Star
          asset={a}
          held={listsHolding(a, watchlists).length > 0}
          onOpen={setAsset}
          className={className}
        />
      ) : null,
    [watchlists],
  );
  return {
    starFor,
    dialog: asset ? (
      <AddDialog
        key={`${asset.type}:${asset.ticker}`}
        asset={asset}
        api={api}
        onClose={() => setAsset(null)}
      />
    ) : null,
  };
}
