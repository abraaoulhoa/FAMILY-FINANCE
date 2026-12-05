import { NextResponse } from 'next/server';
import { getAuthenticatedFamily } from '@/lib/server-family';
import { deletePluggyItem, PluggyError } from '@/lib/pluggy';
import { createServiceSupabaseClient } from '@/lib/server-supabase';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ connectionId: string }> },
) {
  const family = await getAuthenticatedFamily();
  if ('status' in family) return NextResponse.json({ error: family.error }, { status: family.status });

  const { connectionId } = await context.params;
  const { data: connection, error: connectionError } = await family.client.from('financial_connections')
    .select('id, item_id')
    .eq('id', connectionId)
    .eq('family_id', family.familyId)
    .maybeSingle();
  if (connectionError) return NextResponse.json({ error: `Não foi possível carregar esta conexão: ${connectionError.message}` }, { status: 500 });
  if (!connection) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 });

  let admin: ReturnType<typeof createServiceSupabaseClient>;
  try {
    admin = createServiceSupabaseClient();
  } catch (error) {
    if (error instanceof Error) return NextResponse.json({ error: error.message }, { status: 503 });
    throw error;
  }

  try {
    await deletePluggyItem(connection.item_id);
  } catch (error) {
    if (error instanceof PluggyError) {
      return NextResponse.json({ error: error.message }, { status: error.status === 503 ? 503 : 502 });
    }
    if (error instanceof Error) return NextResponse.json({ error: error.message }, { status: 500 });
    throw error;
  }

  const { error: transactionError } = await admin.from('transactions').delete()
    .eq('family_id', family.familyId)
    .eq('source_item_id', connection.item_id);
  if (transactionError) {
    return NextResponse.json({ error: 'A instituição foi desconectada, mas não foi possível remover as movimentações importadas.' }, { status: 500 });
  }

  const { error: cardError } = await admin.from('payment_cards').update({
    pluggy_account_id: null,
    pluggy_item_id: null,
  }).eq('family_id', family.familyId).eq('pluggy_item_id', connection.item_id);
  if (cardError) {
    return NextResponse.json({ error: 'As movimentações importadas foram removidas, mas não foi possível desvincular os cartões conectados.' }, { status: 500 });
  }

  const { error: deleteError } = await admin.from('financial_connections').delete()
    .eq('id', connection.id).eq('family_id', family.familyId);
  if (deleteError) return NextResponse.json({ error: `Não foi possível remover a conexão salva: ${deleteError.message}` }, { status: 500 });

  return NextResponse.json({ disconnected: true });
}
