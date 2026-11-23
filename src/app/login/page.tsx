'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Wallet } from 'lucide-react';
import { isAllowedEmail } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const demoMode = process.env.NODE_ENV === 'development' && !isSupabaseConfigured;

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error === 'not-allowed') setErrorMessage('Este e-mail não está autorizado a acessar o Family Finance.');
    else if (error === 'session') setErrorMessage('Não foi possível validar sua sessão. Entre novamente.');

    if (demoMode) {
      const savedEmail = sessionStorage.getItem('family-finance-demo-email');
      if (isAllowedEmail(savedEmail)) router.replace('/');
      else if (savedEmail) sessionStorage.removeItem('family-finance-demo-email');
      return;
    }

    const client = supabase;
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(async ({ data: { session }, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setErrorMessage('Não foi possível validar sua sessão. Entre novamente.');
        return;
      }
      if (!session) return;

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (!active) return;
      if (userError) {
        setErrorMessage('Não foi possível validar sua sessão. Entre novamente.');
        return;
      }
      if (!user) return;
      if (isAllowedEmail(user.email)) {
        router.replace('/');
        return;
      }

      const { error: signOutError } = await client.auth.signOut();
      if (active) {
        setErrorMessage(signOutError
          ? 'Esta conta não está autorizada e não foi possível encerrar a sessão. Tente novamente.'
          : 'Este e-mail não está autorizado a acessar o Family Finance.');
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!isAllowedEmail(normalizedEmail)) {
      setErrorMessage('Este e-mail não está autorizado a acessar o Family Finance.');
      return;
    }
    if (demoMode) {
      sessionStorage.setItem('family-finance-demo-email', normalizedEmail);
      router.replace('/');
      return;
    }
    if (!supabase) {
      setErrorMessage('Configure o Supabase antes de entrar.');
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    setLoading(false);

    if (error || !data.user) {
      setErrorMessage('Não foi possível entrar. Confira o e-mail e a senha.');
      return;
    }
    if (!isAllowedEmail(data.user.email)) {
      const { error: signOutError } = await supabase.auth.signOut();
      setErrorMessage(signOutError
        ? 'Esta conta não está autorizada e não foi possível encerrar a sessão. Tente novamente.'
        : 'Este e-mail não está autorizado a acessar o Family Finance.');
      return;
    }

    router.replace('/');
    router.refresh();
  }

  return <main className="login-page">
    <form className="login-card" onSubmit={handleSubmit}>
      <div className="login-brand"><span className="brand-icon"><Wallet size={22}/></span><div><strong>family finance</strong><small>GESTÃO FAMILIAR</small></div></div>
      <h1>Entrar</h1>
      <p className="login-description">Acesse as finanças da família com seu e-mail e senha.</p>
      {demoMode&&<p className="login-demo-notice" role="status">Modo local de demonstração. O acesso não usa senha e os lançamentos ficam somente neste navegador.</p>}
      {!isSupabaseConfigured&&!demoMode&&<p className="login-error" role="alert">O Supabase ainda não está configurado. Adicione a URL e a chave pública em <code>.env.local</code> e reinicie o aplicativo.</p>}
      <label htmlFor="login-email">E-mail</label>
      <input id="login-email" type="email" autoComplete="username" required value={email} onChange={event=>setEmail(event.target.value)} placeholder="seu@email.com" disabled={!isSupabaseConfigured&&!demoMode}/>
      {!demoMode&&<>
        <label htmlFor="login-password">Senha</label>
        <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)} placeholder="Sua senha" disabled={!isSupabaseConfigured}/>
      </>}
      {(isSupabaseConfigured||errorMessage)&&errorMessage&&<p className="login-error" role="alert">{errorMessage}</p>}
      <button className="primary-button login-submit" type="submit" disabled={loading||(!isSupabaseConfigured&&!demoMode)}>{loading?'Entrando...':demoMode?'Continuar':'Entrar'}</button>
    </form>
  </main>;
}
