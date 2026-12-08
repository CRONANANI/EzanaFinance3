/**
 * Waitlist referrals (Dec 8 2026). Server only.
 *
 * Everyone who joins the waitlist gets a share code at once (waitlist.referral_code),
 * no account needed. A joiner who enters a code is linked to its owner
 * (waitlist.referred_by_code), and the owner is emailed each time someone joins the
 * waitlist with it. The reward, a year of Personal Advanced, is earned only when 5 of
 * the people who used the code are off the waitlist and have joined Ezana
 * (waitlist.joined_at), recorded once in waitlist.referral_reward_earned_at.
 *
 * Every function tolerates the columns not existing yet (migration
 * 20261208100000_waitlist_referrals.sql): it then does nothing and never throws, so
 * joining the waitlist keeps working.
 */
import { randomInt } from 'node:crypto';
import { Resend } from 'resend';
import { escapeHtml } from '@/lib/sanitize';
import { emailFooterHtml } from '@/lib/email/footer';
import { senderAddress } from '@/lib/waitlist/invite';
import { notifyOwner } from '@/lib/notify/owner-push';
import {
  REFERRAL_ALPHABET,
  REFERRAL_CODE_LENGTH,
  REFERRAL_THRESHOLD,
  REFERRER_REWARD,
  isSamePerson,
  isValidCodeFormat,
  maskEmail,
  normalizeCode,
  shareUrl,
} from '@/lib/referrals';

const MISSING = new Set(['42703', 'PGRST204', '42P01']);
const isMissing = (error) => Boolean(error && (MISSING.has(error.code) || /referral_code|referred_by_code|referral_reward/.test(error.message || '')));

export function newWaitlistCode() {
  let s = '';
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i += 1) s += REFERRAL_ALPHABET[randomInt(REFERRAL_ALPHABET.length)];
  return s;
}

/**
 * The waitlist entry that owns `code`, unless it is the joiner themselves (same email
 * identity, so Gmail dots and +aliases do not count as a new person). Null otherwise.
 */
export async function findWaitlistReferrer(db, code, joinerEmail) {
  const c = normalizeCode(code || '');
  if (!isValidCodeFormat(c)) return null;
  const { data, error } = await db.from('waitlist').select('id, email, full_name, referral_code, joined_user_id').eq('referral_code', c).maybeSingle();
  if (error || !data) return null;
  if (isSamePerson(data.email, joinerEmail)) return null;
  return data;
}

/** How many people joined the waitlist with `code`, and how many have joined Ezana. */
export async function referralProgress(db, code) {
  const { data, error } = await db.from('waitlist').select('joined_at').eq('referred_by_code', code);
  if (error) return { onWaitlist: 0, joinedEzana: 0 };
  return { onWaitlist: data.length, joinedEzana: data.filter((r) => r.joined_at).length };
}

/**
 * Give a new waitlist row its own code and link it to its referrer. Called right after
 * the insert; retries a code collision. Returns the code, or null when the columns are
 * not there yet.
 */
export async function assignWaitlistCodes(db, rowId, { referredByCode } = {}) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newWaitlistCode();
    const { error } = await db
      .from('waitlist')
      .update({ referral_code: code, ...(referredByCode ? { referred_by_code: referredByCode } : {}) })
      .eq('id', rowId)
      .is('referral_code', null);
    if (!error) return code;
    if (isMissing(error)) return null;
    if (error.code !== '23505') {
      console.error('[waitlist-referrals] code assign failed:', error.message);
      return null;
    }
  }
  return null;
}

function send(to, subject, html) {
  if (!process.env.RESEND_API_KEY) return Promise.resolve();
  // email-category: transactional (about the recipient's own referral code and its progress)
  return new Resend(process.env.RESEND_API_KEY).emails
    .send({ from: senderAddress(), to, subject, html })
    .catch((e) => console.error('[waitlist-referrals] email failed:', e?.message || e));
}

