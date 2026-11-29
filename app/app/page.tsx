import type { Metadata } from 'next';
export const metadata: Metadata = { title: { absolute: 'Askedin Flow' }, robots: { index: false } };
import { currentUser, forClient } from '@/auth';
import { Home } from '../home';

export default async function Page() {
  const user = await currentUser();
  return <Home user={forClient(user)} />;
}
