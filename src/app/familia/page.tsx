'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LogOut, Users, Wallet } from 'lucide-react';
import { isAllowedGoogleUser } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function FamilySetupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!supabase) { router.replace('/login?error=setup'); return; }
    let active = true;
    void (async () => {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (!active) return;
      if (userError || !user) {
        router.replace('/login?error=session');
        return;
      }
      if (!isAllowedGoogleUser(user.email, user.app_metadata.provider)) {
        router.replace('/login?error=session');
        return;
      }
      const authenticatedUserId = user.id;
      const { data, error: membershipError } = await supabase.from('family_members')
        .select('family_id').eq('user_id', authenticatedUserId).limit(1).maybeSingle();
      if (!active) return;
      if (membershipError) setError(`Não foi possível verificar sua família: ${membershipError.message}`);
      else if (data) router.replace('/');
      else setChecking(false);
    })();
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>, action: 'create' | 'join') {
    event.preventDefault();
    if (!supabase || loading) return;
    setLoading(true); setError('');
    const result = action === 'create'
      ? await supabase.rpc('create_family_for_current_user', { family_name: name.trim() || 'Minha família' })
      : await supabase.rpc('join_family_with_code', { invite_code: inviteCode.trim().toUpperCase() });
    setLoading(false);
    if (result.error) {
      setError(action === 'join'
        ? `Não foi possível entrar. Confira o código e tente novamente. (${result.error.message})`
        : `Não foi possível criar a família: ${result.error.message}`);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    router.replace('/login');
  }

  if (checking) return <main className="family-setup-page"><p role="status">Verificando sua conta...</p></main>;

  return <main className="family-setup-page">
    <section className="family-setup-shell" aria-labelledby="family-setup-title">
      <header className="family-setup-brand"><span className="brand-icon"><Wallet size={22}/></span><div><strong>family finance</strong><small>GESTÃO FAMILIAR</small></div>
        <button type="button" className="family-signout" onClick={signOut}><LogOut size={16}/> Sair</button>
      </header>
      <div className="family-setup-intro"><span className="family-setup-icon"><Users size={25}/></span>
        <p className="eyebrow">PRIMEIRO ACESSO</p><h1 id="family-setup-title">Vamos organizar sua família</h1>
        <p>Crie um espaço financeiro compartilhado ou use o código de convite que alguém da sua família enviou.</p>
      </div>
      <div className="family-setup-options">
        <form className="family-option" onSubmit={event => void submit(event, 'create')}>
          <span className="option-step">01</span><h2>Criar uma família</h2>
          <p>Você será responsável pelo espaço e poderá compartilhar um convite com outras pessoas.</p>
          <label>Nome da família<input value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder="Ex.: Família Silva" /></label>
          <button type="submit" className="primary-button" disabled={loading}><Users size={17}/>{loading ? 'Aguarde...' : 'Criar família'}</button>
        </form>
        <form className="family-option" onSubmit={event => void submit(event, 'join')}>
          <span className="option-step">02</span><h2>Entrar em uma família</h2>
          <p>Informe o código de convite compartilhado por alguém que já criou uma família.</p>
          <label>Código de convite<input value={inviteCode} onChange={event => setInviteCode(event.target.value.toUpperCase())} maxLength={12} placeholder="Ex.: ABCD1234" autoComplete="off" /></label>
          <button type="submit" className="secondary-button" disabled={loading || !inviteCode.trim()}>Entrar na família <ArrowRight size={17}/></button>
        </form>
      </div>
      {error && <p className="family-setup-error" role="alert">{error}</p>}
      <p className="family-setup-footnote">Se ainda não recebeu um código, peça à pessoa responsável pela família para gerar um convite nas configurações.</p>
    </section>
  </main>;
}
