// Shared by the site and the app. Prices in USD. Subscriptions pay for cloud storage only:
// every feature is free, and the app is open source and self-hostable.
export const PLANS = {
  monthly: { launch: 6.99, regular: 8.99 },
  yearly: { launch: 59.99, regular: 79.99 },
};
// Launch prices apply to anyone who subscribes before this date and stay locked while they remain subscribed.
export const LAUNCH_UNTIL = process.env.NEXT_PUBLIC_LAUNCH_UNTIL || '2027-03-31';
export const launchActive = () => new Date() < new Date(`${LAUNCH_UNTIL}T23:59:59Z`);
export const FREE_STORAGE = '500 MB';
export const PRO_STORAGE = '50 GB';
export const SITE = {
  name: 'Askedin Flow',
  url: process.env.NEXT_PUBLIC_SITE_URL || 'https://flow.askedin.com',
  github: 'https://github.com/Jerome-Joseph-1/trinity-flow',
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@askedin.com',
};
export const fmtDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
