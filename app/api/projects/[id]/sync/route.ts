import { syncBoard } from '@/lib/boards';
import { withUser } from '@/lib/server';

type Ctx = { params: Promise<{ id: string }> };

// Binary sync exchange for a board's document: see syncBoard.
export const POST = async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = new Uint8Array(await req.arrayBuffer());
  return withUser((user) => syncBoard(user, id, body));
};
