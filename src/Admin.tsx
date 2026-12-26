import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Download, LogOut, Search, SlidersHorizontal, Users } from 'lucide-react';
import { api, download, message } from './client';
import { statusLabels, statuses, type Lead, type Profile, type PublicData, type Settings } from './model';
import { DemoNote, Logo, ThemeButton } from './ui';

type AdminData = { profile: Profile; settings: Settings; demo: boolean; mailConfigured: boolean };
type Row = Profile['portfolio'][number];

export default function Admin({ data }: { data: PublicData }) {
  const [info, setInfo] = useState<AdminData | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'connections' | 'profile'>('connections');
  useEffect(() => {
    api<AdminData>('admin').then(setInfo).catch(error => {
      if (error.status !== 401) setError(message(error));
    }).finally(() => setReady(true));
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('login', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
      setInfo(await api('admin'));
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { await api('logout', 'POST'); setInfo(null); setError(''); }
    catch (failure) { setError(message(failure)); }
  }

  return <>
    <header className="layout header"><Logo profile={info?.profile || data.profile} />
      <nav aria-label="Admin navigation"><ThemeButton />
        <a className="button" href="/"><ArrowLeft size={16} /> Profile</a>
        {info && <button className="button" onClick={logout}><LogOut size={16} /> Sign out</button>}
      </nav>
    </header>
    {!ready ? <main className="layout loading">Checking session…</main> : !info ?
      <main className="layout login-wrap">
        <form className="admin-panel login" onSubmit={login}>
          <h1>Admin sign-in</h1>
          {data.demo && <DemoNote>Use the demo account from the setup guide.</DemoNote>}
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="feedback error" role="alert">{error}</p>
        </form>
      </main> :
      <main className="layout admin">
        <div className="section-heading"><h1>Bodrock Connect</h1></div>
        {info.demo && <DemoNote>Synthetic connections and edits are stored in the local demo.</DemoNote>}
        <p className="feedback error" role="alert">{error}</p>
        <nav className="segmented" aria-label="Dashboard views">
          <button aria-pressed={tab === 'connections'} onClick={() => setTab('connections')}><Users size={17} /> Connections</button>
          <button aria-pressed={tab === 'profile'} onClick={() => setTab('profile')}><SlidersHorizontal size={17} /> Profile settings</button>
        </nav>
        {tab === 'connections' ? <Connections /> : <SettingsForm initial={info} onSave={setInfo} />}
      </main>}
  </>;
}

function Connections() {
  const [result, setResult] = useState<{ leads: Lead[]; more: boolean }>({ leads: [], more: false });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState('');
  useEffect(() => {
    let valid = true;
    setLoading(true);
    const timeout = setTimeout(async () => {
      try {
        const data = await api<typeof result>('leads', 'GET', undefined, new URLSearchParams({ q: query, status: filter, page: String(page) }));
        if (valid) { setResult(data); setError(''); }
      } catch (failure) { if (valid) setError(message(failure)); }
      finally { if (valid) setLoading(false); }
    }, 150);
    return () => { valid = false; clearTimeout(timeout); };
  }, [query, filter, page, version]);

  async function update(row: Lead, status: Lead['status'] | null) {
    if (status === null && !window.confirm('Permanently delete the connection from ' + row.name + '?')) return;
    setWorking(row.id);
    try {
      if (status) await api('status', 'PATCH', { id: row.id, status });
      else await api('delete', 'DELETE', undefined, new URLSearchParams({ id: row.id }));
      setVersion(current => current + 1);
    } catch (failure) { setError(message(failure)); }
    finally { setWorking(''); }
  }

  async function exportCsv() {
    try {
      const params = new URLSearchParams({ action: 'csv', q: query, status: filter });
      const response = await fetch('/api/connect?' + params);
      if (!response.ok) throw new Error((await response.json()).error);
      download(await response.blob(), 'bodrock-connections.csv');
    } catch (failure) { setError(message(failure)); }
  }

  return <section className="admin-panel" aria-labelledby="connections-title">
    <div className="section-heading"><h2 id="connections-title">Connections</h2>
      <button className="button" onClick={exportCsv}><Download size={17} /> Export CSV</button></div>
    <div className="filters">
      <label><Search aria-hidden="true" size={16} /> Search connections<input value={query} onChange={event => { setPage(0); setQuery(event.target.value); }}
        placeholder="Name, company, email or interest" /></label>
      <label>Follow-up status<select aria-label="Follow-up status filter" value={filter} onChange={event => { setPage(0); setFilter(event.target.value); }}>
        <option value="">All statuses</option>{statuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
      </select></label>
    </div>
    <p className="feedback error" role="alert">{error}</p>
    {loading ? <p role="status">Loading connections…</p> : result.leads.length === 0 ? <p>No matching connections.</p> :
      <div className="table-scroll" tabIndex={0} aria-label="Connection results">
        <table><thead><tr><th scope="col">Contact</th><th scope="col">Interest</th><th scope="col">Received</th><th scope="col">Follow-up</th><th scope="col">Actions</th></tr></thead>
          <tbody>{result.leads.map(row => <tr key={row.id}>
            <td><strong>{row.name}</strong>{row.company && <span>{row.company}</span>}<a href={'mailto:' + row.email}>{row.email}</a>
              {row.phone && <span>{row.phone}</span>}</td>
            <td>{row.interest}<details><summary>Consent</summary>{row.consent}</details></td>
            <td><time dateTime={row.created_at}>{new Date(row.created_at).toLocaleDateString()}</time></td>
            <td><select aria-label={'Follow-up status for ' + row.name} disabled={working === row.id} value={row.status}
              onChange={event => update(row, event.target.value as Lead['status'])}>
              {statuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
            </select></td>
            <td><button className="button danger" aria-label={'Delete ' + row.name} disabled={working === row.id} onClick={() => update(row, null)}>Delete</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {(page > 0 || result.more) && <div className="actions"><button className="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
      <button className="button" disabled={!result.more} onClick={() => setPage(page + 1)}>Next</button></div>}
  </section>;
}

function SettingsForm({ initial, onSave }: { initial: AdminData; onSave: (data: AdminData) => void }) {
  const [profile, setProfile] = useState(initial.profile);
  const [settings, setSettings] = useState(initial.settings);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fields: { key: 'firstName' | 'lastName' | 'role' | 'company' | 'headline' | 'intro' | 'email' | 'website' |
    'linkedin' | 'phone' | 'whatsapp' | 'privacyUrl'; label: string; type?: string; required?: boolean }[] = [
    { key: 'firstName', label: 'First name', required: true }, { key: 'lastName', label: 'Last name' },
    { key: 'role', label: 'Role', required: true }, { key: 'company', label: 'Company', required: true },
    { key: 'headline', label: 'Headline', required: true }, { key: 'intro', label: 'Introduction', required: true },
    { key: 'email', label: 'Public email', type: 'email' }, { key: 'website', label: 'Website URL', type: 'url' },
    { key: 'linkedin', label: 'LinkedIn URL', type: 'url' }, { key: 'phone', label: 'Work phone with country code', type: 'tel' },
    { key: 'whatsapp', label: 'WhatsApp with country code', type: 'tel' }, { key: 'privacyUrl', label: 'Privacy notice URL', type: 'url' },
  ];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setNotice(''); setError('');
    try {
      await api('settings', 'PUT', { profile, settings });
      onSave({ ...initial, profile, settings });
      setNotice('Profile settings saved.');
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  function upload(key: 'photo' | 'logo', file?: File) {
    if (!file) return;
    if (file.size > 650_000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use a PNG, JPEG or WebP under 650 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setError(''); setProfile(current => ({ ...current, [key]: String(reader.result) })); };
    reader.onerror = () => setError('The image could not be read.');
    reader.readAsDataURL(file);
  }

  return <form className="admin-panel settings" onSubmit={save}>
    <h2>Profile settings</h2>
    <div className="form-grid">
      {fields.map(({ key, label, type, required }) => <label key={key}>{label}
        {key === 'intro' ? <textarea required={required} value={profile[key]} rows={3} onChange={event => setProfile({ ...profile, [key]: event.target.value })} /> :
          <input type={type} required={required} value={profile[key]} onChange={event => setProfile({ ...profile, [key]: event.target.value })} />}
      </label>)}
    </div>
    <h3>Branding</h3>
    <div className="form-grid">
      {(['photo', 'logo'] as const).map(key => <fieldset key={key}>
        <legend>{key === 'photo' ? 'Headshot' : 'Logo'}</legend>
        {profile[key] && <img className="asset-preview" src={profile[key]} alt={key === 'photo' ? 'Current headshot' : 'Current logo'} />}
        <label>{key === 'photo' ? 'Headshot image URL' : 'Logo image URL'}
          <input value={profile[key].startsWith('data:') ? '' : profile[key]} onChange={event => setProfile({ ...profile, [key]: event.target.value })} /></label>
        <label>Upload {key === 'photo' ? 'headshot' : 'logo'}<input type="file" accept="image/png,image/jpeg,image/webp"
          onChange={event => upload(key, event.target.files?.[0])} /></label>
        {profile[key] && <button className="button" type="button" onClick={() => setProfile({ ...profile, [key]: key === 'logo' ? '/bodrock-logo.png' : '' })}>
          {key === 'logo' ? 'Restore Bodrock logo' : 'Remove headshot'}
        </button>}
      </fieldset>)}
      <label>Brand blue<input type="color" value={profile.blue} onChange={event => setProfile({ ...profile, blue: event.target.value })} /></label>
      <label>Brand teal<input type="color" value={profile.teal} onChange={event => setProfile({ ...profile, teal: event.target.value })} /></label>
    </div>
    <CardEditor label="Services" rows={profile.services} setRows={services => setProfile({ ...profile, services })} />
    <CardEditor portfolio label="Portfolio" rows={profile.portfolio} setRows={portfolio => setProfile({ ...profile, portfolio })} />
    <h3>Connection form</h3>
    <label className="checkbox"><input type="checkbox" checked={profile.formEnabled}
      onChange={event => setProfile({ ...profile, formEnabled: event.target.checked })} /><span>Enable Let’s Connect</span></label>
    <label>Consent wording<input required maxLength={350} value={profile.consent}
      onChange={event => setProfile({ ...profile, consent: event.target.value })} /></label>
    <h3>Notifications</h3>
    {!initial.mailConfigured && <p>Configure the server’s mail credentials and verified sender to enable email delivery.</p>}
    <label className="checkbox"><input type="checkbox" disabled={!initial.mailConfigured} checked={settings.notify}
      onChange={event => setSettings({ ...settings, notify: event.target.checked })} /><span>Email me about new connections</span></label>
    <label>Notification inbox<input type="email" required={settings.notify} value={settings.inbox}
      onChange={event => setSettings({ ...settings, inbox: event.target.value })} /></label>
    <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
    <p role="status" className="feedback success">{notice}</p><p role="alert" className="feedback error">{error}</p>
  </form>;
}

function CardEditor({ label, rows, setRows, portfolio = false }: { label: string; rows: Row[]; setRows: (rows: Row[]) => void; portfolio?: boolean }) {
  const [keys, setKeys] = useState(() => rows.map(() => crypto.randomUUID()));
  return <div className="card-editor">
    <div className="section-heading"><h3>{label}</h3><button type="button" className="button" disabled={rows.length >= 8}
      onClick={() => { setRows([...rows, { title: '', description: '', link: '' }]); setKeys([...keys, crypto.randomUUID()]); }}>Add entry</button></div>
    {rows.map((row, index) => <fieldset key={keys[index]}>
      <legend>{row.title || 'New entry'}</legend>
      {(['title', 'description', 'link'] as const).map((key, field) => <label key={key}>{['Title', 'Description', 'Public link (optional)'][field]}
        <input value={row[key]} type={key === 'link' ? 'url' : 'text'} required={key !== 'link'}
          onChange={event => setRows(rows.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} />
      </label>)}
      {portfolio && <>
        <label>Additional public link (optional)
          <input type="url" value={row.alternateLink || ''} onChange={event => setRows(rows.map((item, i) =>
            i === index ? { ...item, alternateLink: event.target.value } : item))} />
        </label>
        <label className="checkbox"><input type="checkbox" checked={Boolean(row.upcoming)} onChange={event =>
          setRows(rows.map((item, i) => i === index ? { ...item, upcoming: event.target.checked } : item))} />
          <span>Show under Project in view</span>
        </label>
      </>}
      <button type="button" className="button" onClick={() => { setRows(rows.filter((_, i) => i !== index)); setKeys(keys.filter((_, i) => i !== index)); }}>Remove entry</button>
    </fieldset>)}
  </div>;
}
