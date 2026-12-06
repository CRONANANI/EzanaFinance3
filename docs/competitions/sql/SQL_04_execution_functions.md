# Order execution, resets, interest and account opening

The transaction-safe functions: `hosted_competition_execute`, `hosted_competition_fill_open`, `hosted_competition_reset`, `hosted_competition_accrue_daily`, `hosted_competition_open_account`. Callable by the service role only. Run after SQL_03.

Part of `supabase/migrations/20261207100000_hosted_competitions.sql`. Run the four scripts in order (01 to 04) in the Supabase SQL editor.

```sql
-- ── 9. Order execution (one transaction, account row locked) ────────────────
create or replace function public.hosted_competition_execute(
  p_participant uuid,
  p_client_request_id text,
  p_symbol text,
  p_side text,
  p_order_type text,
  p_quantity numeric,
  p_price numeric,
  p_quote_at timestamptz,
  p_commission numeric,
  p_rule_version integer,
  p_min_cash numeric,
  p_trading_day date,
  p_fill boolean,
  p_limit_price numeric default null,
  p_stop_price numeric default null,
  p_thesis_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.hosted_competition_accounts%rowtype;
  v_existing public.hosted_competition_orders%rowtype;
  v_hold public.hosted_competition_holdings%rowtype;
  v_old_qty numeric(20,8) := 0;
  v_new_qty numeric(20,8);
  v_gross numeric(18,2);
  v_comm numeric(18,2) := round(coalesce(p_commission, 0), 2);
  v_trade_delta numeric(18,2);
  v_cash numeric(18,2);
  v_order_id uuid;
  v_fill_id uuid;
  v_avg numeric(18,6);
begin
  if p_side not in ('buy', 'sell', 'short', 'cover') then raise exception 'bad_side'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'bad_quantity'; end if;

  -- Lock the account first: every order for this participant queues here.
  select * into v_acct from public.hosted_competition_accounts
   where participant_id = p_participant for update;
  if not found then raise exception 'no_account'; end if;

  -- Idempotency: the same client request returns the first result.
  select * into v_existing from public.hosted_competition_orders
   where participant_id = p_participant and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'status', v_existing.status,
                              'cash', v_acct.cash, 'replayed', true);
  end if;

  if not p_fill then
    insert into public.hosted_competition_orders
      (competition_id, participant_id, user_id, client_request_id, symbol, side, order_type,
       quantity, limit_price, stop_price, status, rule_version, thesis_note)
    values (v_acct.competition_id, p_participant, v_acct.user_id, p_client_request_id, p_symbol,
            p_side, p_order_type, p_quantity, p_limit_price, p_stop_price, 'open', p_rule_version,
            p_thesis_note)
    returning id into v_order_id;
    return jsonb_build_object('order_id', v_order_id, 'status', 'open', 'cash', v_acct.cash);
  end if;

  if p_price is null or p_price <= 0 then raise exception 'no_price'; end if;

  select * into v_hold from public.hosted_competition_holdings
   where participant_id = p_participant and symbol = p_symbol for update;
  if found then v_old_qty := v_hold.quantity; end if;

  v_gross := round(p_quantity * p_price, 2);

  if p_side = 'buy' then
    if v_old_qty < 0 then raise exception 'cover_first'; end if;
    v_new_qty := v_old_qty + p_quantity;
    v_trade_delta := -v_gross;
  elsif p_side = 'sell' then
    if v_old_qty < p_quantity then raise exception 'not_enough_shares'; end if;
    v_new_qty := v_old_qty - p_quantity;
    v_trade_delta := v_gross;
  elsif p_side = 'short' then
    if v_old_qty > 0 then raise exception 'sell_first'; end if;
    v_new_qty := v_old_qty - p_quantity;
    v_trade_delta := v_gross;
  else -- cover
    if v_old_qty >= 0 or p_quantity > -v_old_qty then raise exception 'not_enough_short'; end if;
    v_new_qty := v_old_qty + p_quantity;
    v_trade_delta := -v_gross;
  end if;

  v_cash := v_acct.cash + v_trade_delta - v_comm;
  -- Selling and covering may always reduce risk; only adding exposure is cash-checked.
  if p_side in ('buy', 'short') and v_cash < p_min_cash then
    raise exception 'insufficient_funds';
  end if;

  insert into public.hosted_competition_orders
    (competition_id, participant_id, user_id, client_request_id, symbol, side, order_type,
     quantity, limit_price, stop_price, status, rule_version, thesis_note, filled_at)
  values (v_acct.competition_id, p_participant, v_acct.user_id, p_client_request_id, p_symbol,
          p_side, p_order_type, p_quantity, p_limit_price, p_stop_price, 'filled', p_rule_version,
          p_thesis_note, now())
  returning id into v_order_id;

  insert into public.hosted_competition_fills
    (order_id, competition_id, participant_id, symbol, side, quantity, price, quote_at, gross,
     commission, cash_after, trading_day)
  values (v_order_id, v_acct.competition_id, p_participant, p_symbol, p_side, p_quantity, p_price,
          p_quote_at, v_gross, v_comm, v_cash, p_trading_day)
  returning id into v_fill_id;

  insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
  values (p_participant, v_acct.competition_id, 'trade', v_trade_delta, v_acct.cash + v_trade_delta, v_fill_id::text);
  if v_comm <> 0 then
    insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
    values (p_participant, v_acct.competition_id, 'commission', -v_comm, v_cash, v_fill_id::text);
  end if;

  if v_new_qty = 0 then
    delete from public.hosted_competition_holdings where participant_id = p_participant and symbol = p_symbol;
  elsif v_old_qty = 0 then
    insert into public.hosted_competition_holdings
      (participant_id, competition_id, symbol, quantity, avg_cost, opened_trading_day)
    values (p_participant, v_acct.competition_id, p_symbol, v_new_qty, p_price, p_trading_day);
  else
    -- Adding to a position averages the cost; reducing it keeps the cost.
    if p_side in ('buy', 'short') then
      v_avg := round((abs(v_old_qty) * v_hold.avg_cost + p_quantity * p_price) / abs(v_new_qty), 6);
    else
      v_avg := v_hold.avg_cost;
    end if;
    update public.hosted_competition_holdings
       set quantity = v_new_qty, avg_cost = v_avg, updated_at = now()
     where participant_id = p_participant and symbol = p_symbol;
  end if;

  update public.hosted_competition_accounts set cash = v_cash, updated_at = now()
   where participant_id = p_participant;

  return jsonb_build_object('order_id', v_order_id, 'fill_id', v_fill_id, 'status', 'filled',
                            'cash', v_cash, 'quantity_after', v_new_qty, 'gross', v_gross,
                            'commission', v_comm);
end;
$$;

-- Fill an order that was left open (limit, stop, or a market order placed
-- while the market was closed). Same checks as above, run by the cron.
create or replace function public.hosted_competition_fill_open(
  p_order uuid,
  p_price numeric,
  p_quote_at timestamptz,
  p_commission numeric,
  p_min_cash numeric,
  p_trading_day date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.hosted_competition_orders%rowtype;
  v_result jsonb;
  v_retry_id text;
begin
  select * into v_order from public.hosted_competition_orders where id = p_order for update;
  if not found or v_order.status <> 'open' then
    return jsonb_build_object('status', coalesce(v_order.status, 'missing'), 'skipped', true);
  end if;
  -- Retire the open row, then execute a filled twin under a derived request id.
  v_retry_id := v_order.client_request_id || ':fill';
  update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(),
         reject_reason = 'filled_as:' || v_retry_id
   where id = p_order;
  begin
    v_result := public.hosted_competition_execute(
      v_order.participant_id, v_retry_id, v_order.symbol, v_order.side, v_order.order_type,
      v_order.quantity, p_price, p_quote_at, p_commission, v_order.rule_version, p_min_cash,
      p_trading_day, true, v_order.limit_price, v_order.stop_price, v_order.thesis_note);
  exception when others then
    update public.hosted_competition_orders set status = 'rejected', reject_reason = sqlerrm,
           cancelled_at = null
     where id = p_order;
    return jsonb_build_object('status', 'rejected', 'reason', sqlerrm);
  end;
  return v_result;
end;
$$;

-- Reset a portfolio to its starting cash (when the game allows it).
create or replace function public.hosted_competition_reset(p_participant uuid, p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.hosted_competition_accounts%rowtype;
begin
  select * into v_acct from public.hosted_competition_accounts
   where participant_id = p_participant for update;
  if not found then raise exception 'no_account'; end if;
  if exists (select 1 from public.hosted_competition_cash_ledger
              where participant_id = p_participant and kind = 'reset' and ref = p_ref) then
    return jsonb_build_object('cash', v_acct.cash, 'replayed', true);
  end if;
  -- The ledger keeps what was given up: cash before, and every position at
  -- its cost, in the reset entry's detail. Fills and earlier ledger rows stay.
  insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref, detail)
  values (p_participant, v_acct.competition_id, 'reset', v_acct.starting_cash - v_acct.cash, v_acct.starting_cash, p_ref,
          jsonb_build_object(
            'cash_before', v_acct.cash,
            'positions', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'quantity', quantity, 'avg_cost', avg_cost) order by symbol)
                                     from public.hosted_competition_holdings where participant_id = p_participant), '[]'::jsonb)));
  delete from public.hosted_competition_holdings where participant_id = p_participant;
  update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(),
         reject_reason = 'portfolio_reset'
   where participant_id = p_participant and status = 'open';
  update public.hosted_competition_accounts
     set cash = starting_cash, resets_used = resets_used + 1, updated_at = now()
   where participant_id = p_participant;
  return jsonb_build_object('cash', v_acct.starting_cash, 'resets_used', v_acct.resets_used + 1);
end;
$$;

-- Charge one day of margin interest (and short borrow fee) on a game's
-- accounts. Idempotent per account and day through the ledger ref.
create or replace function public.hosted_competition_accrue_daily(
  p_competition uuid,
  p_day date,
  p_margin_rate_annual numeric,
  p_borrow_fee_annual numeric
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_interest numeric(18,2);
  v_fee numeric(18,2);
  v_short numeric(18,2);
  v_count integer := 0;
begin
  for r in
    select a.participant_id, a.cash
      from public.hosted_competition_accounts a
      join public.hosted_competition_participants p on p.id = a.participant_id
     where a.competition_id = p_competition and p.status = 'approved'
     for update of a
  loop
    v_interest := case when r.cash < 0 and coalesce(p_margin_rate_annual, 0) > 0
                       then round(-r.cash * p_margin_rate_annual / 365, 2) else 0 end;
    select coalesce(sum(-h.quantity * h.avg_cost), 0) into v_short
      from public.hosted_competition_holdings h
     where h.participant_id = r.participant_id and h.quantity < 0;
    v_fee := case when v_short > 0 and coalesce(p_borrow_fee_annual, 0) > 0
                  then round(v_short * p_borrow_fee_annual / 365, 2) else 0 end;
    if v_interest > 0 and not exists (select 1 from public.hosted_competition_cash_ledger
        where participant_id = r.participant_id and kind = 'interest' and ref = p_day::text) then
      update public.hosted_competition_accounts set cash = cash - v_interest, updated_at = now()
       where participant_id = r.participant_id;
      insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
      select r.participant_id, p_competition, 'interest', -v_interest, cash, p_day::text
        from public.hosted_competition_accounts where participant_id = r.participant_id;
      v_count := v_count + 1;
    end if;
    if v_fee > 0 and not exists (select 1 from public.hosted_competition_cash_ledger
        where participant_id = r.participant_id and kind = 'borrow_fee' and ref = p_day::text) then
      update public.hosted_competition_accounts set cash = cash - v_fee, updated_at = now()
       where participant_id = r.participant_id;
      insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
      select r.participant_id, p_competition, 'borrow_fee', -v_fee, cash, p_day::text
        from public.hosted_competition_accounts where participant_id = r.participant_id;
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- Approve a participant and open their account, exactly once.
create or replace function public.hosted_competition_open_account(p_participant uuid, p_decided_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.hosted_competition_participants%rowtype;
  v_c public.hosted_competitions%rowtype;
begin
  select * into v_p from public.hosted_competition_participants where id = p_participant for update;
  if not found then raise exception 'no_participant'; end if;
  select * into v_c from public.hosted_competitions where id = v_p.competition_id;
  update public.hosted_competition_participants
     set status = 'approved', decided_by = coalesce(p_decided_by, decided_by),
         decided_at = coalesce(decided_at, now())
   where id = p_participant;
  insert into public.hosted_competition_accounts
    (participant_id, competition_id, user_id, currency, starting_cash, cash)
  values (p_participant, v_c.id, v_p.user_id, v_c.currency, v_c.starting_cash, v_c.starting_cash)
  on conflict (participant_id) do nothing;
  if found then
    insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
    values (p_participant, v_c.id, 'deposit', v_c.starting_cash, v_c.starting_cash, 'opening');
  end if;
  return jsonb_build_object('participant_id', p_participant, 'status', 'approved');
end;
$$;

revoke all on function public.hosted_competition_execute(uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text) from public, anon, authenticated;
revoke all on function public.hosted_competition_fill_open(uuid, numeric, timestamptz, numeric, numeric, date) from public, anon, authenticated;
revoke all on function public.hosted_competition_reset(uuid, text) from public, anon, authenticated;
revoke all on function public.hosted_competition_accrue_daily(uuid, date, numeric, numeric) from public, anon, authenticated;
revoke all on function public.hosted_competition_open_account(uuid, uuid) from public, anon, authenticated;
grant execute on function public.hosted_competition_execute(uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text) to service_role;
grant execute on function public.hosted_competition_fill_open(uuid, numeric, timestamptz, numeric, numeric, date) to service_role;
grant execute on function public.hosted_competition_reset(uuid, text) to service_role;
grant execute on function public.hosted_competition_accrue_daily(uuid, date, numeric, numeric) to service_role;
grant execute on function public.hosted_competition_open_account(uuid, uuid) to service_role;
```
