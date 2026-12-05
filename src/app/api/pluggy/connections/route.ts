import { NextResponse } from 'next/server';
import { getAuthenticatedFamily } from '@/lib/server-family';
import { PluggyError, pluggyRequest } from '@/lib/pluggy';
import { createServiceSupabaseClient } from '@/lib/server-supabase';

type PluggyItem = {
  id: string;
  clientUserId?: string | null;
  status?: string;
  connector?: { name?: string };
};

export async function GET() {
  const family = await getAuthenticatedFamily();
  if ('status' in family) return NextResponse.json({ error: family.error }, { status: family.status });

  const { data, error } = await family.client.from('financial_connections')
    .select('id, institution_name, status, last_synced_at, created_at')
    .eq('family_id', family.familyId)
    .order('created_at', { ascending: true });
  if (error) return NextResponse.json({ error: `Não foi possível carregar as conexões financeiras: ${error.message}` }, { status: 500 });
  return NextResponse.json({ connections: data });
}

export async function POST(request: Request) {
  const family = await getAuthenticatedFamily();
  if ('status' in family) return NextResponse.json({ error: family.error }, { status: family.status });

  let body: { itemId?: unknown };
  try {
    body = await request.json() as { itemId?: unknown };
  } catch {
    return NextResponse.json({ error: 'O corpo da solicitação é inválido.' }, { status: 400 });
  }
  if (typeof body.itemId !== 'string' || body.itemId.length < 1 || body.itemId.length > 200) {
    return NextResponse.json({ error: 'Informe um itemId válido do Pluggy.' }, { status: 400 });
  }

  try {
    const item = await pluggyRequest<PluggyItem>(`/items/${encodeURIComponent(body.itemId)}`);
    if (item.clientUserId !== family.user.id) {
      return NextResponse.json({ error: 'Não foi possível confirmar a titularidade da conexão.' }, { status: 403 });
    }

    const admin = createServiceSupabaseClient();
    const { data: existing, error: existingError } = await admin.from('financial_connections')
      .select('*').eq('item_id', item.id).maybeSingle();
    if (existingError) return NextResponse.json({ error: `Não foi possível verificar a conexão salva: ${existingError.message}` }, { status: 500 });
    if (existing && (existing.family_id !== family.familyId || existing.connected_by !== family.user.id)) {
      return NextResponse.json({ error: 'Esta conexão financeira já está vinculada a outra conta.' }, { status: 409 });
    }

    const values = {
      family_id: family.familyId,
      item_id: item.id,
      institution_name: item.connector?.name || 'Instituição financeira',
      status: item.status || 'CONNECTED',
      connected_by: family.user.id,
    };
    const saveResult = existing
      ? await admin.from('financial_connections').update(values).eq('id', existing.id).select().single()
      : await admin.from('financial_connections').insert(values).select().single();
    const { data, error } = saveResult;
    if (error) return NextResponse.json({ error: `Não foi possível salvar esta conexão financeira: ${error.message}` }, { status: 500 });
    return NextResponse.json({ connection: data }, { status: 201 });
  } catch (error) {
    if (error instanceof PluggyError) {
      return NextResponse.json({ error: error.message }, { status: error.status === 503 ? 503 : 502 });
    }
    if (error instanceof Error) {
      const status = error.message.includes('FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY') ? 503 : 500;
      return NextResponse.json({ error: error.message }, { status });
    }
    throw error;
  }
}
