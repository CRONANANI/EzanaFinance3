import { createServerClient } from '@supabase/ssr';
import { withApiGuard } from '@/lib/api-guard';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { stripe } from '@/lib/services/stripe';
import { PLANS } from '@/config/pricing';
import { TRIAL_DAYS, renewalText, trialEndDate } from '@/lib/billing/renewal-terms';
import { getAdminClient } from '@/lib/supabase';
import { startOrSwitchSubscription } from '@/lib/billing/plan-switch';
import { resolvePriceId } from '@/lib/billing/resolve-price';
import { isTrialSignupAccount } from '@/lib/billing/feature-access';
import { OPEN_PLAN_KEYS } from '@/config/plan-features';
import { logFunnelEvent } from '@/lib/analytics/funnel';
import { getAppOrigin, safeReturnPath, withParam } from '@/lib/billing/app-origin';

/**
 * One Stripe customer per user: the create carries the idempotency key
 * cust:<user id>, so racing checkouts get the same customer. Stripe refuses
 * a reused key with different parameters (e.g. a renamed user within the
 * key's 24 h window); then the existing customer is found by metadata.
 */
async function getOrCreateCustomer(user) {
  const params = {
    email: user.email,
    name: user.user_metadata?.full_name || user.user_metadata?.name || '',
    metadata: { supabase_user_id: user.id },
  };
  try {
    const customer = await stripe.customers.create(params, { idempotencyKey: `cust:${user.id}` });
    return customer.id;
  } catch (e) {
    if (e?.type !== 'StripeIdempotencyError') throw e;
    const found = await stripe.customers.search({
      query: `metadata['supabase_user_id']:'${user.id}'`,
      limit: 1,
    });
    if (found.data?.[0]?.id) return found.data[0].id;
    throw e;
  }
}

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withApiGuard(
  async (request, user) => {
    try {
      if (!stripe) {
        return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
      }

      const { planKey, cancelPath } = await request.json();
      const catalogPlan = planKey ? PLANS[planKey] : null;

      if (!catalogPlan || !catalogPlan.price) {
        return NextResponse.json({ error: 'Invalid plan selected' }, { status: 400 });
      }

      /* Nov 21: the env var first, then a Stripe price whose lookup key is
         the plan key. A plan with neither (the quarterly prices before they
         exist in Stripe) is reported as unavailable, not as an invalid pick,
         so the page can offer the other billing period. */
      const priceId = await resolvePriceId(stripe, planKey);
      if (!priceId) {
        console.error(
          `[checkout] no Stripe price for ${planKey}: set NEXT_PUBLIC_STRIPE_PRICE_* or create a price with lookup key "${planKey}".`,
        );
        return NextResponse.json(
          {
            error:
              catalogPlan.interval === 'quarter'
                ? 'Quarterly billing is not available yet. You can start the same free trial with yearly billing.'
                : 'This plan is not available right now. Please try again later.',
            code: 'price_unavailable',
          },
          { status: 409 },
        );
      }
      const plan = { ...catalogPlan, priceId };

      const cookieStore = await cookies();
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
          cookies: {
            getAll() {
              return cookieStore.getAll();
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value, options }) => {
                try {
                  cookieStore.set(name, value, options);
                } catch {
                  // ignore
                }
              });
            },
          },
        },
      );

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json({ error: 'You must be signed in to subscribe' }, { status: 401 });
      }

      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('stripe_customer_id, subscription_status, subscription_id')
        .eq('id', user.id)
        .maybeSingle();

      if (profileErr) {
        /* Fail closed: without the profile we can't tell whether the user
           already has a live subscription, and guessing "no" would open a
           second, double-billing Checkout. */
        console.error('create-checkout-session profile fetch:', profileErr.message);
        return NextResponse.json(
          { error: 'Could not start checkout. Please try again.' },
          { status: 500 },
        );
      }

      const hasExistingSubscription =
        profile?.subscription_status === 'active' || profile?.subscription_status === 'trialing';

      /* Nov 21: Starter and Family are waitlist-only. An account made by the
         Advanced trial signup (not admitted from the waitlist) may only buy
         Advanced; a subscriber switching plans, and accounts admitted through
         an invite or from before the waitlist, keep the full catalog. */
      if (!OPEN_PLAN_KEYS.has(planKey) && !hasExistingSubscription && isTrialSignupAccount(user)) {
        return NextResponse.json(
          {
            error: `${catalogPlan.name} is opening by waitlist. Advanced is available now with a 30-day free trial.`,
            code: 'waitlist_only',
          },
          { status: 403 },
        );
      }

      let customerId = profile?.stripe_customer_id;

      if (!customerId) {
        customerId = await getOrCreateCustomer(user);
        /* Saved with the service role, and checked: a lost customer id
           would make the next checkout create a second customer. */
        const { error: saveErr } = await getAdminClient()
          .from('profiles')
          .update({ stripe_customer_id: customerId, updated_at: new Date().toISOString() })
          .eq('id', user.id);
        if (saveErr) {
          console.error('Failed to save stripe_customer_id:', saveErr);
          return NextResponse.json(
            { error: 'Could not start checkout. Please try again.' },
            { status: 500 },
          );
        }
      }

      const origin = getAppOrigin(request);

      const safeCancel = safeReturnPath(cancelPath, '/onboarding');

      /* The renewal terms shown beside the button, repeated above Stripe's
         subscribe button, plus a required Terms of Service checkbox when
         enabled (needs the Terms URL set in Stripe, Settings, Public details).
         The date is in UTC here: the server does not know the visitor's time
         zone (the page beside the button shows it in their own). */
      /* One free trial per customer: an account whose earlier subscription
         ended (status canceled) subscribes without a new trial. */
      const hadSubscription = profile?.subscription_status === 'canceled';
      const trial = !hasExistingSubscription && !hadSubscription;
      const renewal = renewalText(plan, {
        trial,
        endDate: trial ? `${trialEndDate(new Date(), 'UTC')} (UTC)` : undefined,
      });

      /** All catalog plans use recurring Stripe Prices (monthly or yearly) in subscription mode. */
      const checkoutParams = () => ({
        customer: customerId,
        line_items: [{ price: plan.priceId, quantity: 1 }],
        mode: 'subscription',
        /* Nov 21: a new Advanced trial lands on the goal picker (AdvancedWelcome). */
        success_url: `${origin}/home?checkout=success${
          OPEN_PLAN_KEYS.has(planKey) && trial ? '&welcome=advanced' : ''
        }`,
        cancel_url: `${origin}${withParam(safeCancel, 'canceled', 'true')}`,
        payment_method_collection: 'always',
        custom_text: { submit: { message: renewal.slice(0, 1200) } },
        /* Stripe rejects the session if no Terms URL is set in its dashboard,
           so this switches on only once STRIPE_TERMS_CONSENT=true is set. */
        ...(process.env.STRIPE_TERMS_CONSENT === 'true'
          ? { consent_collection: { terms_of_service: 'required' } }
          : {}),
        subscription_data: {
          metadata: {
            supabase_user_id: user.id,
            plan_key: planKey,
          },
          ...(trial ? { trial_period_days: TRIAL_DAYS } : {}),
        },
        metadata: {
          supabase_user_id: user.id,
          plan_key: planKey,
        },
      });

      /* A live subscription is switched in place (QA RET-3): a second
         Checkout would create a second subscription and both would bill.
         Only a user with no live subscription goes to Checkout, where a
         double click within the same minute returns the same session. */
      const { status, body } = await startOrSwitchSubscription({
        stripe,
        subscriptionId: profile?.subscription_id || null,
        planKey,
        priceId: plan.priceId,
        origin,
        checkoutParams,
        checkoutIdempotencyKey: `cs:${user.id}:${plan.priceId}:${Math.floor(Date.now() / 60_000)}`,
      });
      if (body?.url && !body?.switched && !body?.alreadySubscribed) {
        await logFunnelEvent(
          getAdminClient(),
          'checkout_started',
          {
            plan: OPEN_PLAN_KEYS.has(planKey) ? 'advanced' : null,
            billing:
              catalogPlan.interval === 'year'
                ? 'yearly'
                : catalogPlan.interval === 'quarter'
                  ? 'quarterly'
                  : null,
          },
          { userId: user.id },
        );
      }
      return NextResponse.json(body, { status });
    } catch (error) {
      console.error('Stripe checkout session error:', {
        message: error?.message,
        type: error?.type,
        code: error?.code,
        statusCode: error?.statusCode,
      });

      if (error?.type === 'StripeAuthenticationError') {
        return NextResponse.json(
          { error: 'Billing authentication failed. Please contact support.' },
          { status: 503 },
        );
      }
      if (error?.type === 'StripeInvalidRequestError') {
        return NextResponse.json(
          { error: error.message || 'Invalid checkout request.' },
          { status: 400 },
        );
      }

      return NextResponse.json(
        { error: error?.message || 'Failed to create checkout session' },
        { status: 500 },
      );
    }
  },
  { requireAuth: true },
);
