/** D5. Одинаковый порог для отображения и для проверки в транзакции запуска. */
export function verifierEligibleAt(
  vault: { createdAt: Date; heartbeatTimeoutDays: number },
  ping?: Date | null,
  login?: Date | null,
) {
  const last = Math.max(vault.createdAt.getTime(), ping?.getTime() ?? 0, login?.getTime() ?? 0);
  return new Date(last + vault.heartbeatTimeoutDays * 86_400_000);
}
