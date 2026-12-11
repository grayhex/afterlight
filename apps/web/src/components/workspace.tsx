'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronRight,
  CircleHelp,
  FileText,
  House,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
  SquarePlus,
  Users,
  X,
} from 'lucide-react';
import { Brand, Theme } from './identity';
import { request } from '@/shared/api/httpClient';
import type { Session } from '@/lib/session';

const navigation = [
  ['/cabinet', House, 'Личный кабинет'],
  ['/cabinet/vaults', SquarePlus, 'Мои сейфы'],
  ['/cabinet/verification', Users, 'Верификаторы'],
  ['/my-key', KeyRound, 'Мой ключ'],
  ['/received', Inbox, 'Мне передано'],
  ['/cabinet/help', CircleHelp, 'Помощь'],
  ['/policies', FileText, 'Политики'],
] as const;

export function initials(text: string) {
  const parts = text.trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : text.slice(0, 2)).toUpperCase();
}

export default function Workspace({ user, children }: { user: Session; children: React.ReactNode }) {
  const path = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const label = user.name?.trim() || user.email;
  const avatar = (
    <span className="avatar" title={user.email}>
      {initials(label)}
    </span>
  );
  const current = navigation.find(([href]) => href === path)?.[2] ?? 'Сейф';

  async function account(action: 'logout' | 'resend-verification') {
    setBusy(true);
    try {
      await request('/auth/' + action, {});
      if (action === 'logout') window.location.replace('/');
      else setNotice('Проверьте почту. Повторные письма отправляются не чаще раза в минуту.');
    } catch {
      setNotice('Ошибка запроса. Обновите страницу и повторите.');
    } finally {
      setBusy(false);
    }
  }

  const sidebar = (
    <div className="sidebar">
      <Link className="wordmark" href="/cabinet" onClick={() => drawer.current?.close()}>
        <Brand />
        <small>Цифровое наследие</small>
      </Link>
      <nav aria-label="Кабинет">
        {navigation.map(([href, Icon, title], i) => (
          <div key={href}>
            {i === 0 && <p className="eyebrow">Пространство</p>}
            {i === 5 && <p className="eyebrow">Информация</p>}
            <Link
              href={href}
              onClick={() => drawer.current?.close()}
              aria-current={path === href ? 'page' : undefined}
            >
              <Icon />
              {title}
            </Link>
          </div>
        ))}
      </nav>
      <div className="privacy">
        <strong>
          <ShieldCheck /> Приватность
        </strong>
        Бета-версия. Используйте только вымышленные данные.
      </div>
      <div className="profile">
        {avatar}
        <div>
          <b title={label}>{label}</b>
          <small title={user.email}>{user.email}</small>
        </div>
        <button
          title="Выйти"
          aria-label="Выйти"
          disabled={busy}
          onClick={() => {
            drawer.current?.close();
            void account('logout');
          }}
        >
          <LogOut />
        </button>
      </div>
    </div>
  );

  return (
    <div className="workspace">
      <aside>{sidebar}</aside>
      <dialog className="drawer" ref={drawer}>
        <button className="close" aria-label="Закрыть меню" onClick={() => drawer.current?.close()}>
          <X />
        </button>
        {sidebar}
      </dialog>
      <div className="canvas">
        <header className="topbar">
          <button className="toggle" aria-label="Меню" onClick={() => drawer.current?.showModal()}>
            <Menu />
          </button>
          <Link href="/cabinet">Личный кабинет</Link>
          <ChevronRight />
          <strong>{path === '/cabinet' ? 'Обзор' : current}</strong>
          <Theme />
          {avatar}
        </header>
        <main className="content">
          {!user.email_verified && (
            <div className="notice">
              Подтвердите адрес {user.email}, затем обновите страницу.
              <button className="link" disabled={busy} onClick={() => account('resend-verification')}>
                Получить письмо ещё раз
              </button>
              <button className="link" onClick={() => location.reload()}>
                Обновить
              </button>
            </div>
          )}
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          {children}
        </main>
        <footer>
          <span>Afterlight / Цифровое наследие</span>
          <span>
            <Link href="/policies">Политика конфиденциальности</Link> · <Link href="/contacts">Контакты</Link>
          </span>
        </footer>
      </div>
    </div>
  );
}
