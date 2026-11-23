import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/lib/database.types';

const url = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(url && key);
export const supabase = url && key ? createBrowserClient<Database>(url, key) : null;
