import { z } from 'zod';
import { bundledHeadshot } from '../src/model.ts';

const line = (max: number) => z.string().trim().max(max).refine(value => !/[\r\n\x00-\x1f\x7f]/.test(value), 'Use a single line.');
const optional = (schema: z.ZodType<string>) => z.union([z.literal(''), schema]);
const https = line(500).refine(value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
}, 'Use an HTTPS URL.');
const email = line(254).refine(value => z.email().safeParse(value).success, 'Enter a valid email.');
const phone = line(16).regex(/^\+[1-9][0-9]{6,14}$/);
const image = z.string().max(900_000).refine(value =>
  value === '' || value === '/bodrock-logo.png' || value === bundledHeadshot || https.safeParse(value).success ||
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value), 'Use an HTTPS image or upload PNG, JPEG or WebP.');
const card = z.object({ title: line(90).min(1), description: line(260).min(1), link: optional(https) });
export const profileSchema = z.object({
  firstName: line(80).min(1), lastName: line(80), role: line(100).min(1), company: line(100).min(1),
  headline: line(180).min(1), intro: line(420).min(1), website: optional(https), email: optional(email),
  phone: optional(phone), whatsapp: optional(phone), linkedin: optional(https), logo: image, photo: image,
  blue: z.string().regex(/^#[\da-f]{6}$/i), teal: z.string().regex(/^#[\da-f]{6}$/i),
  services: z.array(card).max(8), portfolio: z.array(card.extend({ alternateLink: optional(https).optional(), upcoming: z.boolean().optional() })).max(8), formEnabled: z.boolean(),
  privacyUrl: optional(https), consent: line(350).min(10),
});
export const leadSchema = z.object({
  name: line(120).min(1), company: line(140), email, phone: line(40).refine(value => !value || /^[+\d][\d ().-]{5,38}$/.test(value), 'Enter a valid phone.'),
  interest: line(100).min(1), agree: z.literal(true), consentText: line(350).min(10), reference: z.string().max(250),
});
export const settingsSchema = z.object({ notify: z.boolean(), inbox: optional(email) })
  .refine(settings => !settings.notify || Boolean(settings.inbox), { path: ['inbox'], message: 'Enter a notification inbox.' });
export type Profile = z.infer<typeof profileSchema>;
export type LeadInput = z.infer<typeof leadSchema>;
export type Settings = z.infer<typeof settingsSchema>;
