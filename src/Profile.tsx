import { lazy, useEffect, useRef, useState, type FormEvent } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { ArrowDownToLine, ArrowDown, ArrowRight, ArrowUpRight, Boxes, CodeXml, Globe2, Link2, Linkedin,
  Mail, MessageCircle, QrCode, Share2, Sparkles, Workflow, LayoutTemplate, Check } from 'lucide-react';
import { api, message, vcardUrl } from './client';
import { canonicalUrl, fullName, initialProfile, type PublicData } from './model';
import { DemoNote, Footer, Logo, Portrait, ThemeButton } from './ui';

const icons = [CodeXml, LayoutTemplate, Boxes, Sparkles, Workflow];
const visible = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.36 } };
const Qr = lazy(() => import('./Qr'));
const Admin = lazy(() => import('./Admin'));

export default function App() {
  const [data, setData] = useState<PublicData>({ profile: initialProfile, url: canonicalUrl, demo: false });
  const path = window.location.pathname.replace(/\/$/, '');
  useEffect(() => {
    let active = true;
    api<PublicData>('profile').then(value => { if (active) setData(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    document.title = fullName(data.profile) + ' · Bodrock Connect';
  }, [data.profile]);
  return <MotionConfig reducedMotion="user">
    <div className="app" style={{ '--brand-blue': data.profile.blue, '--brand-teal': data.profile.teal } as React.CSSProperties}>
      {path === '/qr' ? <Qr data={data} /> : path === '/admin' ? <Admin data={data} /> : <PublicProfile data={data} />}
    </div>
  </MotionConfig>;
}

function PublicProfile({ data }: { data: PublicData }) {
  const { profile: p, url, demo } = data;
  const [status, setStatus] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const manualCopyField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (manualCopy) manualCopyField.current?.select(); }, [manualCopy]);
  const contacts = [
    { label: 'Email', href: p.email && 'mailto:' + p.email, icon: Mail },
    { label: 'WhatsApp', href: p.whatsapp && 'https://wa.me/' + p.whatsapp.slice(1), icon: MessageCircle },
    { label: 'LinkedIn', href: p.linkedin, icon: Linkedin },
    { label: 'Website', href: p.website === url ? '' : p.website, icon: Globe2 },
  ];
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setManualCopy(false);
      setStatus('Profile link copied.');
    } catch {
      setManualCopy(true);
      setStatus('Select and copy the profile link below.');
    }
  }
  async function shareLink() {
    try {
      if (!navigator.share) return await copyLink();
      await navigator.share({ title: fullName(p) + ' · ' + p.company, url });
    } catch (error) { if (!(error instanceof Error) || error.name !== 'AbortError') await copyLink(); }
  }
  const heroTitle = p.headline === initialProfile.headline
    ? <>Building intelligent software <span>and automating businesses for growth.</span></> : p.headline;

  return <>
    <a className="skip-link" href="#profile">Skip to profile</a>
    <header className="layout header">
      <Logo profile={p} />
      <nav aria-label="Profile actions">
        <ThemeButton />
        <a className="button nav-qr" href="/qr"><QrCode size={17} /> <span>My QR code</span></a>
      </nav>
    </header>
    <main className="layout" id="profile">
      <motion.section className="hero" {...visible} aria-label={fullName(p) + "’s digital business card"}>
        <div className="hero-copy">
          <p className="eyebrow"><span /> {p.company}</p>
          <h1>{heroTitle}</h1>
          <div className="identity-inline"><strong>{fullName(p)}</strong><span>{p.role}</span></div>
          <p className="hero-intro">{p.intro}</p>
          <div className="actions">
            <a className="button primary" href={vcardUrl}><ArrowDownToLine size={19} /> Save Contact</a>
            <button className="button share-button" onClick={shareLink}><Share2 size={17} /> Share profile</button>
          </div>
          <div className="contact-links">
            {contacts.filter(item => item.href).map(({ label, href, icon: Icon }) => (
              <a href={href} key={label}><Icon size={16} aria-hidden="true" />{label}<ArrowUpRight size={13} aria-hidden="true" /></a>
            ))}
            <button onClick={copyLink}><Link2 size={16} />Copy link</button>
          </div>
          <p className="feedback" aria-live="polite">{status}</p>
          {manualCopy && <input className="manual-copy" ref={manualCopyField} aria-label="Profile link to copy" readOnly value={url} />}
        </div>

        <div className="identity-card">
          <div className="card-constellation" aria-hidden="true"><i /><i /><i /><i /><i /></div>
          <div className="card-top">
            <span className="card-avatar-logo">{p.logo ? <img src={p.logo} alt="" /> : p.company}</span>
          </div>
          <div className="card-center">
            <div className="portrait-frame"><Portrait profile={p} /></div>
            <p className="card-name">{fullName(p)}</p>
            <p className="card-role">{p.role}</p>
          </div>
          <a href="/qr" className="card-qr"><span><QrCode size={19} /> Scan to connect</span><ArrowUpRight size={17} /></a>
        </div>
      </motion.section>

      <section className="section" id="services" aria-labelledby="service-title">
        <div className="section-heading"><h2 id="service-title">What I build</h2>
          {p.formEnabled && <a className="text-action" href="#connect">Let’s Connect <ArrowDown size={15} /></a>}
        </div>
        <div className="bento">
          {p.services.map((card, index) => {
            const Icon = icons[index % icons.length];
            return <article className={'service service-' + index} key={card.title + index}>
              <div className="service-icon"><Icon size={22} /></div>
              <h3>{card.link ? <a href={card.link}>{card.title} <ArrowUpRight size={16} /></a> : card.title}</h3>
              <p>{card.description}</p>
            </article>;
          })}
        </div>
      </section>

      {[false, true].map(upcoming => {
        const projects = p.portfolio.filter(project => Boolean(project.upcoming) === upcoming);
        const titleId = upcoming ? 'upcoming-title' : 'work-title';
        return projects.length > 0 && <section className="section" aria-labelledby={titleId} key={titleId}>
          <div className="section-heading"><h2 id={titleId}>{upcoming ? 'Project in view' : 'Featured work'}</h2></div>
          <div className="bento projects">
            {projects.map((project, index) => <article className="service" key={project.title + index}>
              <h3>{project.link ? <a href={project.link}>{project.title} <ArrowUpRight size={16} /></a> : project.title}</h3>
              <p>{project.description}</p>
              {project.alternateLink && <a className="text-action" href={project.alternateLink}>
                {new URL(project.alternateLink).hostname} <ArrowUpRight size={14} />
              </a>}
            </article>)}
          </div>
        </section>;
      })}
      {p.formEnabled && <Connect data={data} />}
    </main>
    <Footer company={p.company} />
  </>;
}

