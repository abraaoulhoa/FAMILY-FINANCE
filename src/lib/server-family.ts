import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { isAllowedGoogleUser } from '@/lib/auth';
import type { Database } from '@/lib/database.types';

type FamilyContext = {
  client: SupabaseClient<Database>;
  user: User;
  familyId: string;
};

type FamilyContextError = {
  error: string;
  status: number;
};

export async function getAuthenticatedFamily(): Promise<FamilyContext | FamilyContextError> {
  const url = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { error: 'O Supabase não está configurado.', status: 503 };

  const cookieStore = await cookies();
  const client = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
      },
    },
  });

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user?.email || !isAllowedGoogleUser(user.email, user.app_metadata.provider)) {
    return { error: 'É necessário entrar na conta.', status: 401 };
  }

  const { data: membership, error: membershipError } = await client
    .from('family_members')
    .select('family_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (membershipError) return { error: 'Não foi possível verificar a participação na família.', status: 500 };
  if (!membership) return { error: 'Esta conta não está associada a uma família.', status: 403 };

  return { client, user, familyId: membership.family_id };
}
