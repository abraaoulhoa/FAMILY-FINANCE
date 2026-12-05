const API_BASE_URL = 'https://api.pluggy.ai';

export class PluggyError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'PluggyError';
  }
}

type PluggyApiKeyResponse = {
  apiKey: string;
};

type PluggyConnectTokenResponse = {
  accessToken: string;
};

let cachedApiKey: { value: string; expiresAt: number } | null = null;

async function getApiKey(): Promise<string> {
  if (cachedApiKey && cachedApiKey.expiresAt > Date.now()) return cachedApiKey.value;

  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new PluggyError('Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nas variáveis privadas do servidor.', 503);
  }

  const response = await fetch(`${API_BASE_URL}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
    cache: 'no-store',
  });
  if (!response.ok) throw new PluggyError(`Falha na autenticação com o Pluggy (HTTP ${response.status}).`, response.status);

  const data = await response.json() as PluggyApiKeyResponse;
  if (!data.apiKey) throw new PluggyError('O Pluggy não retornou uma chave de API.');
  cachedApiKey = { value: data.apiKey, expiresAt: Date.now() + 90 * 60 * 1000 };
  return data.apiKey;
}

export async function pluggyRequest<T>(
  path: string,
  init: Omit<RequestInit, 'headers'> & { headers?: HeadersInit } = {},
): Promise<T> {
  const apiKey = await getApiKey();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('X-API-KEY', apiKey);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });
  if (!response.ok) throw new PluggyError(`Falha na solicitação ao Pluggy (HTTP ${response.status}).`, response.status);
  return await response.json() as T;
}

export async function createPluggyConnectToken(clientUserId: string): Promise<string> {
  const data = await pluggyRequest<PluggyConnectTokenResponse>('/connect_token', {
    method: 'POST',
    body: JSON.stringify({
      options: {
        clientUserId,
        avoidDuplicates: true,
      },
    }),
  });
  if (!data.accessToken) throw new PluggyError('O Pluggy não retornou um token de conexão.');
  return data.accessToken;
}

export async function deletePluggyItem(itemId: string): Promise<void> {
  const apiKey = await getApiKey();
  const response = await fetch(`${API_BASE_URL}/items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
    headers: { 'X-API-KEY': apiKey },
    cache: 'no-store',
  });
  if (!response.ok && response.status !== 404) {
    throw new PluggyError(`Não foi possível desconectar a instituição financeira (HTTP ${response.status}).`, response.status);
  }
}
