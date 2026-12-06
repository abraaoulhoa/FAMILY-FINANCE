'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Wallet } from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { isAllowedGoogleUser } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error === 'not-allowed') setErrorMessage('Esta conta Google não está autorizada a acessar o Family Finance.');
    else if (error === 'session') setErrorMessage('Não foi possível validar sua sessão. Tente entrar novamente.');
    else if (error === 'oauth') setErrorMessage('Não foi possível entrar com Google. Verifique a configuração do provedor e tente novamente.');
    else if (error === 'setup') setErrorMessage('A autenticação ainda não está configurada.');

    const client = supabase;
    if (!client) {
      setCheckingSession(false);
      return;
    }

    let active = true;
    void (async () => {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (!active) return;
      if (sessionError) {
        setErrorMessage('Não foi possível validar sua sessão. Tente entrar novamente.');
        setCheckingSession(false);
        return;
      }
      if (!session) {
        setCheckingSession(false);
        return;
      }

      const { data: { user }, error: userError } = await client.auth.getUser();
      if (!active) return;
      if (userError) {
        setErrorMessage('Não foi possível validar sua sessão. Tente entrar novamente.');
        setCheckingSession(false);
        return;
      }
      if (!user) {
        setCheckingSession(false);
        return;
      }
      if (isAllowedGoogleUser(user.email, user.app_metadata.provider)) {
        router.replace('/');
        return;
      }

      const { error: signOutError } = await client.auth.signOut();
      if (active) {
        setErrorMessage(signOutError
          ? 'Esta conta não está autorizada e não foi possível encerrar a sessão. Tente novamente.'
          : 'Esta conta Google não está autorizada a acessar o Family Finance.');
        setCheckingSession(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleGoogleSignIn() {
    setErrorMessage('');
    if (!supabase) {
      setErrorMessage('Configure o Supabase antes de entrar.');
      return;
    }

    setLoading(true);
    const isNative = Capacitor.isNativePlatform();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: isNative
          ? 'com.abraaoulhoa.familyfinance://auth/callback'
          : `${window.location.origin}/auth/callback`,
        skipBrowserRedirect: isNative,
        queryParams: { prompt: 'select_account' },
      },
    });

    if (error) {
      setErrorMessage('Não foi possível iniciar o acesso com Google. Tente novamente.');
      setLoading(false);
      return;
    }

    if (isNative) {
      try {
        if (!data.url) {
          setErrorMessage('Não foi possível abrir o acesso Google no dispositivo.');
          setLoading(false);
          return;
        }
        await Browser.open({ url: data.url });
        setLoading(false);
      } catch (error) {
        console.error('Não foi possível abrir a autenticação no navegador do dispositivo.', error);
        setErrorMessage('Não foi possível abrir o acesso Google no dispositivo. Tente novamente.');
        setLoading(false);
      }
    }
  }

  return <main className="login-page">
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-brand"><span className="brand-icon"><Wallet size={22}/></span><div><strong>family finance</strong><small>GESTÃO FAMILIAR</small></div></div>
      <h1 id="login-title">Entrar</h1>
      <p className="login-description">Acesse as finanças da família com sua conta Google autorizada.</p>
      {!isSupabaseConfigured&&<p className="login-error" role="alert">O Supabase ainda não está configurado. Adicione a URL e a chave pública em <code>.env.local</code> e reinicie o aplicativo.</p>}
      <button
        className="primary-button login-submit google-button"
        type="button"
        onClick={handleGoogleSignIn}
        disabled={!isSupabaseConfigured||loading||checkingSession}
      >
        <span className="google-mark" aria-hidden="true">G</span>
        {loading?'Redirecionando para o Google...':'Continuar com Google'}
      </button>
      <p className="login-accounts">
        Acesso permitido somente para:
        <br/><strong>abraaoulhoa@gmail.com</strong>
        <br/><strong>brenaalvesdemesquita@gmail.com</strong>
      </p>
      {errorMessage&&<p className="login-error" role="alert">{errorMessage}</p>}
    </section>
  </main>;
}
