import type { Profile, LeadInput, Settings } from '../server/schemas.ts';
export type { Profile, Settings } from '../server/schemas.ts';

export const canonicalUrl = 'https://bodrock-connect.vercel.app/';
export const bundledHeadshot = '/andrew-ayeni.webp';
export const initialProfile: Profile = {
  firstName: 'Andrew', lastName: 'Ayeni', role: 'Founder & Lead Developer', company: 'Bodrock Web Design',
  headline: 'Building intelligent software and automating businesses for growth.',
  intro: 'I’m Andrew, founder of Bodrock Web Design. I build web applications, SaaS products and AI automations that help businesses work better.',
  website: 'https://bodrockwebdesign.com/', email: 'hello@bodrockwebdesign.com', phone: '+2347079630039', whatsapp: '+2348102594413', linkedin: 'https://www.linkedin.com/in/andrew-ayeni-93600644a/',
  logo: '/bodrock-logo.png', photo: bundledHeadshot, blue: '#0047a3', teal: '#00c2c7', formEnabled: false, privacyUrl: '',
  portfolio: [
    { title: 'Melanin Circle', description: 'Community platform', link: 'https://melanincircle.com/' },
    { title: 'HitBay Apparels', description: 'Apparel website', link: 'https://hitbayapparels.com/' },
    { title: 'Inuka Africa', description: 'Inuka Africa and Inuka USA websites', link: 'https://inuka-africa.org/', alternateLink: 'https://inukausa.org/' },
    { title: 'Celebweave', description: 'Upcoming project', link: 'https://celebweave.com/', upcoming: true },
  ],
  consent: 'I agree that Bodrock Web Design may store my details and contact me about my enquiry.',
  services: [
    { title: 'Software Development', description: 'Custom software shaped around the way your business works.', link: '' },
    { title: 'Web Applications', description: 'Responsive applications that make complex workflows easier to use.', link: '' },
    { title: 'SaaS', description: 'Build and launch software products designed to grow with your customers.', link: '' },
    { title: 'AI Automation', description: 'Reduce repetitive work with AI built into everyday processes.', link: '' },
    { title: 'Business Integrations', description: 'Connect tools, sync data and cut manual handoffs across your business.', link: '' },
  ],
};

export const statuses = ['new', 'in-progress', 'followed-up', 'closed'] as const;
export const statusLabels = { new: 'New', 'in-progress': 'In progress', 'followed-up': 'Followed up', closed: 'Closed' };
export type Lead = Pick<LeadInput, 'name' | 'company' | 'email' | 'phone' | 'interest'> & {
  id: string; created_at: string; consent: string; status: typeof statuses[number];
};
export const initialSettings: Settings = { notify: false, inbox: '' };
export type PublicData = { profile: Profile; url: string; demo: boolean };
export const fullName = (p: Profile) => [p.firstName, p.lastName].filter(Boolean).join(' ');
export const whatsappUrl = (phone: string) => phone ? 'https://wa.me/' + phone.slice(1) : '';
