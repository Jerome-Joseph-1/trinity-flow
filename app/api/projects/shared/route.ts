import { NextResponse } from 'next/server';
import { sharedWithMe } from '@/lib/members';
import { withUser } from '@/lib/server';

// Boards other people invited this account to.
export const GET = () => withUser(async (user) => NextResponse.json({ items: await sharedWithMe(user) }));
