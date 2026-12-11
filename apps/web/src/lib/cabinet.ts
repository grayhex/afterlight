import type { components } from '@/api';
import { request } from '@/shared/api/httpClient';
import {
  encryptText,
  generateKey,
  keyFingerprint,
  unwrapDekForOwner,
  wrapDekForOwner,
  wrapDekForRecipient,
} from './vault-crypto';

type Schema = components['schemas'];
export type Vault = Schema['VaultDto'];
export type EventSummary = Schema['EventSummaryDto'];
export type Assignment = Schema['AssignmentDto'];
export type Member = Schema['VerifierMemberDto'];
export type Recipient = Schema['RecipientDto'];
export type Block = Schema['BlockDto'];
export type Detail = Schema['BlockDetailDto'];
type Grant = Schema['BlockRecipientDto'];

export const states = {
  Submitted: 'Ожидает голосов',
  Confirming: 'Ожидает голосов',
  Grace: 'Период отмены',
  Disputed: 'Спор',
  Cancelled: 'Отменено',
  Rejected: 'Отклонено',
  Finalized: 'Передача завершена',
};

export function active(event?: EventSummary | null) {
  return !!event && ['Submitted', 'Confirming', 'Grace', 'Disputed'].includes(event.state);
}

export const date = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export async function myVaults() {
  const items: Vault[] = [];
  let page: Vault[];
  do {
    const cursor = items.at(-1)?.id;
    page = await request<Vault[]>('/vaults?limit=100' + (cursor ? '&cursor=' + cursor : ''));
    items.push(...page);
  } while (page.length === 100);
  return items;
}

export async function details(id: string) {
  const query = '?vault_id=' + id;
  const [members, events, blocks, recipients] = await Promise.all([
    request<Member[]>('/verifiers' + query),
    request<EventSummary[]>('/verification-events' + query),
    request<Block[]>('/blocks' + query),
    request<Recipient[]>('/recipients' + query),
  ]);
  const block = blocks[0];
  const grants = block ? await request<Grant[]>('/blocks/' + block.id + '/recipients') : [];
  const verifiers = members.filter((m) => m.role === 'Verifier' && m.status !== 'Revoked');
  const live = active(events[0]);
  return { verifiers, events, block, recipients, grants, live, multiple: blocks.length > 1 };
}

export type Details = Awaited<ReturnType<typeof details>>;

export function canStart(vault: Vault, data: Details) {
  const { block, grants, live, verifiers, multiple } = data;
  return (
    vault.status === 'Active' &&
    !live &&
    !multiple &&
    !!block &&
    grants.length === 1 &&
    grants[0].wrap_valid &&
    !verifiers.some((m) => m.email === grants[0].contact) &&
    verifiers.filter((m) => m.status === 'Active').length >= vault.maxVerifiers
  );
}

// No plaintext or owner key is included in either request body.
export async function addMessage(vaultId: string, key: CryptoKey, text: string) {
  const dek = await generateKey();
  const id = crypto.randomUUID();
  const body = {
    id,
    vault_id: vaultId,
    type: 'text' as const,
    ciphertext: await encryptText(dek, text, vaultId, id),
    dek_wrapped: await wrapDekForOwner(key, dek, vaultId, id),
  };
  await request('/blocks', body);
}

export async function grantAccess(block: Block, key: CryptoKey, person: Recipient, fingerprint: string) {
  const hash = fingerprint.toLowerCase().replace(/[\s:]/g, '');
  if (
    !person.public_key ||
    hash !== person.key_fingerprint ||
    (await keyFingerprint(person.public_key)) !== hash
  ) {
    throw new Error('Отпечатки не совпадают. Проверьте ключ с получателем по независимому каналу.');
  }
  const dek = await unwrapDekForOwner(key, block.dek_wrapped, block.vault_id, block.id);
  const wrapped = await wrapDekForRecipient(dek, person.public_key, block.vault_id, block.id);
  await request('/recipients/' + person.id + '/confirm-key', { key_fingerprint: hash });
  await request('/blocks/' + block.id + '/recipients', {
    recipient_id: person.id,
    key_fingerprint: hash,
    dek_wrapped_for_recipient: wrapped,
  } satisfies Schema['AssignRecipientDto']);
}
