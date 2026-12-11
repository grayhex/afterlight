'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  FileText,
  Heart,
  KeyRound,
  LockKeyhole,
  Plus,
  RefreshCw,
  SquarePlus,
  Users,
} from 'lucide-react';
import { request } from '@/shared/api/httpClient';
import { type Vault, details, myVaults } from '@/lib/cabinet';
import type { Session } from '@/lib/session';
import { Hero } from './identity';
import { Modal, useAction, useResource } from './actions';
import { VaultEditor } from './vault-editor';
import { Assignments, Members } from './verification';

const status = {
  Active: 'Закрыт',
  Triggered: 'Проверка',
  PendingGrace: 'Идёт отсрочка',
  Released: 'Передан',
  Closed: 'Завершён',
};
const icons = [FileText, Heart, KeyRound];

function Create({ close, created }: { close: () => void; created: (vault: Vault) => void }) {
  const { busy, run, status } = useAction();
  return (
    <Modal title="Создать сейф" close={close} busy={busy}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(async () => {
            const name = String(form.get('name')).trim();
            if (!name) throw new Error('Укажите название сейфа.');
            const description = String(form.get('description')).trim();
            created(await request<Vault>('/vaults', { name, description }));
          });
        }}
      >
        <p>Название и описание видны серверу. Не указывайте в них секреты.</p>
        <label>
          Название сейфа
          <input autoFocus name="name" required maxLength={120} placeholder="Личные документы" />
        </label>
        <label>
          Описание
          <textarea name="description" rows={2} maxLength={500} placeholder="По желанию" />
        </label>
        <p>Одно сообщение · Один получатель · Три верификатора</p>
        {status}
        <button className="primary" disabled={busy}>
          Создать и настроить
        </button>
      </form>
    </Modal>
  );
}

type Mode = 'overview' | 'vaults' | 'verification';

export default function Cabinet({ user, mode }: { user: Session; mode: Mode }) {
  const [selection, select] = useState('');
  const [creating, create] = useState(false);
  const [editing, edit] = useState(false);
  const { data: vaults, refresh, placeholder } = useResource('vaults', myVaults);
  const selected = vaults?.find((v) => v.id === selection) ?? vaults?.[0];
  const overview = mode === 'overview';
  const visible = overview ? vaults?.slice(0, 3) : vaults;
  const title = overview ? 'Ваше цифровое наследие' : mode === 'vaults' ? 'Мои сейфы' : 'Верификаторы';

  return (
    <>
      <div className="title row">
        <h1>{title}</h1>
        <button className="primary" disabled={!user.email_verified} onClick={() => create(true)}>
          <Plus />
          Создать сейф
        </button>
      </div>
      {overview && <Hero />}
      {!vaults && placeholder}
      {vaults && mode !== 'verification' && (
        <>
          {overview && (
            <div className="section-title row">
              <h2>
                Мои сейфы <span className="count">{vaults.length}</span>
              </h2>
              <Link href="/cabinet/vaults" className="link">
                Все сейфы <ArrowRight />
              </Link>
            </div>
          )}
          {vaults.length === 0 && (
            <section className="panel first">
              <span className="tile">
                <SquarePlus />
              </span>
              <div>
                <h3>Ваш первый сейф</h3>
                <p>Начните с названия. После создания сохраните код сейфа и добавьте сообщение.</p>
              </div>
              {user.email_verified && (
                <button className="secondary" onClick={() => create(true)}>
                  Начать <ArrowRight />
                </button>
              )}
            </section>
          )}
          <div className="cards">
            {visible?.map((v, i) => {
              const Icon = icons[i % icons.length];
              return (
                <button
                  key={v.id}
                  className={'vault ' + (v === selected ? 'selected' : '')}
                  onClick={() => {
                    select(v.id);
                    edit(true);
                  }}
                >
                  <span className="tile">
                    <Icon />
                  </span>
                  <b>{v.name}</b>
                  <span className="subtitle">{v.description || 'Текстовое сообщение'}</span>
                  <span className="row">
                    <span>
                      <LockKeyhole />
                      {v.status === 'Active' && !v.mkWrapped ? 'Черновик' : status[v.status]}
                    </span>
                    <strong>
                      {v.status === 'Active' ? 'Настроить' : 'Открыть'} <ArrowRight />
                    </strong>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="panels">
        {selected && vaults ? (
          <Selected
            key={selected.id}
            vault={selected}
            vaults={vaults}
            select={select}
            user={user}
            editing={editing}
            edit={edit}
            reload={refresh}
          />
        ) : (
          <section className="panel">
            <div className="panel-heading">
              <h2>Верификаторы</h2>
            </div>
            <div className="empty">
              <Users />
              <h3>Пока нет участников</h3>
              <p>После создания сейфа пригласите трёх человек по электронной почте.</p>
            </div>
          </section>
        )}
        <Assignments />
      </div>
      {creating && (
        <Create
          close={() => create(false)}
          created={(vault) => {
            create(false);
            select(vault.id);
            refresh();
            edit(true);
          }}
        />
      )}
    </>
  );
}

function Selected({
  vault,
  vaults,
  select,
  editing,
  edit,
  user,
  reload,
}: {
  vault: Vault;
  vaults: Vault[];
  select: (id: string) => void;
  editing: boolean;
  edit: (open: boolean) => void;
  user: Session;
  reload: () => void;
}) {
  const { data, refresh, placeholder } = useResource(vault.id, details);
  const update = () => {
    refresh();
    reload();
  };
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Верификаторы</h2>
          <p>Доверенные лица для выбранного сейфа</p>
        </div>
        <div className="select-vault">
          <button className="icon" title="Обновить участников" aria-label="Обновить участников" onClick={update}>
            <RefreshCw />
          </button>
          <label>
            <SquarePlus />
            <select aria-label="Выбрать сейф" value={vault.id} onChange={(e) => select(e.target.value)}>
              {vaults.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {!data ? (
        placeholder
      ) : (
        <>
          <Members
            owner={user.email}
            contacts={data.recipients.map((r) => r.contact)}
            vault={vault}
            members={data.verifiers}
            locked={data.live || vault.status !== 'Active'}
            refresh={refresh}
          />
          {editing && (
            <VaultEditor vault={vault} data={data} refresh={update} close={() => edit(false)} owner={user.email} />
          )}
        </>
      )}
      {(data?.live || !vault.mkWrapped) && (
        <button className="link resume" onClick={() => edit(true)}>
          {data?.live ? 'Проверка и отмена' : 'Продолжить настройку'} <ArrowRight />
        </button>
      )}
    </section>
  );
}
