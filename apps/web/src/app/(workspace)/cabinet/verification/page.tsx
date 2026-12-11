import Cabinet from '@/components/cabinet';
import { session } from '@/lib/session';

export default async function Page() {
  const user = await session();
  return user && <Cabinet user={user} mode="verification"/>;
}
