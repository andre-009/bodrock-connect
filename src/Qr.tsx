import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, Download, Expand, Link2, Minimize, QrCode, Smartphone, Contact } from 'lucide-react';
import { download, message } from './client';
import { fullName, type PublicData } from './model';
import { Logo, ThemeButton } from './ui';
import { vcard } from './vcard';

function qrPath(payload: string) {
  const { modules } = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  let path = '';
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
  }
  return { path, size: modules.size + 8 };
}

export default function Qr({ data: { profile, url, demo } }: { data: PublicData }) {
  const [mode, setMode] = useState<'square' | 'wallpaper' | 'contact'>('square');
  const wallpaper = mode === 'wallpaper';
  const offline = mode === 'contact';
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const fullScreenButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [presentation, setPresentation] = useState(false);
  useEffect(() => {
    if (!presentation) return;
    closeButton.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPresentation(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      fullScreenButton.current?.focus();
    };
  }, [presentation]);
  const payload = offline ? vcard(profile) : url;
  const qr = useMemo(() => qrPath(payload), [payload]);
  const width = 1200;
  const height = wallpaper ? 2600 : 1200;
  const size = wallpaper || offline ? 800 : 700;
  const x = (width - size) / 2;
  const y = wallpaper ? 910 : offline ? 240 : 250;
  const name = fullName(profile).slice(0, 42);
  const company = profile.company.slice(0, 44);
  const host = new URL(url).host;
  const clipId = 'qr-card';
  const qrImage = <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}
    role="img" aria-labelledby="qr-art-title">
    <title id="qr-art-title">QR code for {name}’s {offline ? 'offline vCard' : 'Bodrock profile'}</title>
    <defs>
      <linearGradient id="qr-gradient" x1="0" y1="1" x2="1" y2="0">
        <stop stopColor="#051633" /><stop offset="0.64" stopColor="#08316d" /><stop offset="1" stopColor={profile.blue} />
      </linearGradient>
      <clipPath id={clipId}><rect width={width} height={height} /></clipPath>
    </defs>
    <g clipPath={`url(#${clipId})`}>
      <rect width={width} height={height} fill="url(#qr-gradient)" />
      <circle cx="1100" cy={wallpaper ? 720 : 150} r="360" fill={profile.teal} opacity=".22" />
      <g fill="none" stroke="#81ebfe" opacity=".25">
        {[285, 345, 415, 490, 565].map(radius => <circle key={radius} cx="1010" cy={wallpaper ? 880 : 210} r={radius} />)}
      </g>
      <g textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fill="white">
        <text x="600" y={wallpaper ? 670 : 115} fontSize="35" letterSpacing="3" fontWeight="700">{company.toUpperCase()}</text>
        <text x="600" y={wallpaper ? 785 : 200} fontSize={name.length > 25 ? 44 : 68} fontWeight="700">{name}</text>
        <text x="600" y={wallpaper ? 1880 : offline ? 1128 : 1050} fontSize="50" fontWeight="700">{offline ? 'Save contact offline' : 'Scan to connect'}</text>
        {!offline && <text x="600" y={wallpaper ? 1970 : 1118} fontSize="34" fill="#d5edff">{host}</text>}
      </g>
      <rect x={x - 32} y={y - 32} width={size + 64} height={size + 64} rx="56" fill="white" />
      <g transform={`translate(${x} ${y}) scale(${size / qr.size})`}>
        <rect width={qr.size} height={qr.size} fill="white" />
        <path d={qr.path} fill="black" shapeRendering="crispEdges" />
      </g>
    </g>
  </svg>;

  async function exportImage(format: 'svg' | 'png') {
    setBusy(true);
    setNotice('');
    try {
      const node = stage.current?.querySelector('svg');
      if (!node) throw new Error('The QR graphic is unavailable.');
      const markup = new XMLSerializer().serializeToString(node);
      const svg = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
      const filename = 'bodrock-' + (offline ? 'offline-vcard' : wallpaper ? 'wallpaper' : 'qr') + '.' + format;
      if (format === 'svg') download(svg, filename);
      else {
        const work = URL.createObjectURL(svg);
        try {
          const image = new Image();
          image.src = work;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')!.drawImage(image, 0, 0);
          const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!png) throw new Error('PNG export is unavailable.');
          download(png, filename);
        } finally { URL.revokeObjectURL(work); }
      }
      setNotice(format.toUpperCase() + ' exported.');
    } catch (error) { setNotice(message(error)); }
    finally { setBusy(false); }
  }

  function fullscreen() {
    setPresentation(current => !current);
  }

  return <>
    <header className="layout header" inert={presentation}><Logo profile={profile} /><nav aria-label="QR actions"><ThemeButton /><a className="button" href="/"><ArrowLeft size={16} /> Profile</a></nav></header>
    <main className="layout qr-layout">
      <div className="qr-controls" inert={presentation}>
        <div className="service-icon"><QrCode size={24} /></div>
        <h1>Scan to connect.</h1>
        <p>{offline
          ? 'This QR contains your public contact details. Regenerate it if those details change.'
          : 'Share your live profile. Choose Offline vCard to share contact details without opening the website.'}</p>
        {demo && <p className="demo-note"><strong>Preview QR</strong><span>This code points to the configured event address.</span></p>}
        <div className="segmented" role="group" aria-label="QR format">
          <button aria-pressed={mode === 'square'} onClick={() => setMode('square')}><QrCode size={17} /> Square</button>
          <button aria-pressed={wallpaper} onClick={() => setMode('wallpaper')}><Smartphone size={17} /> Wallpaper</button>
          <button aria-pressed={offline} onClick={() => setMode('contact')}><Contact size={17} /> Offline vCard</button>
        </div>
        <div className="actions">
          <button className="button primary" disabled={busy} onClick={() => exportImage('png')}><Download size={18} /> Download PNG</button>
          <button className="button" disabled={busy} onClick={() => exportImage('svg')}>Download SVG</button>
        </div>
        <button className="button" ref={fullScreenButton} onClick={fullscreen}><Expand size={17} /> Full screen</button>
        {!offline && <a className="qr-link" href={url}><Link2 size={15} />{host}</a>}
        <p className="feedback" aria-live="polite">{notice}</p>
      </div>
      <div className={'qr-stage' + (wallpaper ? ' wallpaper' : '') + (presentation ? ' presentation' : '')} ref={stage}
        role={presentation ? 'dialog' : undefined} aria-modal={presentation || undefined} aria-label={presentation ? 'Full-screen QR' : undefined}>
        {qrImage}
        <button className="button exit-fullscreen" ref={closeButton} onClick={fullscreen}><Minimize size={17} /> Exit full screen</button>
      </div>
    </main>
  </>;
}
