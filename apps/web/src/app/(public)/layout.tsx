import Link from 'next/link';
import { Brand, Theme } from '@/components/identity';
import { session } from '@/lib/session';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await session();
  const port = process.env.BETA_INBOX_PORT;
  return (
    <div className="public">
      <header>
        <Link href="/">
          <Brand />
        </Link>
        <Theme />
        <Link className="secondary" href={user ? '/cabinet' : '/'}>
          {user ? 'В кабинет' : 'Войти'}
        </Link>
      </header>
      <main>{children}</main>
      <footer>
        <span>Бета · Только вымышленные данные</span>
        {port && (
          <a href={'http://localhost:' + port} target="_blank" rel="noreferrer">
            Тестовая почта Mailpit
          </a>
        )}
        <Link href="/policies">Приватность и условия</Link>
      </footer>
    </div>
  );
}
