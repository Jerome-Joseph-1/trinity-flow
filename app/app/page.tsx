import type { Metadata } from 'next';
export const metadata: Metadata = { title: { absolute: 'Askedin Flow' }, robots: { index: false } };
import { currentUser } from '@/auth';
import { Home } from '../home';

export default async function Page() {
  const user = await currentUser();
  return <Home user={user && { name: user.name, email: user.email, image: user.image }} />;
}
