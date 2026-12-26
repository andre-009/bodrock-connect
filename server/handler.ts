import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import {
  canonicalUrl, initialProfile, initialSettings,
  statuses, type Lead, type Profile, type Settings,
} from '../src/model.ts';
import { vcard } from '../src/vcard.ts';
import { localFile } from './local.ts';
import { leadSchema, profileSchema, settingsSchema } from './schemas.ts';

const demoUser = 'demo@example.test';
const demoPassword = 'Bodrock-Demo-Only';
const maxBody = 2_000_000;
const matchUuid = z.uuid();
const editSchema = z.object({ profile: profileSchema, settings: settingsSchema });
const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(256) });
const leadStatusSchema = z.object({ id: matchUuid, status: z.enum(statuses) });
const socialInterests = (profile: Profile) => [...profile.services.map(service => service.title), 'Other'];

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function validated<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new HttpError(400, 'Check ' + (issue.path.join('.') || 'the submitted fields') + '. ' + issue.message);
}

export type Environment = Partial<Record<string, string>>;
export function createHandler(env: Environment, demoPath?: string) {
  const demo = demoPath ? localFile(demoPath) : null;
  const production = Boolean(env.VERCEL || env.NODE_ENV === 'production') && !demo;
  const cookie = production ? '__Host-bodrock-admin' : 'bodrock-admin';
  const sessions = new Map<string, number>();
  const demoSecret = env.DEMO_RATE_SECRET || randomBytes(32).toString('hex');
  const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.RATE_LIMIT_SECRET &&
    env.RATE_LIMIT_SECRET.length >= 32 && matchUuid.safeParse(env.ADMIN_USER_ID).success);
  const site = new URL(env.PUBLIC_PROFILE_URL || canonicalUrl);
  if (!['https:', ...(production ? [] : ['http:'])].includes(site.protocol) || site.username || site.password ||
      site.pathname !== '/' || site.search || site.hash) throw new Error('Invalid PUBLIC_PROFILE_URL');
  const url = site.href;
  const logo = { profile: initialProfile, settings: initialSettings };

  async function supabase<T>(path: string, init: RequestInit = {}, access?: string): Promise<T> {
    if (!configured) throw new HttpError(503, 'The private service is unavailable.');
    const headers = new Headers(init.headers);
    headers.set('apikey', env.SUPABASE_SERVICE_ROLE_KEY!);
    headers.set('Authorization', 'Bearer ' + (access ?? env.SUPABASE_SERVICE_ROLE_KEY));
    if (init.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(new URL(path, env.SUPABASE_URL), { ...init, headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      if (path.startsWith('/auth/') && [400, 401, 403].includes(response.status)) throw new HttpError(401, 'Sign-in was not accepted.');
      throw new HttpError(503, 'The private service is temporarily unavailable.');
    }
    if (response.status === 204 || response.headers.get('content-length') === '0') return undefined as T;
    const body = await response.text();
    return body ? JSON.parse(body) as T : undefined as T;
  }
  const rest = '/rest/v1/';
  const write = (method: string, data: unknown, prefer?: string): RequestInit => ({
    method, body: JSON.stringify(data), headers: prefer ? { Prefer: prefer } : {},
  });

  async function getSite(): Promise<{ profile: Profile; settings: Settings }> {
    if (demo) return demo.read();
    if (!configured) return logo;
    const rows = await supabase<{ profile: Profile; settings: Settings }[]>(rest + 'bdc_profile?id=eq.true&select=profile,settings');
    if (!rows[0]) return logo;
    return { profile: profileSchema.parse(rows[0].profile), settings: settingsSchema.parse(rows[0].settings) };
  }

  async function rate(req: IncomingMessage, purpose: string, limit: number) {
    const seconds = 600;
    const window = Math.floor(Date.now() / 1000 / seconds);
    const expires = (window + 1) * seconds * 1000;
    const forwarded = req.headers['x-vercel-forwarded-for'];
    const trustedPeer = env.VERCEL && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : undefined;
    const peer = trustedPeer || req.socket.remoteAddress || 'unknown';
    const bucket = createHmac('sha256', demo ? demoSecret : env.RATE_LIMIT_SECRET || '').update(purpose + '|' + window + '|' + peer).digest('hex');
    const allowed = demo ? demo.change(state => {
      for (const key of Object.keys(state.rate)) if (state.rate[key].expires <= Date.now()) delete state.rate[key];
      const hits = (state.rate[bucket]?.hits ?? 0) + 1;
      if (hits > limit) return false;
      state.rate[bucket] = { hits, expires };
      return true;
    }) : await supabase<boolean>(rest + 'rpc/bdc_take', write('POST', {
      p_bucket: bucket, p_expires: new Date(expires).toISOString(), p_limit: limit,
    }));
    if (!allowed) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
  }

  function sameOrigin(req: IncomingMessage) {
    const origin = req.headers.origin;
    const host = req.headers.host;
    const protocol = production || req.headers['x-forwarded-proto'] === 'https' ? 'https://' : 'http://';
    const allowed = [protocol + host];
    if (!production) allowed.push('https://' + host);
    if (env.CODEX_PREVIEW_HOST && !production) allowed.push('https://' + env.CODEX_PREVIEW_HOST);
    if (!origin || !allowed.includes(origin)) throw new HttpError(403, 'This request must come from the app.');
  }

  function sessionToken(req: IncomingMessage) {
    return req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  }

  async function requireAdmin(req: IncomingMessage) {
    const token = sessionToken(req);
    if (!token || token.length > 4096) throw new HttpError(401, 'Sign in to continue.');
    if (demo && (sessions.get(token) || 0) > Date.now()) return;
    if (!demo && configured) {
      const user = await supabase<{ id: string }>('/auth/v1/user', {}, token);
      if (user.id === env.ADMIN_USER_ID) return;
    }
    throw new HttpError(401, 'Sign in to continue.');
  }

  function setSession(res: ServerResponse, token: string, age: number) {
    res.setHeader('Set-Cookie', cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (production ? '; Secure' : ''));
  }

  async function sendNotification(settings: Settings) {
    if (demo || !settings.notify || !settings.inbox || !env.RESEND_API_KEY || !env.NOTIFICATION_FROM) return;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(5000),
        headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: env.NOTIFICATION_FROM, to: [settings.inbox], subject: 'New Bodrock Connect submission',
          text: 'A visitor submitted the connection form. Sign in to review it: ' + new URL('/admin', url).href,
        }),
      });
      if (!response.ok) console.warn('Bodrock notification delivery request failed.');
    } catch { console.warn('Bodrock notification delivery request failed.'); }
  }

  function leadQuery(params: URLSearchParams) {
    const search = (params.get('q') || '').trim().slice(0, 100).replace(/[^\p{L}\p{N} @._+\-]/gu, '');
    const filter = z.enum(statuses).safeParse(params.get('status'));
    return { search, status: filter.success ? filter.data : undefined };
  }
  async function listLeads(params: URLSearchParams, offset: number, limit: number) {
    const { search, status } = leadQuery(params);
    if (demo) return demo.read().leads
      .filter(row => (!status || row.status === status) &&
        [row.name, row.email, row.company, row.interest].some(field => field.toLowerCase().includes(search.toLowerCase())))
      .slice(offset, offset + limit);
    const query = new URLSearchParams({ select: 'id,created_at,name,company,email,phone,interest,consent,status',
      order: 'created_at.desc,id.desc', offset: String(offset), limit: String(limit) });
    if (status) query.set('status', 'eq.' + status);
    if (search) {
      const term = search.replace(/_/g, '\\_');
      query.set('or', '(' + ['name', 'email', 'company', 'interest'].map(field => field + '.ilike.*' + term + '*').join(',') + ')');
    }
    return supabase<Lead[]>(rest + 'bdc_leads?' + query.toString());
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    const requestUrl = new URL(req.url || '/', 'http://app.local');
    const action = requestUrl.searchParams.get('action');
    const method = req.method;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const json = (status: number, value: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(value));
    };
    try {
      if (method === 'GET' && (action === 'profile' || action === 'vcard')) {
        let profile = initialProfile;
        try { ({ profile } = await getSite()); } catch { /* Keep contact saving available during a backend outage. */ }
        if (action === 'profile') return json(200, { profile, url, demo: Boolean(demo) });
        res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="bodrock-contact.vcf"');
        return res.end(vcard(profile, url));
      }
      if (method !== 'GET') sameOrigin(req);
      if (action === 'submit' && method === 'POST') {
        if (!demo && !configured) throw new HttpError(503, 'The connection form is unavailable.');
        await rate(req, 'submit', 5);
        const { profile, settings } = await getSite();
        if (!profile.formEnabled) throw new HttpError(403, 'The connection form is closed.');
        const raw = await requestBody(req) as Partial<{ reference: unknown }> | null;
        if (typeof raw?.reference === 'string' && raw.reference) return json(201, { ok: true });
        const lead = validated(leadSchema, raw);
        if (!socialInterests(profile).includes(lead.interest) || profile.consent !== lead.consentText)
          throw new HttpError(409, 'The form has changed. Reload the page before sending.');
        if (demo && !lead.email.toLowerCase().endsWith('.test')) throw new HttpError(400, 'Demo only. Use a synthetic email ending in .test.');
        const record: Lead = { name: lead.name, company: lead.company, email: lead.email, phone: lead.phone,
          interest: lead.interest, consent: profile.consent, id: randomUUID(), created_at: new Date().toISOString(), status: 'new' };
        if (demo) demo.change(state => { state.leads.unshift(record); });
        else await supabase(rest + 'bdc_leads', write('POST', record));
        await sendNotification(settings);
        return json(201, { ok: true });
      }
      if (action === 'login' && method === 'POST') {
        if (!demo && !configured) throw new HttpError(503, 'Supabase authentication is unconfigured.');
        await rate(req, 'login', 10);
        const { email, password } = validated(loginSchema, await requestBody(req));
        let token: string;
        let age = 3600;
        if (demo) {
          if (email !== demoUser || password !== demoPassword) throw new HttpError(401, 'Sign-in was not accepted.');
          for (const [key, expires] of sessions) if (expires <= Date.now()) sessions.delete(key);
          token = randomBytes(32).toString('base64url');
          sessions.set(token, Date.now() + age * 1000);
        } else {
          const result = await supabase<{ user: { id: string }; access_token: string; expires_in: number }>(
            '/auth/v1/token?grant_type=password', write('POST', { email, password }));
          if (result.user.id !== env.ADMIN_USER_ID) throw new HttpError(401, 'Sign-in was not accepted.');
          token = result.access_token;
          age = Math.min(result.expires_in, age);
        }
        setSession(res, token, age);
        return json(200, { ok: true });
      }
      if (action === 'logout' && method === 'POST') {
        const token = sessionToken(req);
        if (demo && token) sessions.delete(token);
        setSession(res, '', 0);
        return json(200, { ok: true });
      }
      const adminActions = ['admin', 'settings', 'leads', 'status', 'delete', 'csv'];
      if (action && adminActions.includes(action)) {
        await requireAdmin(req);
        if (action === 'admin' && method === 'GET') {
          const { profile, settings } = await getSite();
          return json(200, { profile, settings, demo: Boolean(demo), mailConfigured: Boolean(env.RESEND_API_KEY && env.NOTIFICATION_FROM) && !demo });
        }
        if (action === 'settings' && method === 'PUT') {
          const { profile, settings } = validated(editSchema, await requestBody(req));
          if (settings.notify && (!env.RESEND_API_KEY || !env.NOTIFICATION_FROM || demo))
            throw new HttpError(400, 'Configure a verified sender and Resend credentials before enabling notifications.');
          if (demo) demo.change(state => { state.profile = profile; state.settings = settings; });
          else await supabase(rest + 'bdc_profile?on_conflict=id', write('POST', { id: true, profile, settings }, 'resolution=merge-duplicates'));
          return json(200, { ok: true });
        }
        if (action === 'leads' && method === 'GET') {
          const page = Math.min(10_000, Math.max(0, Number.parseInt(requestUrl.searchParams.get('page') || '0', 10) || 0));
          const rows = await listLeads(requestUrl.searchParams, page * 30, 31);
          return json(200, { leads: rows.slice(0, 30), more: rows.length > 30 });
        }
        if (action === 'status' && method === 'PATCH') {
          const { id, status } = validated(leadStatusSchema, await requestBody(req));
          if (demo) demo.change(state => {
            const lead = state.leads.find(row => row.id === id);
            if (!lead) throw new HttpError(404, 'Connection was not found.');
            lead.status = status;
          });
          else {
            const rows = await supabase<Lead[]>(rest + 'bdc_leads?id=eq.' + id, write('PATCH', { status }, 'return=representation'));
            if (!rows.length) throw new HttpError(404, 'Connection was not found.');
          }
          return json(200, { ok: true });
        }
        if (action === 'delete' && method === 'DELETE') {
          const id = validated(matchUuid, requestUrl.searchParams.get('id'));
          if (demo) demo.change(state => { state.leads = state.leads.filter(row => row.id !== id); });
          else await supabase(rest + 'bdc_leads?id=eq.' + id, { method: 'DELETE' });
          return json(200, { ok: true });
        }
        if (action === 'csv' && method === 'GET') {
          // Bound export runtime and ask for filters when a single export would exceed the cap.
          const rows: Lead[] = [];
          for (let offset = 0; offset <= 5000; offset += 500) {
            const batch = await listLeads(requestUrl.searchParams, offset, 500);
            rows.push(...batch);
            if (rows.length > 5000) throw new HttpError(422, 'Filter connections before exporting more than 5,000 records.');
            if (batch.length < 500) break;
          }
          const keys = ['created_at', 'name', 'company', 'email', 'phone', 'interest', 'consent', 'status'] as const;
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="bodrock-connections.csv"');
          return res.end('\ufeff' + [keys.join(','), ...rows.map(row => keys.map(key => csvCell(row[key])).join(','))].join('\r\n') + '\r\n');
        }
      }
      return json(404, { error: 'Endpoint not found.' });
    } catch (error) {
      if (error instanceof HttpError) return json(error.status, { error: error.message });
      return json(503, { error: 'The service is temporarily unavailable. Try again shortly.' });
    }
  };
}

export function csvCell(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@-]|^[\r\n\t]/u.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

async function requestBody(req: IncomingMessage): Promise<unknown> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Use JSON.');
  if (Number(req.headers['content-length']) > maxBody) throw new HttpError(413, 'The submission is too large.');
  const parsed = (req as IncomingMessage & { body?: unknown }).body;
  if (parsed !== undefined && typeof parsed !== 'string') return parsed;
  let raw = typeof parsed === 'string' ? parsed : '';
  if (parsed === undefined) {
    let length = 0;
    const buffers: Buffer[] = [];
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      length += chunk.length;
      if (length > maxBody) throw new HttpError(413, 'The submission is too large.');
      buffers.push(chunk);
    }
    raw = Buffer.concat(buffers).toString('utf8');
  }
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON.'); }
}