function shell(title, paragraphs, code) {
  const box = code
    ? `<div style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:20px 0;text-align:center;">
        <p style="color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px;">Your code</p>
        <p style="color:#111827;font-size:26px;font-weight:800;letter-spacing:0.12em;margin:0;font-family:ui-monospace,Menlo,monospace;">${escapeHtml(code)}</p>
        <p style="margin:10px 0 0;"><a href="${escapeHtml(shareUrl(code))}" style="color:#047857;">${escapeHtml(shareUrl(code))}</a></p>
      </div>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:40px 20px;">
    <p style="color:#047857;font-size:20px;font-weight:700;margin:0 0 28px;text-align:center;">Ezana Finance</p>
    <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:32px;">
      <h1 style="color:#111827;font-size:21px;margin:0 0 14px;">${escapeHtml(title)}</h1>
      ${box}
      ${paragraphs.map((p) => `<p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 12px;">${p}</p>`).join('')}
    </div>
    <p style="color:#6b7280;font-size:12px;text-align:center;margin:28px 0 0;">You received this email because you joined the Ezana Finance waitlist.</p>
    ${emailFooterHtml()}
  </div>
</body></html>`;
}

export const REWARD_RULE = `You get ${REFERRER_REWARD.months === 12 ? 'a year' : `${REFERRER_REWARD.months} months`} of ${REFERRER_REWARD.planName} free once ${REFERRAL_THRESHOLD} of the people you invited are off the waitlist and have joined Ezana.`;

/** The HTML block the waitlist confirmation email adds for the joiner's own code. */
export function codeEmailBlock(code) {
  if (!code) return '';
  return `
    <div style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:20px 0 0;text-align:center;">
      <p style="color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px;">Your share code</p>
      <p style="color:#111827;font-size:26px;font-weight:800;letter-spacing:0.12em;margin:0;font-family:ui-monospace,Menlo,monospace;">${escapeHtml(code)}</p>
      <p style="margin:10px 0 0;"><a href="${escapeHtml(shareUrl(code))}" style="color:#047857;">${escapeHtml(shareUrl(code))}</a></p>
      <p style="color:#374151;font-size:14px;line-height:1.6;margin:12px 0 0;">Share it. We email you each time someone joins the waitlist with it. ${escapeHtml(REWARD_RULE)}</p>
    </div>`;
}

/** Someone joined the waitlist with the referrer's code: tell the referrer. */
export async function notifyReferrerOfWaitlistJoin(db, referrer, joinerEmail) {
  const { onWaitlist, joinedEzana } = await referralProgress(db, referrer.referral_code);
  const first = escapeHtml((referrer.full_name || '').split(' ')[0] || 'there');
  await send(referrer.email, 'Someone joined the Ezana waitlist with your code', shell(`Nice work, ${first}.`, [
    `${escapeHtml(maskEmail(joinerEmail))} just joined the Ezana waitlist with your code.`,
    `<strong>${onWaitlist}</strong> ${onWaitlist === 1 ? 'person has' : 'people have'} joined the waitlist with it so far, and <strong>${Math.min(joinedEzana, REFERRAL_THRESHOLD)} of ${REFERRAL_THRESHOLD}</strong> ${joinedEzana === 1 ? 'is' : 'are'} off the waitlist and on Ezana.`,
    escapeHtml(REWARD_RULE),
  ], referrer.referral_code));
}

/**
 * A waitlist entry just joined Ezana (accept-invite or OAuth completion). If it came in
 * on someone's code, update that referrer and, at the 5th joined referee, record the
 * reward once and tell them and the founder. Idempotent; never throws.
 */
export async function creditWaitlistJoin(db, waitlistId) {
  try {
    const { data: row, error } = await db.from('waitlist').select('email, referred_by_code').eq('id', waitlistId).maybeSingle();
    if (error || !row?.referred_by_code) return;
    const referrer = await findWaitlistReferrer(db, row.referred_by_code, row.email);
    if (!referrer) return;
    const { joinedEzana } = await referralProgress(db, referrer.referral_code);
    const first = escapeHtml((referrer.full_name || '').split(' ')[0] || 'there');

    if (joinedEzana < REFERRAL_THRESHOLD) {
      await send(referrer.email, `${joinedEzana} of ${REFERRAL_THRESHOLD}: someone you invited joined Ezana`, shell(`${joinedEzana} of ${REFERRAL_THRESHOLD}, ${first}.`, [
        `${escapeHtml(maskEmail(row.email))}, who joined the waitlist with your code, is off the waitlist and on Ezana.`,
        escapeHtml(REWARD_RULE),
      ]));
      return;
    }

    /* Record the reward once: only the update that flips NULL wins. */
    const { data: won } = await db
      .from('waitlist')
      .update({ referral_reward_earned_at: new Date().toISOString() })
      .eq('id', referrer.id)
      .is('referral_reward_earned_at', null)
      .select('id');
    if (!won?.length) return;

    await send(referrer.email, `You earned a year of ${REFERRER_REWARD.planName} on Ezana`, shell(`You did it, ${first}.`, [
      `${REFERRAL_THRESHOLD} people you invited are off the waitlist and on Ezana. You have earned ${REFERRER_REWARD.months} months of ${escapeHtml(REFERRER_REWARD.planName)}, free.`,
      referrer.joined_user_id
        ? 'We are adding it to your account and will email you when it is active.'
        : 'It will be added to your account when you join Ezana from your waitlist invite.',
    ]));
    await notifyOwner({
      title: 'Referral reward earned',
      message: `${referrer.email} reached ${REFERRAL_THRESHOLD} joined referrals: apply ${REFERRER_REWARD.months} months of ${REFERRER_REWARD.planName}.`,
      tags: ['gift'],
    }).catch(() => {});
  } catch (e) {
    console.error('[waitlist-referrals] credit failed:', e?.message || e);
  }
}
