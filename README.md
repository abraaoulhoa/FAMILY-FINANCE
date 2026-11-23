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

Sem credenciais Supabase, `npm run dev` abre um modo de demonstração local que aceita somente os dois e-mails autorizados, sem senha. Esse modo não oferece autenticação real nem sincronização e não deve ser publicado. Com as credenciais configuradas e os usuários associados a uma família, o app usa Supabase Auth e compartilha os lançamentos pelo banco. Lançamentos do modo local não são importados automaticamente.

## Configurar nuvem
1. Crie um projeto em https://supabase.com.
2. Copie Project URL e anon/public key para `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` no `.env.local`. Nunca use a service-role key no navegador.
3. Em Authentication > Providers, mantenha Email habilitado e desative o cadastro público de usuários.
4. No SQL Editor do Supabase, execute `supabase-schema.sql`. O trigger no banco permite contas apenas para `abraaoulhoa@gmail.com` e `brenaalvesdemesquita@gmail.com`.
5. Em Authentication > Users, crie manualmente essas duas contas com senha.
6. Crie uma família e associe os dois usuários conforme os comentários no SQL.
7. Reinicie o servidor local depois de preencher o `.env.local`.

O login usa e-mail e senha via Supabase Auth; o middleware protege o painel, e o banco valida a lista de e-mails autorizados. Os lançamentos são lidos, criados e excluídos na tabela `transactions`, protegida por RLS para os membros da família.

## Publicar
1. Suba o projeto para um repositório GitHub.
2. Importe o repositório em https://vercel.com.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` nas Environment Variables.
4. Faça o deploy.

## Próximas etapas
- Convite e gestão dos usuários da família
- Cartões, faturas, parcelas e recorrências
- Orçamento planejado versus realizado
- Metas e relatórios
