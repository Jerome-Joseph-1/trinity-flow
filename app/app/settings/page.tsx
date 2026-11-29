import type { Metadata } from 'next';
import { currentUser } from '@/auth';
import { Settings } from '../../settings';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default async function Page() {
  const user = await currentUser();
  return <Settings user={user && { name: user.name, email: user.email, image: user.image }} />;
}
