import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';

export function createServiceSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL;
  const serviceKey = process.env.FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Configure FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY ou SUPABASE_SERVICE_ROLE_KEY nas variáveis privadas do servidor.');
  }

  return createClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
