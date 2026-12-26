import { useEffect, useState } from 'react';
import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import { fullName, type Profile } from './model';

export function Logo({ profile }: { profile: Profile }) {
  return <a className="logo" href="/" aria-label={profile.company + ' profile'}>
    {profile.logo ? <img src={profile.logo} alt={profile.company} width="150" height="44" /> : <span>{profile.company}</span>}
  </a>;
}

export function Portrait({ profile }: { profile: Profile }) {
  return profile.photo ? <img className="portrait" src={profile.photo} alt={fullName(profile)} width="176" height="176" />
    : <div className="portrait monogram" aria-hidden="true">{profile.firstName.slice(0, 1)}{profile.lastName.slice(0, 1)}</div>;
}

export function ThemeButton() {
  const [mode, setMode] = useState(() => {
    try { return localStorage.getItem('bdc-theme') || 'light'; } catch { return 'light'; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem('bdc-theme', mode); } catch { /* Theme remains active for this page. */ }
  }, [mode]);
  return <button className="icon-button" type="button" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
    aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>;
}

export function Footer({ company }: { company: string }) {
  return <footer className="footer layout">
    <strong>{company}</strong>
    <a href="/admin">Admin <ArrowUpRight size={13} aria-hidden="true" /></a>
  </footer>;
}

export function DemoNote({ children }: { children?: React.ReactNode }) {
  return <div className="demo-note"><strong>Local demo</strong><span>{children || 'Use synthetic details only. Demo data stays in this test environment.'}</span></div>;
}
