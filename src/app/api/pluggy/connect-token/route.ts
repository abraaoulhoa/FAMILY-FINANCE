import { NextResponse } from 'next/server';
import { getAuthenticatedFamily } from '@/lib/server-family';
import { createPluggyConnectToken, PluggyError } from '@/lib/pluggy';
import { createServiceSupabaseClient } from '@/lib/server-supabase';

export async function POST() {
  const family = await getAuthenticatedFamily();
  if ('status' in family) return NextResponse.json({ error: family.error }, { status: family.status });

  try {
    createServiceSupabaseClient();
    const connectToken = await createPluggyConnectToken(family.user.id);
    return NextResponse.json({ connectToken });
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
