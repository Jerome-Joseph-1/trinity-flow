import type { Metadata } from 'next';
export const metadata: Metadata = { title: { absolute: 'Askedin Flow' }, robots: { index: false } };
import { currentUser } from '@/auth';
import { Workspace } from '../../../workspace';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [user, { id }] = await Promise.all([currentUser(), params]);
  return <Workspace user={user && { name: user.name, email: user.email, image: user.image }} projectId={id} />;
}
