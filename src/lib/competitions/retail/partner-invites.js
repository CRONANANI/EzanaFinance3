/**
 * Private partner invite links (e.g. for a competition host Ezana already
 * knows). An admin creates one; the invitee opens it and sets only a login.
 * Server only.
 *
 * Safety:
 * - Only the SHA-256 of the token is stored; the raw link is shown or emailed
 *   once.
 * - Redemption claims the invite atomically (claim_partner_invite): of any
 *   number of simultaneous redemptions exactly one wins. A redemption that
 *   fails before finishing releases the claim, so the link can be retried.
 * - Idempotent: if the account was already created by this invite (a retry
 *   after a failure), the grant is re-run instead of creating a second account.
 * - An existing Ezana account is upgraded only when its owner is signed in
 *   as that account while redeeming. Nobody gets admin rights; the grant is
 *   partner status plus the hosting permission the invite carries.
 * - Email ownership: a new account is created with profiles.email_verified left
 *   false, because a link can be copied by hand and proves nothing. Its first page
 *   is the ordinary address check (/auth/verify-email: a code to that inbox), as
 *   for a council invite. An existing account keeps the state it has.
 */
import { liftScope } from './scope-upgrade.js';
import { randomInt } from 'node:crypto';
import { validatePassword } from '@/lib/auth/password-rules';
import { findAuthUserIdByEmail, grantPartnerAccess } from '@/lib/partner-admin';
import { escapeHtml } from '@/lib/sanitize';
import { senderAddress } from '@/lib/waitlist/invite';
import { isMissingSchema } from './access.js';
import { hashToken, looksLikeToken, newToken, partnerInviteUrl } from './secrets.js';

export const PARTNER_INVITE_TTL_DAYS = 14;
const DEAD = {
  status: 404,
  body: { ok: false, error: 'This invite link is invalid or has expired.' },
};
const clean = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : '';

export async function createPartnerInvite(db, adminUser, body = {}, now = new Date()) {
  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  const fullName = clean(body.fullName, 120);
  const fields = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Enter a valid email.';
  if (fullName.length < 2) fields.fullName = "Enter the partner's name.";
  if (Object.keys(fields).length)
    return { status: 422, body: { ok: false, error: 'Check the highlighted fields.', fields } };
  const { token, hash } = newToken();
  const { data, error } = await db
    .from('partner_invites')
    .insert({
      email,
      full_name: fullName,
      note: clean(body.note, 1000) || null,
      partner_type: clean(body.partnerType, 40) || null,
      can_host: body.canHost !== false,
      token_hash: hash,
      expires_at: new Date(now.getTime() + PARTNER_INVITE_TTL_DAYS * 86400000).toISOString(),
      created_by: adminUser.id,
    })
    .select('id, email, full_name, can_host, partner_type, expires_at, created_at')
    .single();
  if (error) {
    if (isMissingSchema(error))
      return {
        status: 503,
        body: { ok: false, error: 'Run the hosted competitions migration first.' },
      };
    throw new Error(`partner invite: ${error.message}`);
  }
  const url = partnerInviteUrl(token);
  let emailed = false;
  if (body.sendEmail === true && process.env.RESEND_API_KEY) {
    try {
      const { Resend } = await import('resend');
      // email-category: transactional (an invite an admin sent to this person)
      const { error: sendErr } = await new Resend(process.env.RESEND_API_KEY).emails.send({
        from: senderAddress(),
        to: email,
        subject: 'Your Ezana partner account',
        html: partnerInviteEmail(fullName, url, data.note),
      });
      emailed = !sendErr;
      if (sendErr) console.error('[partner-invites] email failed:', sendErr.message);
    } catch (err) {
      console.error('[partner-invites] email failed:', err?.message || err);
    }
  }
  return { status: 201, body: { ok: true, invite: data, url, emailed } };
}

