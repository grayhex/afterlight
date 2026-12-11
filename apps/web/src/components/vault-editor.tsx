'use client';

import { useState } from 'react';
import { Check, Download, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import { request } from '@/shared/api/httpClient';
import { type Vault, type Details, type Detail, addMessage, canStart, grantAccess } from '@/lib/cabinet';
import {
  decryptText,
  generateKey,
  generateRecoveryCode,
  unwrapDekForOwner,
  unwrapVaultKey,
  wrapVaultKey,
} from '@/lib/vault-crypto';
import { EventInfo, Members } from './verification';
import { useAction, Modal } from './actions';

type Props = {
  vault: Vault;
  data: Details;
  refresh: () => void;
  close: () => void;
  owner: string;
};

export function VaultEditor({ vault, data, refresh, close, owner }: Props) {
  const { block, recipients, grants, verifiers, live, events } = data;
  const [key, setKey] = useState<CryptoKey>();
  const [code, setCode] = useState('');
  const [saved, setSaved] = useState('');
  const [draft, setDraft] = useState('');
  const [text, setText] = useState<string>();
  const [email, setEmail] = useState('');
  const [fingerprint, setFingerprint] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const { busy, run, status } = useAction();
  const configured = vault.mkWrapped?.startsWith('v1.');
  const closed = vault.status === 'Released' || vault.status === 'Closed';
  const locked = live || closed;
  const grant = grants[0];
  const person = recipients.find((r) => r.id === (grant?.recipient_id || recipientId)) || recipients[0];
  const ready = canStart(vault, data);
  const allowed = !data.multiple && grants.length <= 1;
  const memberCount = verifiers.filter((m) => m.status === 'Active').length;
  const progress = [!!configured, !!block, !!grant?.wrap_valid, memberCount >= vault.maxVerifiers];

  async function unlock() {
    if (configured && vault.mkWrapped) {
      setKey(await unwrapVaultKey(vault.mkWrapped, saved, vault.id));
    } else {
      if (!code || code !== saved.trim()) throw new Error('Повторите сохранённый код целиком.');
      const mk = await generateKey();
      const wrapped = await wrapVaultKey(mk, code, vault.id);
      await request('/vaults/' + vault.id + '/key', { mk_wrapped: wrapped }, 'PUT');
      setKey(mk);
      setCode('');
      refresh();
    }
    setSaved('');
  }

  async function createBlock() {
    if (!key || !draft.trim()) throw new Error('Введите сообщение.');
    if (new TextEncoder().encode(draft).length > 44000)
      throw new Error('Текст должен занимать не более 44 000 байт.');
    await addMessage(vault.id, key, draft);
    setDraft('');
    refresh();
  }

  async function read() {
    if (!key) return;
    const full = await request<Detail>('/blocks/' + block.id);
    if (!full.ciphertext) throw new Error('В этом сообщении нет зашифрованного текста.');
    const dek = await unwrapDekForOwner(key, full.dek_wrapped, vault.id, block.id);
    setText(await decryptText(dek, full.ciphertext, vault.id, block.id));
  }

  async function inviteRecipient() {
    const contact = email.trim().toLowerCase();
    if (contact === owner || verifiers.some((m) => m.email === contact))
      throw new Error('Для получателя нужен отдельный адрес.');
    const added = await request<{ id: string }>('/recipients', { vault_id: vault.id, contact });
    setRecipientId(added.id);
    setFingerprint('');
    setEmail('');
    refresh();
  }

  async function prepare() {
    if (!key) throw new Error('Сначала откройте сейф кодом.');
    await grantAccess(block, key, person, fingerprint);
    setFingerprint('');
    refresh();
  }

  function changeEvent() {
    if (
      !window.confirm(
        live
          ? 'Остановить передачу? Голоса будут сброшены.'
          : 'Начать проверку? После кворума и отсрочки получателю станет доступно сообщение. Вернуть полученную копию нельзя.',
      )
    )
      return;
    void run(async () => {
      if (live) await request('/verification-events/' + events[0].id + '/cancel', {});
      else await request('/verification-events', { vault_id: vault.id });
      refresh();
    });
  }

  function leave() {
    if (draft && !window.confirm('Закрыть без сохранения введённого текста?')) return;
    close();
  }

  return (
    <Modal title={vault.name} close={leave} busy={busy}>
      <div className="stack editor">
        <div className="row">
          <p>
            Сейф · {vault.id.slice(0, 8)} ·{' '}
            {ready ? 'Готов к проверке' : closed ? 'Завершён' : live ? 'Идёт проверка' : 'Черновик'}
          </p>
          <button className="link" disabled={busy} onClick={refresh}>
            <RefreshCw /> Обновить
          </button>
        </div>
        <ol className="steps">
          {['Код', 'Текст', 'Получатель', 'Верификаторы'].map((name, i) => (
            <li key={name} className={progress[i] ? 'done' : ''}>
              {progress[i] ? <Check /> : i + 1} {name}
            </li>
          ))}
        </ol>
        {events[0] && (
          <div className="task">
            <h3>
              <ShieldCheck />
              Последняя проверка
            </h3>
            <EventInfo event={events[0]} />
            {live && (
              <button className="primary" disabled={busy} onClick={changeEvent}>
                Я жив · отменить передачу
              </button>
            )}
          </div>
        )}
        {!allowed && (
          <p role="alert">
            В этом сейфе несколько блоков или назначений. Бета поддерживает одно сообщение и одного получателя. Для
            проверки создайте новый сейф.
          </p>
        )}
        {allowed && (
          <>
            <section>
              <h3>
                <LockKeyhole />
                Код сейфа
              </h3>
              {key ? (
                <div className="row">
                  <span className="success">Сейф открыт до закрытия окна</span>
                  <button
                    className="link"
                    onClick={() => {
                      setText(undefined);
                      setKey(undefined);
                    }}
                    disabled={busy}
                  >
                    Заблокировать
                  </button>
                </div>
              ) : (
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(unlock);
                  }}
                >
                  {!configured && (
                    <>
                      <p>
                        Сохраните код отдельно. Без него нельзя прочитать или передать сообщение. Смена пароля не
                        вернёт доступ.
                      </p>
                      {!code ? (
                        <button type="button" className="primary" onClick={() => setCode(generateRecoveryCode())}>
                          Создать код сейфа
                        </button>
                      ) : (
                        <>
                          <code data-testid="recovery">{code}</code>
                          <a
                            className="secondary"
                            href={'data:text/plain;charset=utf-8,' + encodeURIComponent(code)}
                            download={'afterlight-' + vault.id + '.txt'}
                          >
                            <Download />
                            Скачать код
                          </a>
                        </>
                      )}
                    </>
                  )}
                  {(code || configured) && (
                    <>
                      <label>
                        {configured ? 'Введите код сейфа' : 'Повторите сохранённый код'}
                        <input
                          required
                          type="password"
                          autoComplete="off"
                          value={saved}
                          onChange={(e) => setSaved(e.target.value)}
                        />
                      </label>
                      <button className="primary" disabled={busy}>
                        {configured ? 'Открыть кодом' : 'Подтвердить код'}
                      </button>
                    </>
                  )}
                </form>
              )}
            </section>
            {(key || block) && (
              <section>
                <h3>Текстовое сообщение</h3>
                {block ? (
                  <>
                    <p>Зашифровано в браузере · {block.size} байт</p>
                    {text !== undefined && <pre>{text}</pre>}
                    <div className="buttons">
                      {key && (
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => (text !== undefined ? setText(undefined) : run(read))}
                        >
                          {text !== undefined ? 'Скрыть' : 'Прочитать'}
                        </button>
                      )}
                      {key && !locked && (
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm('Удалить сообщение и его назначение? Это действие необратимо.'))
                              void run(async () => {
                                await request('/blocks/' + block.id, undefined, 'DELETE');
                                setText(undefined);
                                refresh();
                              });
                          }}
                        >
                          Удалить текст
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  !locked && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(createBlock);
                      }}
                    >
                      <label>
                        Сообщение получателю
                        <textarea
                          rows={4}
                          placeholder="Только вымышленные данные"
                          required
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                        />
                      </label>
                      <button className="primary" disabled={busy}>
                        Зашифровать и сохранить
                      </button>
                    </form>
                  )
                )}
              </section>
            )}
            {block && (
              <section>
                <h3>Получатель</h3>
                {person && (
                  <div className="row">
                    <b>{person.contact}</b>
                    <span className={'badge ' + (grant?.wrap_valid ? 'positive' : '')}>
                      {grant?.wrap_valid
                        ? 'Доступ подготовлен'
                        : person.key_status === 'Invited'
                          ? 'Ожидает ключ'
                          : 'Нужна сверка'}
                    </span>
                  </div>
                )}
                {!grant && !locked && (
                  <details open={!person}>
                    <summary>{person ? 'Выбрать другой адрес' : 'Указать адрес'}</summary>
                    {recipients.length > 1 && (
                      <select
                        aria-label="Получатель"
                        value={person.id}
                        onChange={(e) => {
                          setRecipientId(e.target.value);
                          setFingerprint('');
                        }}
                      >
                        {recipients.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.contact}
                          </option>
                        ))}
                      </select>
                    )}
                    <form
                      className="invite"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(inviteRecipient);
                      }}
                    >
                      <input
                        type="email"
                        required
                        aria-label="Адрес получателя"
                        placeholder="Адрес получателя"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <button className="secondary" disabled={busy}>
                        Добавить получателя
                      </button>
                    </form>
                  </details>
                )}
                {person &&
                  !grant?.wrap_valid &&
                  (person.key_status === 'Invited' ? (
                    <p>
                      Получателю нужно подтвердить адрес и заявить ключ в разделе «Мой ключ». Затем нажмите
                      «Обновить».
                    </p>
                  ) : (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(prepare);
                      }}
                    >
                      <p>
                        Получите отпечаток лично или по независимому каналу. Не запрашивайте код, пароль или файл
                        ключа.
                      </p>
                      <label>
                        Отпечаток от получателя
                        <input
                          required
                          autoComplete="off"
                          value={fingerprint}
                          onChange={(e) => setFingerprint(e.target.value)}
                        />
                      </label>
                      <button className="primary" disabled={busy || !key}>
                        Сверить и подготовить доступ
                      </button>
                      {!key && <p>Для подготовки доступа откройте сейф кодом.</p>}
                    </form>
                  ))}
              </section>
            )}
            <section>
              <h3>
                Верификаторы · {memberCount} из {vault.maxVerifiers}
              </h3>
              <Members
                vault={vault}
                members={verifiers}
                contacts={recipients.map((r) => r.contact)}
                locked={locked}
                owner={owner}
                refresh={refresh}
              />
            </section>
            {!locked && (
              <section>
                <h3>Условия передачи</h3>
                <p>
                  Нужно подтверждений: {vault.quorumThreshold} из {vault.maxVerifiers}. Отсрочка:{' '}
                  {vault.graceHours} ч. Верификатор может начать процесс после {vault.heartbeatTimeoutDays} дней
                  неактивности владельца. Новый вход владельца отменит проверку до завершения.
                </p>
                <button className="primary" disabled={busy || !ready} onClick={changeEvent}>
                  Начать проверку
                </button>
              </section>
            )}
          </>
        )}
        <div className="feedback">{status}</div>
      </div>
    </Modal>
  );
}
