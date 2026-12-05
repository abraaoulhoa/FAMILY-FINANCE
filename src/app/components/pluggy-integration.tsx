'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { PluggyConnectProps } from 'react-pluggy-connect';
import { CreditCard, RefreshCw, Trash2, Wallet } from 'lucide-react';

const PluggyConnect = dynamic(
  () => import('react-pluggy-connect').then(module => module.PluggyConnect),
  { ssr: false },
);

type Connection = {
  id: string;
  institution_name: string;
  status: string;
  last_synced_at: string | null;
  created_at: string;
};

type ApiResult = {
  error?: string;
  connectToken?: string;
  connections?: Connection[];
  connection?: Connection;
  results?: { transactions: number; skippedNonBrl: number }[];
};

export default function PluggyIntegration({ onSynchronized }: { onSynchronized: () => Promise<void> }) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadConnections = useCallback(async () => {
    const response = await fetch('/api/pluggy/connections', { cache: 'no-store' });
    const result = await response.json() as ApiResult;
    if (!response.ok) throw new Error(result.error || 'Não foi possível carregar as conexões.');
    setConnections(result.connections ?? []);
  }, []);

  useEffect(() => {
    void loadConnections().catch(loadError => {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as conexões.');
    });
  }, [loadConnections]);

  async function connectInstitution() {
    setBusy('connect');
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/pluggy/connect-token', { method: 'POST' });
      const result = await response.json() as ApiResult;
      if (!response.ok || !result.connectToken) {
        throw new Error(result.error || 'Não foi possível iniciar a conexão.');
      }
      setConnectToken(result.connectToken);
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : 'Não foi possível iniciar a conexão.');
      setBusy(null);
    }
  }

  async function onSuccess(data: Parameters<NonNullable<PluggyConnectProps['onSuccess']>>[0]) {
    setBusy('sync');
    setError('');
    setMessage('');
    try {
      const savedResponse = await fetch('/api/pluggy/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: data.item.id }),
      });
      const saved = await savedResponse.json() as ApiResult;
      if (!savedResponse.ok || !saved.connection) {
        throw new Error(saved.error || 'A conexão bancária não pôde ser salva.');
      }

      const syncResponse = await fetch('/api/pluggy/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: saved.connection.id }),
      });
      const syncResult = await syncResponse.json() as ApiResult;
      await loadConnections();
      await onSynchronized();
      if (!syncResponse.ok) {
        setError(`A instituição foi conectada, mas a sincronização falhou: ${syncResult.error || 'tente novamente.'}`);
      } else {
        const total = syncResult.results?.reduce((sum, item) => sum + item.transactions, 0) ?? 0;
        const skipped = syncResult.results?.reduce((sum, item) => sum + item.skippedNonBrl, 0) ?? 0;
        setMessage(`${total} movimentação(ões) sincronizada(s).${skipped ? ` ${skipped} movimentação(ões) fora de BRL foram ignoradas.` : ''}`);
      }
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : 'Não foi possível concluir a conexão.');
    } finally {
      setBusy(null);
      setConnectToken(null);
    }
  }

  async function synchronize(connectionId?: string) {
    setBusy(connectionId ?? 'sync-all');
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/pluggy/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(connectionId ? { connectionId } : {}),
      });
      const result = await response.json() as ApiResult;
      if (!response.ok) throw new Error(result.error || 'Não foi possível sincronizar as movimentações.');
      await loadConnections();
      await onSynchronized();
      const count = result.results?.reduce((sum, item) => sum + item.transactions, 0) ?? 0;
      const skipped = result.results?.reduce((sum, item) => sum + item.skippedNonBrl, 0) ?? 0;
      setMessage(`${count} movimentação(ões) sincronizada(s).${skipped ? ` ${skipped} movimentação(ões) fora de BRL foram ignoradas.` : ''}`);
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Não foi possível sincronizar as movimentações.');
    } finally {
      setBusy(null);
    }
  }

  async function disconnect(connection: Connection) {
    if (!window.confirm(`Desconectar ${connection.institution_name}? Os lançamentos importados por esta conexão também serão removidos.`)) return;
    setBusy(`disconnect-${connection.id}`);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/pluggy/connections/${connection.id}`, { method: 'DELETE' });
      const result = await response.json() as ApiResult;
      if (!response.ok) throw new Error(result.error || 'Não foi possível desconectar a instituição.');
      await loadConnections();
      await onSynchronized();
      setMessage('Instituição desconectada e lançamentos importados removidos.');
    } catch (disconnectError) {
      setError(disconnectError instanceof Error ? disconnectError.message : 'Não foi possível desconectar a instituição.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="settings-options pluggy-settings">
      <div>
        <h3>Contas bancárias e cartões conectados</h3>
        <p>Conecte pelo Open Finance. A senha do banco é informada diretamente no ambiente seguro do Pluggy.</p>
      </div>

      <div className="pluggy-actions">
        <button type="button" className="primary-button" onClick={() => void connectInstitution()} disabled={busy !== null}>
          <Wallet size={16} />{busy === 'connect' ? 'Preparando conexão...' : 'Conectar banco ou cartão'}
        </button>
        {connections.length > 0 && (
          <button type="button" className="secondary-button pluggy-sync-all" onClick={() => void synchronize()} disabled={busy !== null}>
            <RefreshCw size={15} />{busy === 'sync-all' ? 'Sincronizando...' : 'Sincronizar todos'}
          </button>
        )}
      </div>

      {connectToken && (
        <div className="pluggy-widget" aria-label="Conectar instituição financeira">
          <PluggyConnect
            connectToken={connectToken}
            language="pt"
            includeSandbox={process.env.NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX === 'true'}
            onSuccess={data => void onSuccess(data)}
            onError={event => {
              setError(event.message || 'O Pluggy não conseguiu conectar a instituição.');
              setConnectToken(null);
              setBusy(null);
            }}
            onLoadError={event => {
              setError(event.message || 'Não foi possível carregar o Pluggy Connect.');
              setConnectToken(null);
              setBusy(null);
            }}
            onClose={() => {
              setConnectToken(null);
              setBusy(null);
            }}
          />
        </div>
      )}

      {connections.map(connection => (
        <div className="pluggy-connection" key={connection.id}>
          <div className="pluggy-connection-icon"><CreditCard size={17} /></div>
          <div className="pluggy-connection-info">
            <b>{connection.institution_name}</b>
            <small>
              {connection.status}
              {connection.last_synced_at
                ? ` · Atualizado ${new Date(connection.last_synced_at).toLocaleString('pt-BR')}`
                : ' · Ainda não sincronizado'}
            </small>
          </div>
          <div className="pluggy-connection-actions">
            <button type="button" className="delete-button" title="Sincronizar instituição"
              aria-label={`Sincronizar ${connection.institution_name}`} disabled={busy !== null}
              onClick={() => void synchronize(connection.id)}>
              <RefreshCw size={15} />
            </button>
            <button type="button" className="delete-button" title="Desconectar instituição"
              aria-label={`Desconectar ${connection.institution_name}`} disabled={busy !== null}
              onClick={() => void disconnect(connection)}>
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      ))}

      {error && <p className="pluggy-message error" role="alert">{error}</p>}
      {message && <p className="pluggy-message" role="status">{message}</p>}
      <p className="pluggy-disclaimer">
        Movimentações em reais são importadas. Pagamentos de fatura e transferências identificadas não entram no total de despesas para evitar duplicidade.
      </p>
    </div>
  );
}
