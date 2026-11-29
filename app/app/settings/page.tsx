import type { Metadata } from 'next';
import { currentUser, forClient } from '@/auth';
import { Settings } from '../../settings';

export const metadata: Metadata = { title: 'Settings', robots: { index: false } };

export default async function Page() {
  const user = await currentUser();
  return <Settings user={forClient(user)} />;
}