export async function listPartnerInvites(db) {
  const { data, error } = await db
    .from('partner_invites')
    .select(
      'id, email, full_name, can_host, partner_type, expires_at, used_at, used_by, revoked_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    if (isMissingSchema(error))
      return { status: 200, body: { ok: true, invites: [], enabled: false } };
    throw new Error(`list partner invites: ${error.message}`);
  }
  return { status: 200, body: { ok: true, invites: data || [], enabled: true } };
}

export async function revokePartnerInvite(db, id, now = new Date()) {
  const { data } = await db
    .from('partner_invites')
    .update({ revoked_at: now.toISOString() })
    .eq('id', id)
    .is('used_by', null)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();
  if (!data) return { status: 404, body: { ok: false, error: 'No open invite with that id.' } };
  return { status: 200, body: { ok: true } };
}

/** What the redemption page may show: name and email, for a live invite only. */
export async function previewPartnerInvite(db, token) {
  if (!looksLikeToken(token)) return DEAD;
  const { data, error } = await db
    .from('partner_invites')
    .select('id, full_name, email, note, used_at, used_by, revoked_at, expires_at')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (error && isMissingSchema(error)) return DEAD;
  if (!data) return DEAD;
  /* This person holds the real link, so they may know why it does not work. */
  const why = data.used_by
    ? 'used'
    : data.revoked_at
      ? 'revoked'
      : Date.parse(data.expires_at) < Date.now()
        ? 'expired'
        : data.used_at
          ? 'busy'
          : null;
  if (why) return { status: 410, body: { ...DEAD.body, reason: why } };
  /* An existing account (not one this invite created on an earlier, failed try) is
     upgraded only while signed in as it, so the page offers sign-in, not a password.
     Only the holder of this email's invite learns that the account exists. */
  let accountExists = false;
  const existing = await findAuthUserIdByEmail(db, data.email);
  if (existing.id) {
    const { data: u } = await db.auth.admin.getUserById(existing.id);
    accountExists = u?.user?.user_metadata?.partner_invite_id !== data.id;
  }
  return {
    status: 200,
    body: { ok: true, fullName: data.full_name, email: data.email, note: data.note, accountExists },
  };
}

async function uniqueUsername(db, fullName) {
  const base =
    String(fullName || 'partner')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 20) || 'partner';
  for (let i = 0; i < 8; i += 1) {
    const candidate = i === 0 ? base : `${base}${randomInt(100, 1000)}`;
    const [{ data: a }, { data: b }] = await Promise.all([
      db.from('profiles').select('id').eq('username', candidate).limit(1),
      db.from('partners').select('id').eq('username', candidate).limit(1),
    ]);
    if (!a?.length && !b?.length) return candidate;
  }
  return `${base}${Date.now().toString(36)}`;
}

/**
 * Redeem a partner invite.
 * @param body { token, password, ageConfirmed, termsAccepted }
 * @param signedInUser the verified session user, if any (for upgrading an existing account)
 */
