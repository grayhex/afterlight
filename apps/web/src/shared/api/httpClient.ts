export async function httpClient(path: string, init: RequestInit = {}) {
  const base = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');
  const response = await fetch(base + (path.startsWith('/') ? path : '/' + path), {
    credentials: 'include',
    method: 'GET',
    cache: 'no-store',
    ...init,
  });
  return response;
}

export class RequestError extends Error {
  constructor(public status: number) {
    super(
      (
        {
          400: 'Проверьте введённые данные.',
          401: 'Сессия истекла. Войдите заново.',
          403: 'Действие недоступно. Проверьте адрес почты и права на сейф.',
          404: 'Запись не найдена. Обновите страницу.',
          409: 'Состояние изменилось или запись уже существует. Обновите данные и повторите.',
          410: 'Срок действия ссылки истёк.',
          429: 'Слишком много запросов. Попробуйте позже.',
        } as Record<number, string>
      )[status] ?? 'Сервис недоступен. Повторите попытку позже.',
    );
  }
}

export async function request<T = unknown>(
  path: string,
  body?: object,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const response = await httpClient(path, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.json();
}
