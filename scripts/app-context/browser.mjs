/* One browser for the sign-in and security tests: a cookie jar that goes through the real
   middleware, then the real handler. Used after the stand-in and the loader are ready. */
import { NextRequest } from 'next/server.js';
import { tokenFor } from './supabase-stub.mjs';
import * as core from '../../src/lib/app-context/core.js';

export async function browserClass() {
  const { middleware } = await import('../../src/middleware.js');
  const { POST: postContext } = await import('../../src/app/api/app-context/route.js');
  /** One browser: a cookie jar that goes through the middleware, then the handler. */
  return class Browser {
    jar = new Map();
    constructor(user, session) {
      if (user) this.signIn(user, session);
    }
    signIn(user, session = `s-${user.key}-${crypto.randomUUID()}`, aal, amr) {
      this.user = user;
      this.session = session;
      const value = {
        access_token: tokenFor(user, session, aal, amr),
        refresh_token: 'r',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: 4102444800,
        user: { id: user.id, email: user.email, factors: user.factors || [] },
      };
      this.jar.set(
        'sb-127-auth-token',
        `base64-${Buffer.from(JSON.stringify(value)).toString('base64url')}`,
      );
    }
    request(url, { method = 'GET', body, headers = {} } = {}) {
      return new NextRequest(new URL(url, 'https://ezana.world'), {
        method,
        headers: {
          cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '),
          'x-forwarded-for': '203.0.113.9',
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    }
    keep(res) {
      for (const c of res.cookies.getAll()) {
        if (c.maxAge === 0 || !c.value) this.jar.delete(c.name);
        else this.jar.set(c.name, c.value);
      }
    }
    /** What the page would be rendered with. */
    async page(url, opts) {
      const res = await middleware(this.request(url, opts));
      this.keep(res);
      const loc = res.headers.get('location');
      return {
        context: res.headers.get(`x-middleware-request-${core.CONTEXT_HEADER}`),
        to: loc ? new URL(loc).pathname + new URL(loc).search : null,
      };
    }
    /** Follows redirects like a browser does. */
    async open(url) {
      let at = url;
      for (let i = 0; i < 6; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        const p = await this.page(at);
        if (!p.to) return { at, context: p.context };
        at = p.to;
      }
      throw new Error(`redirect loop at ${at}`);
    }
    async call(handler, url, opts = {}) {
      const pre = await middleware(this.request(url, opts));
      /* As Next.js decides it: x-middleware-next runs the route, whatever the status says. */
      if (!pre.headers.has('x-middleware-next'))
        return { status: pre.status, data: await pre.json() };
      const verified = pre.headers.get(`x-middleware-request-${core.CONTEXT_HEADER}`);
      const headers = { ...(opts.headers || {}) };
      delete headers[core.CONTEXT_HEADER];
      const request = this.request(url, {
        ...opts,
        headers: {
          ...headers,
          ...(verified ? { [core.CONTEXT_HEADER]: verified } : {}),
          ...(pre.headers.get('x-middleware-request-x-ezana-account-ok')
            ? { 'x-ezana-account-ok': pre.headers.get('x-middleware-request-x-ezana-account-ok') }
            : {}),
          'x-request-id': pre.headers.get('x-middleware-request-x-request-id'),
        },
      });
      globalThis.__request = request;
      const res = await handler(request, { params: opts.params || {} });
      if (res.cookies) this.keep(res);
      return { status: res.status, data: await res.json().catch(() => null) };
    }
    choose(context, organizationId) {
      return this.call(postContext, '/api/app-context', {
        method: 'POST',
        body: { context, ...(organizationId ? { organizationId } : {}) },
      });
    }
    /** A sign-in door: a new session, then the door's choice. */
    async door(variant, user = this.user) {
      this.signIn(user);
      const r = await this.choose(core.contextForDoor(variant));
      return r.status === 200 ? this.open('/home') : { refused: r.status, code: r.data?.code };
    }
  };
}
