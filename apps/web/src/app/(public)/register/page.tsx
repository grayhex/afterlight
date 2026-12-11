'use client';

import Link from 'next/link';
import { useState } from 'react';
import { request, RequestError } from '@/shared/api/httpClient';
import { useAction } from '@/components/actions';

export default function Register() {
  const [done, setDone] = useState(false);
  const { run, busy, status } = useAction();
  async function submit(form: FormData) {
    const name = String(form.get('name')).trim();
    if (!name) throw new Error('Укажите имя.');
    try {
      await request('/auth/register', {
        name,
        phone: '',
        email: form.get('email'),
        password: form.get('password'),
      });
      setDone(true);
    } catch (e) {
      if (e instanceof RequestError && e.status === 409)
        throw new Error('Адрес уже зарегистрирован. Войдите или восстановите пароль.');
      throw e;
    }
  }
  if (done)
    return (
      <article className="stack">
        <h1>Проверьте почту</h1>
        <p>Откройте ссылку из письма в течение 24 часов. На локальном стенде письма находятся в Mailpit.</p>
        <Link className="primary" href="/">
          Перейти ко входу
        </Link>
      </article>
    );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => submit(new FormData(e.currentTarget)));
      }}
    >
      <h1>Регистрация</h1>
      <p>Используйте вымышленные данные. Локальная тестовая почта общая для всех участников.</p>
      <label>
        Имя
        <input name="name" placeholder="Имя" required maxLength={60} />
      </label>
      <label>
        Электронная почта
        <input name="email" placeholder="name@example.com" autoComplete="email" type="email" required />
      </label>
      <label>
        Пароль
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={200}
          placeholder="Не короче 8 символов"
        />
      </label>
      <label className="consent">
        <input type="checkbox" required />{' '}
        <span>
          Я ознакомился с{' '}
          <Link href="/policies" target="_blank">
            условиями тестирования
          </Link>
        </span>
      </label>
      {status}
      <button className="primary" disabled={busy}>
        Зарегистрироваться
      </button>
    </form>
  );
}