export async function redeemPartnerInvite(db, body = {}, signedInUser = null) {
  const token = String(body.token || '');
  if (!looksLikeToken(token)) return DEAD;
  if (body.ageConfirmed !== true) {
    return {
      status: 400,
      body: { ok: false, field: 'ageConfirmed', error: 'You must be 18 or older to use Ezana.' },
    };
  }
  if (body.termsAccepted !== true) {
    return {
      status: 400,
      body: { ok: false, field: 'termsAccepted', error: 'Accept the partner terms to continue.' },
    };
  }

  const hash = hashToken(token);
  /* Peek first so a retry by the account this invite created is recognised. */
  const { data: peek } = await db
    .from('partner_invites')
    .select('*')
    .eq('token_hash', hash)
    .maybeSingle();
  if (!peek || peek.revoked_at || Date.parse(peek.expires_at) < Date.now()) return DEAD;
  if (peek.used_by) return DEAD;

  const existing = await findAuthUserIdByEmail(db, peek.email);
  if (existing.error) throw new Error(`user lookup: ${existing.error}`);
  let createdByThisInvite = false;
  if (existing.id) {
    const { data: u } = await db.auth.admin.getUserById(existing.id);
    createdByThisInvite = u?.user?.user_metadata?.partner_invite_id === peek.id;
    if (!createdByThisInvite && signedInUser?.id !== existing.id) {
      return {
        status: 409,
        body: {
          ok: false,
          code: 'exists',
          error:
            'An Ezana account already uses this email. Sign in to it, then open the link again.',
        },
      };
    }
  } else {
    const pwErrors = validatePassword(String(body.password || ''));
    if (pwErrors.length) {
      return {
        status: 400,
        body: {
          ok: false,
          field: 'password',
          error: `Password must contain: ${pwErrors.join(', ')}`,
        },
      };
    }
  }

  /* Exactly one redemption gets past this line. A retry by the account the
     invite created already holds the claim (used_at set, used_by empty). */
  let invite = null;
  const { data: claimed, error: claimErr } = await db.rpc('claim_partner_invite', {
    p_token_hash: hash,
  });
  if (claimErr) throw new Error(`claim invite: ${claimErr.message}`);
  invite = Array.isArray(claimed) ? claimed[0] : claimed;
  if (!invite && createdByThisInvite) invite = peek;
  if (!invite) return DEAD;

  const release = () => db.rpc('release_partner_invite', { p_id: invite.id });
  let userId = existing.id;
  try {
    if (!userId) {
      const parts = invite.full_name.split(/\s+/);
      const { data: created, error: createErr } = await db.auth.admin.createUser({
        email: invite.email,
        password: String(body.password),
        email_confirm: true,
        user_metadata: {
          full_name: invite.full_name,
          first_name: parts[0] || invite.full_name,
          last_name: parts.slice(1).join(' '),
          age_confirmed: true,
          age_confirmed_at: new Date().toISOString(),
          partner_invite_id: invite.id,
        },
      });
      if (createErr || !created?.user)
        throw new Error(`createUser: ${createErr?.message || 'no user'}`);
      userId = created.user.id;
    }
    const username = await uniqueUsername(db, invite.full_name);
    const grant = await grantPartnerAccess(db, {
      userId,
      partnerType: invite.partner_type || null,
      displayName: invite.full_name,
      username,
      markApproved: true,
      canHost: invite.can_host,
      profileUpdates: { investor_questionnaire_completed: true },
    });
    if (grant.error) throw new Error(grant.error);
    /* A competition-only account becomes a full account. */
    const { data: u } = await db.auth.admin.getUserById(userId);
    if (u?.user?.app_metadata?.access_scope) await liftScope(db, userId);
    const { error: usedErr } = await db
      .from('partner_invites')
      .update({ used_by: userId, used_at: new Date().toISOString() })
      .eq('id', invite.id);
    if (usedErr) throw new Error(`mark used: ${usedErr.message}`);
  } catch (err) {
    console.error('[partner-invites] redeem failed:', invite.id, err?.message || err);
    if (!createdByThisInvite) await release();
    return {
      status: 500,
      body: {
        ok: false,
        error: 'Could not finish setting up the account. Open the link again to retry.',
      },
    };
  }
  return { status: 200, body: { ok: true, email: invite.email, existing: Boolean(existing.id) } };
}

function partnerInviteEmail(fullName, url, note) {
  const name = escapeHtml(String(fullName || '').split(/\s+/)[0] || 'there');
  const href = escapeHtml(url);
  const noteHtml = note
    ? `<p style="font-size:15px;line-height:1.6;margin:0 0 20px;">${escapeHtml(note)}</p>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:32px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;">
    <p style="font-size:20px;font-weight:700;margin:0 0 24px;">Ezana Finance</p>
    <h1 style="font-size:22px;margin:0 0 14px;">Your partner account is ready, ${name}.</h1>
    ${noteHtml}
    <p style="font-size:15px;line-height:1.6;margin:0 0 24px;">Use the link below to set your password. We then email you a code to confirm this address. The link works once and expires in ${PARTNER_INVITE_TTL_DAYS} days.</p>
    <p style="margin:0 0 24px;"><a href="${href}" style="font-weight:600;font-size:15px;">Set up your partner account</a></p>
  </div>
</body></html>`;
}
