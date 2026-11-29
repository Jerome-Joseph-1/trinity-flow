import { ImageResponse } from 'next/og';

export const alt = 'Askedin Flow, an open-source research board for independent researchers';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#F4F3EF', color: '#1F1E1B', fontFamily: 'sans-serif' }}>
        <svg width="120" height="120" viewBox="0 0 32 32">
          <g strokeWidth="4" strokeLinecap="round"><line x1="16" y1="6.5" x2="6.5" y2="24.5" stroke="#F2A93B" /><line x1="16" y1="6.5" x2="25.5" y2="24.5" stroke="#22B3A1" /><line x1="6.5" y1="24.5" x2="25.5" y2="24.5" stroke="#E85D4A" /></g>
          <g stroke="#fff" strokeWidth="1.6"><circle cx="16" cy="6.5" r="4.7" fill="#1E40AF" /><circle cx="6.5" cy="24.5" r="4.7" fill="#3B82F6" /><circle cx="25.5" cy="24.5" r="4.7" fill="#7DB7FF" /></g>
        </svg>
        <div style={{ fontSize: 76, fontWeight: 700, marginTop: 36, letterSpacing: -2 }}>Askedin Flow</div>
        <div style={{ fontSize: 38, marginTop: 12, color: '#55534D' }}>A research board for following a story. Free and open source.</div>
      </div>
    ),
    size,
  );
}
