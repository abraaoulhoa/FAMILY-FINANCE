'use client';

import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const appScheme = 'com.abraaoulhoa.familyfinance:';

export default function NativeAppBridge() {
  useEffect(() => {
    const client = supabase;
    if (!Capacitor.isNativePlatform() || !client) return;

    let active = true;
    let callbackInProgress = false;
    let removeListener: (() => void) | undefined;

    const handleAuthUrl = async (rawUrl: string) => {
      let callbackUrl: URL;
      try {
        callbackUrl = new URL(rawUrl);
      } catch (error) {
        console.error('Não foi possível interpretar o retorno de autenticação do app.', error);
        return;
      }

      if (callbackUrl.protocol !== appScheme || callbackUrl.host !== 'auth' || callbackUrl.pathname !== '/callback') return;
      if (callbackInProgress) return;
      callbackInProgress = true;

      const code = callbackUrl.searchParams.get('code');
      if (!code || callbackUrl.searchParams.has('error')) {
        window.location.assign('/login?error=oauth');
        return;
      }

      try {
        const { error } = await client.auth.exchangeCodeForSession(code);
        if (error) {
          console.error('Falha ao concluir a autenticação nativa.', error.message);
          window.location.assign('/login?error=oauth');
          return;
        }
        window.location.assign('/');
      } catch (error) {
        console.error('Falha ao concluir a autenticação nativa.', error);
        window.location.assign('/login?error=oauth');
      }
    };

    const listener = App.addListener('appUrlOpen', ({ url }) => {
      void handleAuthUrl(url);
    });
    void listener.then(handle => {
      if (active) {
        removeListener = () => {
          void handle.remove().catch(error => console.error('Não foi possível remover o listener de links do app.', error));
        };
      } else {
        void handle.remove().catch(error => console.error('Não foi possível remover o listener de links do app.', error));
      }
    }).catch(error => console.error('Não foi possível registrar o listener de links do app.', error));

    void App.getLaunchUrl().then(launch => {
      if (active && launch?.url) void handleAuthUrl(launch.url);
    }).catch(error => console.error('Não foi possível verificar o link inicial do app.', error));

    return () => {
      active = false;
      removeListener?.();
    };
  }, []);

  return null;
}
