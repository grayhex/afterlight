'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { CryptoDecryptError, CryptoFormatError } from '@/lib/vault-crypto';
import { RequestError } from '@/shared/api/httpClient';

function describe(error: unknown) {
  if (error instanceof CryptoDecryptError || error instanceof CryptoFormatError)
    return 'Неверный код или повреждённые данные.';
  if (error instanceof RequestError && error.status === 409) return error.message;
  if (error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException))
    return error.message;
  return 'Не удалось выполнить действие. Проверьте соединение и повторите попытку.';
}

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function run(action: () => Promise<void>, success = '') {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
    } catch (e) {
      setError(describe(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    status: (
      <>
        {error && <p role="alert">{error}</p>}
        {message && (
          <p role="status" className="success">
            {message}
          </p>
        )}
      </>
    ),
  };
}

// Ignore responses from the previous selection. Refresh in place to keep unfinished forms intact.
export function useResource<T>(key: string, fetcher: (key: string) => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    let disposed = false;
    void fetcher(key).then(
      (data) => {
        if (!disposed) setResult({ key, data });
      },
      (error) => {
        if (!disposed) setResult({ key, error: describe(error) });
      },
    );
    return () => {
      disposed = true;
    };
  }, [key, fetcher, revision]);
  const current = result?.key === key ? result : undefined;
  const placeholder = current?.error ? (
    <p role="alert">
      {current.error}{' '}
      <button className="link" onClick={refresh}>
        Повторить
      </button>{' '}
      <Link href="/">Войти</Link>
    </p>
  ) : (
    <p role="status" className="empty">
      Загружаем…
    </p>
  );
  return { data: current?.data, refresh, placeholder };
}

export function Modal({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="modal"
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="row">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon" aria-label="Закрыть" onClick={close} disabled={busy}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
