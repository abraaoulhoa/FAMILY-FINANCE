import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, FinancialConnectionRow, TransactionRow } from '@/lib/database.types';
import { PluggyError, pluggyRequest } from '@/lib/pluggy';

type PluggyItem = {
  id: string;
  clientUserId?: string | null;
  status?: string;
  connector?: { name?: string };
};

type PluggyAccount = {
  id: string;
  type: string;
  name?: string;
  marketingName?: string;
  number?: string;
  currencyCode?: string;
  creditData?: {
    brand?: string;
    creditLimit?: number;
    balanceCloseDate?: string;
    balanceDueDate?: string;
  } | null;
};

type PluggyTransaction = {
  id: string;
  description: string;
  amount: number;
  date: string;
  category?: string | null;
  status?: string;
  currencyCode?: string;
  operationType?: string | null;
  providerId?: string | null;
};

type Page<T> = {
  results: T[];
  totalPages?: number;
};

type TransactionPage = {
  results: PluggyTransaction[];
  next: string | null;
};

type ImportedTransaction = {
  family_id: string;
  created_by: string;
  description: string;
  category: string;
  type: TransactionRow['type'];
  amount: number;
  transaction_date: string;
  payment_method: string;
  card_id: string | null;
  source_provider: 'pluggy';
  external_id: string;
  source_item_id: string;
  source_account_id: string;
  is_pending: boolean;
  is_transfer: boolean;
};

const pageSize = 500;
const transferOperations = new Set([
  'PAGAMENTO_FATURA',
  'TRANSFERENCIA_MESMA_INSTITUICAO',
]);

