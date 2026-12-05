import type { Metadata } from 'next';
export const metadata: Metadata = { title: { absolute: 'Askedin Flow' }, robots: { index: false } };
import { notFound } from 'next/navigation';
import { currentUser, forClient } from '@/auth';
import { sharedProject } from '@/lib/server';
import { mapImageSrcs, type Project } from '@/lib/types';
import { Workspace } from '../../workspace';

export default async function SharedPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [data, user] = await Promise.all([sharedProject(code), currentUser()]);
  if (!data) notFound();
  // Images are served to viewers through the share code.
  const project: Project = { ...data, nodes: data.nodes.map((n: Project['nodes'][number]) =>
    ({ ...n, data: mapImageSrcs(n.data, (src) => (src.startsWith('/api/images/') ? `${src}?share=${code}` : src)) })) };
  return <Workspace user={forClient(user)} shared={{ code, project }} />;
}
