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
4. Em Authentication > URL Configuration, configure a Site URL de produção como `https://famillyfinance-jade.vercel.app` e permita os redirecionamentos `https://famillyfinance-jade.vercel.app/auth/callback`, `http://localhost:3000/auth/callback` e `com.abraaoulhoa.familyfinance://auth/callback`.
5. No SQL Editor do Supabase, execute `supabase-schema.sql`. O trigger no banco permite autenticação apenas para `abraaoulhoa@gmail.com` e `brenaalvesdemesquita@gmail.com`.
6. Execute também `supabase-features.sql` para habilitar cartões, contas recorrentes, metas, convites e criação/entrada automática em famílias, mantendo o acesso restrito por RLS. Se já executou esse arquivo antes, execute-o novamente para instalar as funções de onboarding e depois execute novamente `supabase-pluggy.sql`.
7. Para habilitar a sincronização Open Finance, execute `supabase-pluggy.sql` depois dos dois arquivos anteriores.
8. Execute `supabase-profile-settings.sql` para habilitar fotos privadas de perfil e da família.
9. Crie uma aplicação em https://dashboard.pluggy.ai e adicione `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` ao `.env.local` e às variáveis privadas do deploy. Adicione a Supabase `service_role` key como `FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY` ou use `SUPABASE_SERVICE_ROLE_KEY` se ela já foi criada pela integração Supabase da Vercel; a chave é usada somente nas rotas de servidor. Não use o prefixo `NEXT_PUBLIC_` nessas credenciais. Para testar, configure `NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX=true`; mantenha `false` em produção.
10. Em Database > Settings / Data API, exponha o esquema `public` à Data API para o app acessar as tabelas; mantenha RLS e as políticas do esquema ativos.
11. Cada pessoa entra com sua própria conta Google autorizada. No primeiro acesso, crie uma família ou informe um código de convite. Para convidar alguém, gere um código em Configurações da família e compartilhe-o com essa pessoa.
12. Reinicie o servidor local depois de preencher o `.env.local`.

O login usa somente Google OAuth e aceita apenas as contas `abraaoulhoa@gmail.com` e `brenaalvesdemesquita@gmail.com`. O callback valida o usuário e o provedor Google, o middleware protege o painel e o banco valida a lista de e-mails autorizados. O painel oferece lançamentos com pesquisa, filtros, edição e exclusão; cartões ligados aos lançamentos; contas recorrentes com baixa mensal que cria a despesa; metas; relatórios exportáveis em CSV; e configurações da família. Os dados compartilhados são protegidos por RLS para os membros da família.

Na seção Configurações, cada membro pode conectar bancos e cartões pelo Pluggy Connect e sincronizar as movimentações. A senha bancária é informada no widget seguro do Pluggy; o app não a recebe. O painel tenta atualizar conexões sincronizadas há mais de seis horas ao ser aberto, e também oferece o botão “Sincronizar todos”. A sincronização importa movimentações em reais e evita contar pagamentos de fatura identificados como uma segunda despesa. Isso não é uma garantia de atualização em tempo real: a frequência com que o Pluggy busca novos dados no banco depende da configuração e do plano da aplicação.

## Publicar
1. Suba o projeto para um repositório GitHub.
2. Importe o repositório em https://vercel.com.
3. Configure `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL`, `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY`, `FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY`, `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` nas Environment Variables. Mantenha `NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX=false`.
4. Faça o deploy.

## Instalar no celular
O Family Finance é um aplicativo web instalável (PWA) e continua funcionando pelo navegador. Publique o app em um endereço HTTPS antes de instalar:
- **iPhone/iPad:** abra o endereço no Safari, toque em Compartilhar > Adicionar à Tela de Início e confirme a opção para abrir como app web.
- **Android:** abra no Chrome, toque no menu ⋮ > Instalar app (ou Adicionar à tela inicial).

O app instalado precisa de internet para acessar os dados financeiros. Nenhum dado financeiro é armazenado offline no dispositivo.

## Preparar aplicativo para as lojas
Os projetos Android e iOS usam Capacitor e carregam a versão HTTPS publicada em `capacitor.config.ts`. O identificador definido para o app é `com.abraaoulhoa.familyfinance`; altere-o antes da primeira publicação se preferir outro identificador.

1. Em Supabase > Authentication > URL Configuration, adicione `com.abraaoulhoa.familyfinance://auth/callback` às URLs de redirecionamento permitidas.
2. Execute `npm run cap:sync` para sincronizar os plugins e recursos nativos.
3. Execute `npm run cap:open:android` em um computador com Android Studio/SDK e gere um Android App Bundle assinado para enviar ao Google Play Console.
4. Execute `npm run cap:open:ios` em um Mac com Xcode, configure a assinatura da equipe Apple e gere um Archive para enviar ao App Store Connect.

A publicação exige contas de desenvolvedor e assinatura das lojas. O build iOS não pode ser gerado no Windows. O app das lojas precisa de internet e abre o site hospedado; a aprovação depende da análise de cada loja, incluindo requisitos de funcionalidade, privacidade e conteúdo.

## Funcionalidades
- Painel mensal com saldo, receitas, despesas e gráficos por período/categoria
- Lançamentos compartilhados com criação, edição, exclusão, pesquisa e filtros
- Cadastro de cartões, limites, vencimentos e vínculo a despesas
- Contas recorrentes com vencimentos e registro de pagamento no histórico
- Metas financeiras com atualização de progresso
- Relatórios mensais com exportação CSV
- Configuração do nome da família