function categoryFor(value: string | null | undefined, type: 'income' | 'expense'): string {
  const normalized = (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (type === 'income') {
    if (normalized.includes('salary') || normalized.includes('salario')) return 'Salário';
    if (normalized.includes('refund') || normalized.includes('reembolso')) return 'Reembolso';
    return 'Renda extra';
  }
  if (/food|restaurant|grocery|supermarket|aliment|restaurante|mercado/.test(normalized)) return 'Alimentação';
  if (/transport|fuel|gas station|transporte|combustivel/.test(normalized)) return 'Transporte';
  if (/health|medical|saude|farmacia/.test(normalized)) return 'Saúde';
  if (/education|school|educacao|escola/.test(normalized)) return 'Educação';
  if (/housing|rent|home|moradia|aluguel/.test(normalized)) return 'Moradia';
  if (/utility|electric|water|internet|conta|luz|agua/.test(normalized)) return 'Contas da casa';
  if (/shopping|purchase|retail|compras/.test(normalized)) return 'Compras';
  return 'Outros';
}

function dayOfMonth(value: string | undefined, fallback: number): number {
  const day = value ? Number(value.slice(8, 10)) : fallback;
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : fallback;
}

async function getAccounts(itemId: string): Promise<PluggyAccount[]> {
  const accounts: PluggyAccount[] = [];
  for (let page = 1; ; page += 1) {
    const query = new URLSearchParams({
      itemId,
      pageSize: String(pageSize),
      page: String(page),
    });
    const result = await pluggyRequest<Page<PluggyAccount>>(`/accounts?${query}`);
    accounts.push(...result.results);
    if (!result.totalPages || page >= result.totalPages) break;
  }
  return accounts;
}

async function getTransactions(accountId: string): Promise<PluggyTransaction[]> {
  const transactions: PluggyTransaction[] = [];
  let path = `/v2/transactions?accountId=${encodeURIComponent(accountId)}`;
  const seenPaths = new Set<string>();

  while (path) {
    if (seenPaths.has(path)) throw new PluggyError('O Pluggy retornou uma página repetida de movimentações.');
    seenPaths.add(path);
    const result = await pluggyRequest<TransactionPage>(path);
    transactions.push(...result.results);
    if (!result.next) break;
    if (!result.next.startsWith('?')) throw new PluggyError('O Pluggy retornou um cursor de movimentações inválido.');
    path = `/v2/transactions${result.next}`;
  }
  return transactions;
}

export async function syncPluggyConnection(
  client: SupabaseClient<Database>,
  familyId: string,
  userId: string,
  connection: FinancialConnectionRow,
): Promise<{ accounts: number; transactions: number; skippedNonBrl: number; status: string }> {
  const item = await pluggyRequest<PluggyItem>(`/items/${encodeURIComponent(connection.item_id)}`);
  if (item.clientUserId !== connection.connected_by) {
    throw new PluggyError('Não foi possível confirmar a titularidade da conexão financeira.', 403);
  }

  const accounts = await getAccounts(connection.item_id);
  let transactionCount = 0;
  let skippedNonBrl = 0;

  for (const account of accounts) {
    if (account.type !== 'BANK' && account.type !== 'CREDIT') continue;

    let cardId: string | null = null;
    if (account.type === 'CREDIT') {
      const lastFour = account.number?.match(/(\d{4})$/)?.[1] ?? null;
      const { data: card, error: cardError } = await client.from('payment_cards').upsert({
        family_id: familyId,
        name: account.marketingName || account.name || 'Cartão conectado',
        brand: account.creditData?.brand || 'Outro',
        last_four: lastFour,
        credit_limit: Number(account.creditData?.creditLimit) || 0,
        closing_day: dayOfMonth(account.creditData?.balanceCloseDate, 1),
        due_day: dayOfMonth(account.creditData?.balanceDueDate, 10),
        pluggy_account_id: account.id,
        pluggy_item_id: connection.item_id,
      }, { onConflict: 'family_id,pluggy_account_id' }).select('id').single();
      if (cardError) throw new Error(`Não foi possível salvar o cartão conectado: ${cardError.message}`);
      cardId = card.id;
    }

    const transactions = await getTransactions(account.id);
    if (account.currencyCode && account.currencyCode !== 'BRL') {
      skippedNonBrl += transactions.length;
      continue;
    }
    skippedNonBrl += transactions.filter(transaction => transaction.currencyCode && transaction.currencyCode !== 'BRL').length;
    const occurrences = new Map<string, number>();
    const rows: ImportedTransaction[] = transactions.flatMap(transaction => {
      if (!Number.isFinite(transaction.amount) || transaction.amount === 0
        || !/^\d{4}-\d{2}-\d{2}/.test(transaction.date)) return [];
      if (transaction.currencyCode && transaction.currencyCode !== 'BRL') return [];

      const amount = Math.abs(transaction.amount);
      const date = transaction.date.slice(0, 10);
      const type: TransactionRow['type'] = account.type === 'CREDIT'
        ? transaction.amount < 0 ? 'income' : 'expense'
        : transaction.amount < 0 ? 'expense' : 'income';
      const description = transaction.description || 'Movimentação bancária';
      const normalizedDescription = description.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const isCardPayment = account.type === 'BANK'
        && /pagamento.{0,40}(fatura|cartao)|fatura.{0,40}(cartao|credito)/.test(normalizedDescription);
      const isTransfer = (account.type === 'CREDIT' && transaction.amount < 0)
        || transferOperations.has(transaction.operationType ?? '')
        || isCardPayment;
      const identity = transaction.providerId
        ? `provider:${transaction.providerId}`
        : `fingerprint:${date}:${transaction.amount.toFixed(2)}:${description.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')}`;
      const occurrence = occurrences.get(identity) ?? 0;
      occurrences.set(identity, occurrence + 1);

      return [{
        family_id: familyId,
        created_by: userId,
        description,
        category: isTransfer ? 'Transferência' : categoryFor(transaction.category, type),
        type,
        amount,
        transaction_date: date,
        payment_method: account.type === 'CREDIT'
          ? 'Cartão de crédito'
          : `Conta · ${account.name || 'Bancária'}`,
        card_id: cardId,
        source_provider: 'pluggy',
        external_id: `${account.id}:${identity}:${occurrence}`,
        source_item_id: connection.item_id,
        source_account_id: account.id,
        is_pending: transaction.status === 'PENDING',
        is_transfer: isTransfer,
      }];
    });

    for (let offset = 0; offset < rows.length; offset += 200) {
      const batch = rows.slice(offset, offset + 200);
      const externalIds = batch.flatMap(row => row.external_id ? [row.external_id] : []);
      const { data: existing, error: existingError } = await client.from('transactions')
        .select('external_id, category, created_by')
        .eq('family_id', familyId)
        .eq('source_provider', 'pluggy')
        .in('external_id', externalIds);
      if (existingError) throw new Error(`Não foi possível verificar as movimentações importadas: ${existingError.message}`);

      const existingById = new Map((existing ?? []).map(row => [row.external_id, row]));
      const upsertRows = batch.map(row => {
        const saved = existingById.get(row.external_id);
        return {
          ...row,
          category: saved?.category ?? row.category,
          created_by: saved?.created_by ?? row.created_by,
        };
      });
      const { error: saveError } = await client.from('transactions').upsert(upsertRows, {
        onConflict: 'family_id,source_provider,external_id',
      });
      if (saveError) throw new Error(`Não foi possível importar as movimentações: ${saveError.message}`);
      transactionCount += batch.length;
    }

    if (rows.length) {
      const currentIds = new Set(rows.map(row => row.external_id));
      const earliestDate = rows.reduce((earliest, row) => (
        row.transaction_date < earliest ? row.transaction_date : earliest
      ), rows[0].transaction_date);
      const { data: savedRows, error: savedRowsError } = await client.from('transactions')
        .select('id, external_id')
        .eq('family_id', familyId)
        .eq('source_provider', 'pluggy')
        .eq('source_account_id', account.id)
        .gte('transaction_date', earliestDate);
      if (savedRowsError) throw new Error(`Não foi possível reconciliar as movimentações importadas: ${savedRowsError.message}`);

      const staleIds = (savedRows ?? []).filter(row => !currentIds.has(row.external_id ?? '')).map(row => row.id);
      for (let offset = 0; offset < staleIds.length; offset += 200) {
        const { error: deleteError } = await client.from('transactions').delete()
          .eq('family_id', familyId)
          .in('id', staleIds.slice(offset, offset + 200));
        if (deleteError) throw new Error(`Não foi possível remover movimentações importadas desatualizadas: ${deleteError.message}`);
      }
    }
  }

  const status = item.status || connection.status;
  const { error: updateError } = await client.from('financial_connections').update({
    institution_name: item.connector?.name || connection.institution_name,
    status,
    last_synced_at: new Date().toISOString(),
  }).eq('id', connection.id).eq('family_id', familyId);
  if (updateError) throw new Error(`Não foi possível atualizar o status da conexão: ${updateError.message}`);

  return { accounts: accounts.length, transactions: transactionCount, skippedNonBrl, status };
}
