'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Orbits } from './identity';
import { request, RequestError } from '@/shared/api/httpClient';

export default function Login() {
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setMessage('');
    try {
      await request(forgot ? '/auth/forgot-password' : '/auth/login', data);
      if (forgot) setMessage('Если аккаунт существует, на почту придёт ссылка для смены пароля.');
      else window.location.replace('/cabinet');
    } catch (err) {
      setMessage(
        err instanceof RequestError
          ? err.status === 401
            ? 'Неверный адрес или пароль.'
            : err.message
          : 'Ошибка соединения',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="welcome">
      <section className="intro">
        <Orbits />
        <p className="eyebrow">Цифровое наследие</p>
        <h1>
          Сохраните то, что <br />
          имеет значение.
        </h1>
        <p>Оставьте сообщение близкому человеку. Назначьте трёх верификаторов и выберите получателя.</p>
        <strong>
          <ShieldCheck /> Два подтверждения и 24 часа на отмену
        </strong>
      </section>
      <form onSubmit={submit} className="login stack">
        <h2>{forgot ? 'Восстановление доступа' : 'Вход в кабинет'}</h2>
        <p>
          {forgot
            ? 'Смена пароля не восстанавливает ключи от сейфов.'
            : 'Закрытая бета. Используйте вымышленный адрес и тестовый пароль.'}
        </p>
        <label>
          Электронная почта
          <input autoComplete="email" type="email" name="email" required placeholder="name@example.com" />
        </label>
        {!forgot && (
          <label>
            Пароль
            <input
              autoComplete="current-password"
              type="password"
              name="password"
              required
              placeholder="Введите пароль"
            />
          </label>
        )}
        {message && <p role="status">{message}</p>}
        <button className="primary" disabled={busy}>
          {forgot ? 'Отправить ссылку' : 'Войти'}
          <ArrowRight />
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            setForgot(!forgot);
            setMessage('');
          }}
        >
          {forgot ? 'Назад ко входу' : 'Забыли пароль?'}
        </button>
        <Link href="/register" className="secondary">
          Создать аккаунт
        </Link>
      </form>
    </div>
  );
}
