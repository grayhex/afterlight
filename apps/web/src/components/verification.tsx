'use client';

import { useEffect, useState } from 'react';
import { Check, CircleHelp, Mail, Plus, RefreshCw, ShieldCheck, UserMinus, X } from 'lucide-react';
import { request } from '@/shared/api/httpClient';
import { type Assignment, type EventSummary, type Member, type Vault, active, date, states } from '@/lib/cabinet';
import { Modal, useAction, useResource } from './actions';
import { initials } from './workspace';

function loadAssignments() {
  return request<Assignment[]>('/verification-events/assignments').then((list) =>
    list.map((task) => ({ ...task, eligible: Date.now() >= Date.parse(task.eligibleAt) })),
  );
}

export function EventInfo({ event }: { event: EventSummary }) {
  const progress = Math.min((event.confirmsCount / event.quorumRequired) * 100, 100);
  return (
    <>
      <div className="row">
        <span className={'badge ' + (event.state === 'Finalized' ? 'positive' : '')}>{states[event.state]}</span>
        <small>ID: {event.id.slice(0, 8)}</small>
      </div>
      <div className="row">
        <span>
          Подтверждения: {event.confirmsCount} из {event.quorumRequired}
        </span>
        <span>Отказы: {event.deniesCount}</span>
      </div>
      <div className="meter">
        <div style={{ width: progress + '%' }} />
      </div>
      <p>
        Начало: {date(event.createdAt)} · Отсрочка: {event.graceHours} ч
      </p>
      {event.state === 'Grace' && event.graceUntil && <strong>Передача не раньше {date(event.graceUntil)}</strong>}
      {event.state === 'Disputed' && event.disputedUntil && (
        <strong>Передача остановлена. Закрытие спора {date(event.disputedUntil)}</strong>
      )}
    </>
  );
}

function Task({ task, refresh }: { task: Assignment & { eligible: boolean }; refresh: () => void }) {
  const [action, setAction] = useState<'confirm' | 'deny' | 'start'>();
  const { run, busy, status } = useAction();
  const { event, myVote } = task;
  const voting = event?.state === 'Submitted' || event?.state === 'Confirming';
  const canInitiate = !active(event) && event?.state !== 'Finalized';
  const labels = { confirm: 'Подтвердить', deny: 'Отклонить', start: 'Начать проверку' };
  const dismiss = () => setAction(undefined);
  async function act() {
    if (!action) return;
    dismiss();
    await run(async () => {
      if (action === 'start') await request('/verification-events', { vault_id: task.vaultId });
      else await request('/verification-events/' + event!.id + '/' + action, {});
      refresh();
    }, 'Решение принято.');
  }
  return (
    <article className="task">
      <h3>
        <ShieldCheck />
        {task.ownerName || 'Сейф'} · {task.vaultId.slice(0, 8)}
      </h3>
      {event && <EventInfo event={event} />}
      {myVote && <b>Ваш голос: {myVote === 'Confirm' ? 'За' : 'Против'}</b>}
      {canInitiate && (
        <>
          <p>
            Запуск при отсутствии активности владельца с {date(task.eligibleAt)}. Нужно голосов: {task.quorum}.
          </p>
          <button className="secondary" disabled={busy || !task.eligible} onClick={() => setAction('start')}>
            Начать проверку
          </button>
        </>
      )}
      {(voting || event?.state === 'Grace') && (
        <div className="buttons">
          {voting && (
            <button
              className="primary"
              disabled={busy || myVote === 'Confirm'}
              onClick={() => setAction('confirm')}
            >
              <Check />
              Подтвердить
            </button>
          )}
          <button className="secondary" disabled={busy || myVote === 'Deny'} onClick={() => setAction('deny')}>
            <X />
            Отклонить
          </button>
        </div>
      )}
      {action && (
        <Modal title={labels[action] + '?'} close={dismiss}>
          <div className="stack">
            <p>
              {action === 'start'
                ? 'Участникам придут уведомления. Для передачи понадобятся независимые голоса.'
                : action === 'confirm'
                  ? 'Подтверждайте только проверенное событие. После кворума начнётся отсрочка перед передачей сообщения.'
                  : 'При наличии подтверждения возникнет спор. Передача остановится.'}
            </p>
            <button className="primary" onClick={act}>
              Да, {labels[action].toLowerCase()}
            </button>
          </div>
        </Modal>
      )}
      {status}
    </article>
  );
}

