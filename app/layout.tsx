import './globals.css';
const LOGO = 'https://i.postimg.cc/bvDHmp47/WhatsApp-Image-2026-05-14-at-17-24-20-(6).jpg';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const metadata = { title: 'Basso Services Viticoles', description: 'ERP Basso', manifest: BASE + '/manifest.webmanifest', icons: { icon: [{ url: BASE + '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { url: BASE + '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }], shortcut: BASE + '/icons/icon-192.png', apple: [{ url: BASE + '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }] }, appleWebApp: { capable: true, title: 'Basso ERP', statusBarStyle: 'default' as const } };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#8B1A2B' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="es"><body>{children}</body></html>);
}
