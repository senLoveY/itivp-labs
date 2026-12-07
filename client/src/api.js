export const tokenKey = 'pz22ApiToken';

export async function request(path, method = 'GET', body, token = sessionStorage.getItem(tokenKey)) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error('Сервер недоступен. Проверьте подключение и повторите запрос.');
  }
  if (response.status === 204) return null;

  let data;
  try {
    data = await response.json();
  } catch {
    const error = new Error('Сервер вернул неожиданный ответ. Повторите запрос.');
    error.status = response.status;
    error.invalidResponse = true;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(data?.error || 'Ошибка запроса: ' + response.status);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function fetchCurrentUser(token) {
  // ID из JWT нужен только для выбора URL. Подпись и права проверяет сервер.
  let id;
  try {
    id = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).id;
    if (!Number.isInteger(id)) throw new Error();
  } catch {
    const error = new Error('Некорректный токен. Войдите заново.');
    error.status = 401;
    throw error;
  }
  return request('/api/users/' + id, 'GET', undefined, token);
}