export function Assignments() {
  const { data, refresh, placeholder } = useResource('assignments', loadAssignments);
  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    return () => clearInterval(interval);
  }, [refresh]);
  const ordered = data?.slice().sort((a, b) => Number(active(b.event)) - Number(active(a.event)));
  return (
    <section className="panel tasks">
      <div className="panel-heading">
        <div>
          <h2>Кабинет верификатора</h2>
          <p>Запросы на подтверждение доступа</p>
        </div>
        <button className="icon" aria-label="Обновить запросы" onClick={refresh}>
          <RefreshCw />
        </button>
      </div>
      {!ordered ? (
        placeholder
      ) : ordered.length ? (
        ordered.map((task) => <Task key={task.vaultId} task={task} refresh={refresh} />)
      ) : (
        <div className="empty">
          <ShieldCheck />
          <h3>Запросов пока нет</h3>
          <p>Примите приглашение из письма, чтобы увидеть здесь назначенный вам сейф.</p>
        </div>
      )}
    </section>
  );
}

export function Members({
  vault,
  members,
  locked,
  refresh,
  contacts,
  owner,
}: {
  vault: Vault;
  members: Member[];
  locked: boolean;
  refresh: () => void;
  contacts: string[];
  owner: string;
}) {
  const [email, setEmail] = useState('');
  const action = useAction();
  async function invite() {
    const address = email.trim().toLowerCase();
    if (contacts.includes(address) || address === owner) throw new Error('Для каждой роли нужен отдельный адрес.');
    if (members.some((m) => m.email === address)) throw new Error('Участник уже приглашён.');
    await request('/verifiers/invitations', { email: address, vault_id: vault.id });
    setEmail('');
    refresh();
  }
  async function remove(member: Member) {
    if (!window.confirm('Отозвать доступ или приглашение для ' + member.email + '?')) return;
    await action.run(async () => {
      if (member.invitation_id)
        await request('/verifiers/invitations/' + member.invitation_id, undefined, 'DELETE');
      else await request('/verifiers/' + vault.id + '/' + member.user_id + '/revoke', {});
      refresh();
    });
  }

  return (
    <div className="members">
      {members.length ? (
        <table>
          <thead>
            <tr>
              <th>Участник</th>
              <th>Статус</th>
              <th aria-label="Действия" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.email}>
                <td>
                  <div>
                    <span className="avatar">{initials(m.name || m.email)}</span>
                    {m.email}
                  </div>
                </td>
                <td>
                  <span className={'badge ' + (m.status === 'Active' ? 'positive' : '')}>
                    {m.status === 'Active' ? 'Принято' : 'Ожидает принятия'}
                  </span>
                  {m.expires_at && <small>до {date(m.expires_at)}</small>}
                </td>
                <td>
                  {!locked && (
                    <button
                      className="icon"
                      aria-label={'Отозвать ' + m.email}
                      title="Отозвать"
                      disabled={action.busy}
                      onClick={() => remove(m)}
                    >
                      <UserMinus />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">
          <CircleHelp />
          Пригласите верификаторов. Им будет доступно голосование без чтения сообщения.
        </p>
      )}
      {action.status}
      {!locked && members.length < vault.maxVerifiers && (
        <form
          className="invite"
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(invite, 'Приглашение поставлено в очередь.');
          }}
        >
          <label>
            <Mail />
            <input
              aria-label="Электронная почта верификатора"
              type="email"
              required
              placeholder="Электронная почта верификатора"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button className="secondary" disabled={action.busy}>
            <Plus />
            Пригласить
          </button>
        </form>
      )}
    </div>
  );
}
