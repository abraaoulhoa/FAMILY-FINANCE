import { NextResponse } from 'next/server';
import { getAuthenticatedFamily } from '@/lib/server-family';
import { PluggyError } from '@/lib/pluggy';
import { syncPluggyConnection } from '@/lib/pluggy-sync';
import { createServiceSupabaseClient } from '@/lib/server-supabase';

export async function POST(request: Request) {
  const family = await getAuthenticatedFamily();
  if ('status' in family) return NextResponse.json({ error: family.error }, { status: family.status });

  let body: { connectionId?: unknown } = {};
  try {
    body = await request.json() as { connectionId?: unknown };
  } catch {
    return NextResponse.json({ error: 'O corpo da solicitação é inválido.' }, { status: 400 });
  }
  if (body.connectionId !== undefined
    && (typeof body.connectionId !== 'string' || body.connectionId.length > 100)) {
    return NextResponse.json({ error: 'O connectionId é inválido.' }, { status: 400 });
  }

  let query = family.client.from('financial_connections').select('*').eq('family_id', family.familyId);
  if (typeof body.connectionId === 'string') query = query.eq('id', body.connectionId);
  const { data: connections, error: connectionError } = await query.order('created_at', { ascending: true });
  if (connectionError) return NextResponse.json({ error: `Não foi possível carregar as conexões financeiras: ${connectionError.message}` }, { status: 500 });
  if (!connections?.length) return NextResponse.json({ error: 'Nenhuma instituição conectada foi encontrada.' }, { status: 404 });

  try {
    const admin = createServiceSupabaseClient();
    const results = [];
    for (const connection of connections) {
      results.push({
        connectionId: connection.id,
        institution: connection.institution_name,
        ...(await syncPluggyConnection(admin, family.familyId, family.user.id, connection)),
      });
    }
    return NextResponse.json({ results });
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
