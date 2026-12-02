// Small illustrations for the landing page. Decorative only, so every one is hidden from screen readers.
const F = 'Inter,system-ui,sans-serif';
const MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace';

function Mini({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <>
    <rect x={x} y={y} width={w} height={h} rx="4" fill="#fff" stroke="#D9D5CC" strokeWidth="1.2" />
    <rect x={x + 6} y={y + 6} width={Math.round(w * 0.55)} height="4" rx="2" fill="#C9C5BC" />
    <rect x={x + 6} y={y + 13} width={Math.round(w * 0.35)} height="3" rx="1.5" fill="#E3E0D9" />
  </>;
}

const Art = ({ children, bg }: { children: React.ReactNode; bg: string }) => (
  <div className="lp-wv" style={{ background: bg }}><svg viewBox="0 0 320 150" width="100%" height="100%" aria-hidden="true">{children}</svg></div>
);

export const BrowserArt = () => (
  <Art bg="#F4F3EF">
    <rect x="44" y="18" width="232" height="132" rx="10" fill="#fff" stroke="#D9D5CC" strokeWidth="1.5" />
    <path d="M44 40 H276" stroke="#EAE8E3" strokeWidth="1.5" />
    {[58, 68, 78].map((cx) => <circle key={cx} cx={cx} cy="29" r="3" fill="#E3E0D9" />)}
    <rect x="102" y="23" width="116" height="12" rx="6" fill="#F4F3EF" />
    <text x="160" y="31.6" fontSize="7" fill="#8C897F" textAnchor="middle" fontFamily={F}>flow.askedin.com</text>
    <rect x="45.5" y="41.5" width="229" height="107" fill="#F7F6F3" />
    <path d="M122 76 C142 76 140 96 160 96" fill="none" stroke="#A9A59B" strokeWidth="1.2" />
    <path d="M122 76 C142 76 148 64 176 64" fill="none" stroke="#2E5BD8" strokeWidth="1.2" />
    <Mini x={66} y={64} w={56} h={24} /><Mini x={176} y={52} w={62} h={24} /><Mini x={160} y={88} w={66} h={24} />
  </Art>
);

export const AccountArt = () => (
  <Art bg="#F3F6FD">
    <rect x="34" y="30" width="170" height="104" rx="8" fill="#fff" stroke="#C8D4F0" strokeWidth="1.5" />
    <path d="M20 134 H218 l-8 8 H28z" fill="#E2E9F8" stroke="#C8D4F0" strokeWidth="1.5" strokeLinejoin="round" />
    <rect x="42" y="38" width="154" height="88" rx="3" fill="#F7F9FE" />
    <Mini x={56} y={52} w={54} h={22} /><Mini x={126} y={74} w={56} h={22} />
    <path d="M110 63 C122 63 116 85 126 85" fill="none" stroke="#A9A59B" strokeWidth="1.2" />
    <rect x="226" y="44" width="62" height="102" rx="10" fill="#fff" stroke="#C8D4F0" strokeWidth="1.5" />
    <rect x="250" y="50" width="14" height="3" rx="1.5" fill="#E2E9F8" />
    <Mini x={234} y={62} w={46} h={20} /><Mini x={234} y={92} w={46} h={20} />
    <circle cx="216" cy="26" r="14" fill="#2E5BD8" />
    <path d="M211 23 a6 6 0 0 1 10.5 -2.5 M221 18 v3 h-3 M221 29 a6 6 0 0 1 -10.5 2.5 M211 34 v-3 h3" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </Art>
);

export const ServerArt = () => (
  <Art bg="#F1F8F3">
    <rect x="40" y="22" width="240" height="116" rx="10" fill="#1F1E1B" />
    {[56, 66, 76].map((cx) => <circle key={cx} cx={cx} cy="36" r="3" fill="#4A4843" />)}
    <text x="56" y="66" fontSize="10" fill="#EDEBE6" fontFamily={MONO}><tspan fill="#8C897F">$</tspan> docker compose up -d</text>
    {['app        started', 'database   started', 'storage    started'].map((t, i) => (
      <text key={t} x="56" y={88 + i * 16} fontSize="9.5" fill="#B8B5AD" fontFamily={MONO} xmlSpace="preserve"><tspan fill="#5FC08A">✓</tspan> {t}</text>
    ))}
  </Art>
);