function Connect({ data: { profile, demo } }: { data: PublicData }) {
  const [status, setStatus] = useState({ sent: false, text: '' });
  const [busy, setBusy] = useState(false);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    try {
      await api('submit', 'POST', { ...fields, agree: fields.agree === 'yes', consentText: profile.consent });
      setStatus({ sent: true, text: 'Thanks for connecting. Your details were received.' });
      form.reset();
    } catch (error) { setStatus({ sent: false, text: message(error) }); }
    finally { setBusy(false); }
  }
  return <section id="connect" className="section connect-section" aria-labelledby="connect-title">
    <div className="connect-intro">
      <div className="service-icon"><MessageCircle size={24} /></div>
      <h2 id="connect-title">Let’s Connect</h2>
      <p>Tell me what you’re working on and how I can reach you.</p>
      {demo && <DemoNote>Use synthetic details and an email ending in .test.</DemoNote>}
    </div>
    <form onSubmit={send} className="connect-form">
      <div className="form-grid">
        <label>Name<input name="name" required maxLength={120} autoComplete="name" /></label>
        <label>Company <small>(optional)</small><input name="company" maxLength={140} autoComplete="organization" /></label>
        <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
        <label>Phone <small>(optional)</small><input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
      </div>
      <label>Area of interest<select name="interest" defaultValue="" required>
        <option value="" disabled>Select an area</option>
        {[...new Set([...profile.services.map(service => service.title), 'Other'])].map(title => <option key={title}>{title}</option>)}
      </select></label>
      <div hidden><label>Leave blank<input name="reference" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="checkbox"><input type="checkbox" name="agree" value="yes" required /><span>{profile.consent}</span></label>
      {profile.privacyUrl && <a className="text-action" href={profile.privacyUrl}>Privacy notice <ArrowUpRight size={14} /></a>}
      <div className="form-end">
        <button className="button primary" disabled={busy}>{busy ? 'Sending…' : 'Send connection'}<ArrowRight size={17} /></button>
        <p className={'feedback ' + (status.sent ? 'success' : 'error')} role={status.sent ? 'status' : 'alert'}>{status.sent && <Check size={16} />}{status.text}</p>
      </div>
    </form>
  </section>;
}
