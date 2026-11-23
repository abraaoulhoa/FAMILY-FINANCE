# Family Finance

Aplicativo web inicial de controle financeiro familiar.

## Requisitos
- Node.js 20+
- npm
- Conta Supabase para autenticação e armazenamento compartilhado na nuvem

## Rodar localmente
```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```
Abra http://localhost:3000.

O app exige as credenciais do Supabase também no desenvolvimento local. Com elas configuradas e os usuários associados a uma família, o app usa Google OAuth e compartilha os lançamentos pelo banco.

## Configurar nuvem
1. Crie um projeto em https://supabase.com.
2. Copie Project URL e publishable key para `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL` e `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY` no `.env.local`. Nunca use a secret/service-role key no navegador.
3. Em Authentication > Providers, habilite Google e configure o Client ID e o Client Secret de um cliente OAuth criado no Google Cloud. Desabilite os outros provedores de login, incluindo Email/senha. No Google Cloud, cadastre como URI de redirecionamento autorizado `https://cwtlgcnehnngbcvwzfzc.supabase.co/auth/v1/callback`.
4. Em Authentication > URL Configuration, configure a Site URL de produção como `https://famillyfinance-jade.vercel.app` e permita os redirecionamentos `https://famillyfinance-jade.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`.
5. No SQL Editor do Supabase, execute `supabase-schema.sql`. O trigger no banco permite autenticação apenas para `abraaoulhoa@gmail.com` e `brenaalvesdemesquita@gmail.com`.
6. Em Database > Settings / Data API, exponha o esquema `public` à Data API para o app acessar as tabelas; mantenha RLS e as políticas do esquema ativos.
7. Cada pessoa entra uma vez com sua própria conta Google autorizada. Depois, em Authentication > Users, copie os IDs gerados, crie uma família e associe os dois usuários conforme os comentários no SQL.
8. Reinicie o servidor local depois de preencher o `.env.local`.

O login usa somente Google OAuth e aceita apenas as contas `abraaoulhoa@gmail.com` e `brenaalvesdemesquita@gmail.com`. O callback valida o usuário e o provedor Google, o middleware protege o painel e o banco valida a lista de e-mails autorizados. Os lançamentos são lidos, criados e excluídos na tabela `transactions`, protegida por RLS para os membros da família.

## Publicar
1. Suba o projeto para um repositório GitHub.
2. Importe o repositório em https://vercel.com.
3. Configure `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL` e `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY` nas Environment Variables.
4. Faça o deploy.

## Próximas etapas
- Convite e gestão dos usuários da família
- Cartões, faturas, parcelas e recorrências
- Orçamento planejado versus realizado
- Metas e relatórios
