/**
 * What a participant reads when registration does not go through: one entry per
 * answer of hosted_competition_register(). Each has a next step. Pure.
 *
 * action: 'retry' | 'contact' | 'switch' | 'signin' | 'verify' | 'wait' | 'browse' | null
 */
export const ENTRY = Object.freeze({
  not_found: {
    title: 'This competition could not be found',
    text: 'The link may be incomplete. Open it again from the message you received, or ask the host to resend it.',
    action: 'browse',
  },
  invite_invalid: {
    title: 'This invitation link is not valid',
    text: 'The link may have been cut off or replaced by a newer one. Ask the host for a new invitation.',
    action: 'contact',
  },
  invite_expired: {
    title: 'This invitation has expired',
    text: 'Ask the host for a new invitation. It takes them a moment to send one.',
    action: 'contact',
  },
  invite_revoked: {
    title: 'This invitation is no longer active',
    text: 'The host turned this link off or replaced it. Ask them for a new invitation.',
    action: 'contact',
  },
  invite_used: {
    title: 'This invitation has already been used',
    text: 'If you were the one who used it, sign in to open the competition. Otherwise ask the host for your own invitation.',
    action: 'signin',
  },
  invite_wrong_recipient: {
    title: 'This invitation was sent to a different email address',
    text: 'Personal invitations work only for the address they were sent to. Use that address, or ask the host to invite this one.',
    action: 'switch',
  },
  invite_required: {
    title: 'This competition is by invitation',
    text: 'You need a private invitation link from the host to join.',
    action: 'contact',
  },
  password: {
    title: 'That password is not right',
    text: 'Check the competition password the host shared with you and try again.',
    action: 'retry',
  },
  full: {
    title: 'This competition is full',
    text: 'Every place is taken. The host can raise the limit, so it is worth letting them know you want to join.',
    action: 'contact',
  },
  not_open: {
    title: 'Registration has not opened yet',
    text: 'Come back when registration opens. Your invitation will still work.',
    action: 'wait',
  },
  closed: {
    title: 'Registration is closed',
    text: 'The host is no longer accepting new participants. They can reopen registration if they choose to.',
    action: 'contact',
  },
  over: {
    title: 'This competition has ended',
    text: 'It is no longer possible to join. See which competitions are open now.',
    action: 'browse',
  },
  cancelled: {
    title: 'The host cancelled this competition',
    text: 'Nobody can join or trade in it any more.',
    action: 'browse',
  },
  verify_email: {
    title: 'Confirm your email to finish',
    text: 'We sent a six-digit code to your address. Your registration is saved, so you can finish it here or on another device.',
    action: 'verify',
  },
  rules: {
    title: 'Accept the competition rules to join',
    text: 'Tick the box to say you have read them.',
    action: 'retry',
  },
  name: {
    title: 'Choose a leaderboard name',
    text: 'Use 2 to 30 characters.',
    action: 'retry',
  },
  name_taken: {
    title: 'That leaderboard name is taken',
    text: 'Another participant already uses it in this competition. Choose a different one.',
    action: 'retry',
  },
  pending: {
    title: 'Your request is with the host',
    text: 'You will get an email as soon as they decide. There is nothing else to do for now.',
    action: 'wait',
  },
  rejected: {
    title: 'The host declined this request',
    text: 'If you think this is a mistake, contact the host. They can still let you in.',
    action: 'contact',
  },
  removed: {
    title: 'You are no longer in this competition',
    text: 'The host removed this entry. Contact them if you have a question about it.',
    action: 'contact',
  },
  withdrawn: {
    title: 'You left this competition',
    text: 'The host can restore your entry, with your portfolio as it was.',
    action: 'contact',
  },
  disqualified: {
    title: 'This entry was disqualified',
    text: 'Contact the host if you have a question about the decision.',
    action: 'contact',
  },
  exists: {
    title: 'You already have an Ezana account',
    text: 'Sign in with your password to continue. Your registration for this competition is kept.',
    action: 'signin',
  },
  provisioning: {
    title: 'Your account is ready, but joining did not finish',
    text: 'Nothing is lost. Try again in a moment.',
    action: 'retry',
  },
  unavailable: {
    title: 'Something went wrong on our side',
    text: 'Nothing is lost. Try again in a moment.',
    action: 'retry',
  },
});

const STATUS = {
  not_found: 404,
  password: 403,
  invite_invalid: 403,
  invite_expired: 403,
  invite_revoked: 403,
  invite_used: 403,
  invite_wrong_recipient: 403,
  invite_required: 403,
  verify_email: 403,
  rejected: 403,
  removed: 403,
  withdrawn: 403,
  disqualified: 403,
  rules: 422,
  name: 422,
  name_taken: 422,
  provisioning: 503,
  unavailable: 503,
};
const FIELD = {
  rules: 'acknowledgeRules',
  name: 'displayName',
  name_taken: 'displayName',
  password: 'gamePassword',
};

/** The answer a route sends for a refused registration. */
export function entryRefusal(code) {
  const e = ENTRY[code] || ENTRY.unavailable;
  return {
    status: STATUS[code] || 409,
    body: {
      error: e.title,
      detail: e.text,
      code,
      action: e.action,
      ...(FIELD[code] ? { fields: { [FIELD[code]]: e.title } } : {}),
    },
  };
}
