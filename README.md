# Family Finance

Aplicação web para controle financeiro compartilhado por membros de uma família. O projeto combina painel financeiro, autenticação com Google, banco compartilhado no Supabase e integração opcional com Open Finance por meio da Pluggy.

O mesmo código-fonte pode ser utilizado como PWA no navegador ou empacotado como aplicativo Android/iOS com Capacitor.

## Índice

- [Visão geral](#visão-geral)
- [Principais recursos](#principais-recursos)
- [Tecnologias](#tecnologias)
- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Configuração local](#configuração-local)
- [Configuração do Supabase](#configuração-do-supabase)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Pluggy e Open Finance](#pluggy-e-open-finance)
- [Scripts disponíveis](#scripts-disponíveis)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Deploy na Vercel](#deploy-na-vercel)
- [PWA e aplicativos móveis](#pwa-e-aplicativos-móveis)
- [Segurança](#segurança)
- [Solução de problemas](#solução-de-problemas)
- [Contribuição](#contribuição)

## Visão geral

O Family Finance permite que uma família centralize seus dados financeiros em um espaço compartilhado protegido por autenticação e políticas RLS (Row Level Security).

Cada usuário pode:

- criar uma família ou entrar por código de convite;
- registrar receitas e despesas;
- pesquisar e filtrar lançamentos;
- cadastrar cartões e contas recorrentes;
- acompanhar metas financeiras;
- visualizar relatórios por mês e categoria;
- exportar dados em CSV;
- personalizar o nome e a imagem da família;
- personalizar o nome e a imagem do próprio perfil;
- conectar instituições financeiras compatíveis com a Pluggy.

## Principais recursos

- Painel mensal com saldo, receitas, despesas e gráficos.
- CRUD de lançamentos com categoria, forma de pagamento e cartão.
- Cadastro e controle de limites, fechamento e vencimento de cartões.
- Contas recorrentes com prevenção de pagamentos duplicados no mesmo mês.
- Metas com valor atual, valor alvo e data prevista.
- Relatórios com exportação em CSV.
- Onboarding com criação de família e convite por código.
- Fotos privadas de perfil e da família por meio de URLs assinadas.
- Sincronização de contas bancárias e cartões conectados.
- Aplicação instalável como PWA.
- Projetos nativos Android e iOS gerados pelo Capacitor.

## Tecnologias

| Tecnologia | Uso |
| --- | --- |
| Next.js 15 | Aplicação web e rotas de servidor |
| React 19 | Interface e componentes |
| TypeScript | Tipagem do código-fonte |
| Tailwind CSS | Estilos utilitários |
| Supabase | Autenticação, PostgreSQL, Storage e RLS |
| Recharts | Gráficos financeiros |
| Lucide React | Ícones |
| Pluggy | Conexões Open Finance |
| Capacitor 8 | Empacotamento Android e iOS |
| Vercel | Hospedagem web recomendada |

## Arquitetura

```text
Navegador/PWA ou app nativo
        |
        v
Next.js (middleware, páginas e API routes)
        |
        +--> Supabase Auth + PostgreSQL + RLS
        |
        +--> Pluggy Connect
                    |
                    v
              Instituições financeiras
```

Fluxos principais:

- `src/app/page.tsx`: painel principal e maior parte da interface financeira.
- `src/app/login/page.tsx`: autenticação via Google OAuth.
- `src/app/auth/callback/route.ts`: troca do código OAuth por sessão Supabase.
- `src/app/familia/page.tsx`: criação ou entrada em uma família.
- `src/app/api/pluggy/`: criação do widget de conexão e sincronização de dados.
- `src/lib/server-family.ts`: valida usuário, Google provider e associação à família.
- `src/lib/server-supabase.ts`: cria o cliente administrativo usado somente no servidor.
- `src/lib/pluggy-sync.ts`: consulta contas e lançamentos da Pluggy e evita duplicidades.
- `middleware.ts`: protege rotas e valida a sessão.
- `supabase-*.sql`: migrações SQL organizadas por funcionalidade.

Os dados financeiros são protegidos no banco por RLS. Rotas administrativas da Pluggy utilizam a service role key exclusivamente no servidor e nunca devem ser expostas ao navegador.

## Pré-requisitos

- Node.js 20 ou superior.
- npm.
- Projeto no Supabase.
- Conta Google Cloud para configurar OAuth.
- Conta Pluggy apenas para habilitar sincronização bancária.
- Android Studio e SDK Android para publicar no Android.
- macOS e Xcode para gerar o aplicativo iOS.

## Configuração local

1. Clone o repositório e instale as dependências:

```powershell
git clone <URL_DO_REPOSITORIO>
cd "FAMILY FINANCE"
npm install
```

2. Crie o arquivo de ambiente:

```powershell
Copy-Item .env.example .env.local
```

3. Preencha as variáveis descritas em [Variáveis de ambiente](#variáveis-de-ambiente).

4. Execute o projeto:

```powershell
npm run dev
```

5. Acesse `http://localhost:3000`.

## Configuração do Supabase

### 1. Criar o projeto

Crie um projeto em <https://supabase.com>.

Em **Project Settings > API**, copie:

- Project URL.
- Publishable key.

Não utilize a service role key no código ou nas variáveis com prefixo `NEXT_PUBLIC_`.

### 2. Configurar Google OAuth

1. No Google Cloud, crie um OAuth client.
2. No Supabase, acesse **Authentication > Providers** e habilite Google.
3. Informe o Client ID e o Client Secret do Google.
4. Desabilite provedores que não serão utilizados no aplicativo.
5. Cadastre no Google Cloud o callback do Supabase:

```text
https://<PROJECT_REF>.supabase.co/auth/v1/callback
```

No Supabase, em **Authentication > URL Configuration**, configure:

- Site URL da produção.
- `http://localhost:3000/auth/callback`.
- `https://<DOMINIO_DE_PRODUCAO>/auth/callback`.
- `com.abraaoulhoa.familyfinance://auth/callback`.

### 3. Executar os arquivos SQL

Execute os arquivos no **SQL Editor do Supabase**, nesta ordem:

1. `supabase-schema.sql`: extensões, tabelas básicas, allowlist de e-mails e RLS inicial.
2. `supabase-features.sql`: cartões, contas recorrentes, metas, convites e funções de onboarding.
3. `supabase-pluggy.sql`: conexões financeiras e campos de sincronização.
4. `supabase-profile-settings.sql`: armazenamento privado e perfis da família.

Se `supabase-features.sql` já tiver sido executado em uma versão anterior, execute-o novamente antes de repetir `supabase-pluggy.sql`, para garantir a criação das funções de onboarding.

Os SQLs pressupõem a ativação de RLS nas tabelas. Não desative as políticas salvo quando estiver corrigindo ou desenvolvendo alterações específicas no banco.

### 4. Permitir o esquema público

Em **Database > Settings / Data API**, confirme que o esquema `public` está exposto à Data API. Mantendo RLS ativo, o cliente somente poderá acessar os registros permitidos pelas políticas.

### 5. Criar ou entrar em uma família

Após o login, o usuário poderá criar uma família ou informar um código de convite. O código é gerado em Configurações da família.

## Variáveis de ambiente

Crie `.env.local` a partir de `.env.example`:

| Variável | Obrigatória | Visibilidade | Descrição |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL` | Sim | Pública | URL do projeto Supabase |
| `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY` | Sim | Pública | Chave publicável do Supabase |
| `FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY` | Para Pluggy | Privada no servidor | Service role key usada pelas rotas administrativas |
| `SUPABASE_SERVICE_ROLE_KEY` | Alternativa | Privada no servidor | Nome alternativo aceito pela integração |
| `PLUGGY_CLIENT_ID` | Para Pluggy | Privada no servidor | Identificador da aplicação Pluggy |
| `PLUGGY_CLIENT_SECRET` | Para Pluggy | Privada no servidor | Secret da aplicação Pluggy |
| `NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX` | Não | Pública | Habilita conectores sandbox. Use `true` apenas em testes |

Exemplo:

```dotenv
NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
PLUGGY_CLIENT_ID=<client-id>
PLUGGY_CLIENT_SECRET=<client-secret>
NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX=false
```

Reinicie o servidor de desenvolvimento após alterar `.env.local`.

## Pluggy e Open Finance

A integração fica disponível em Configurações da aplicação:

1. Crie uma aplicação em <https://dashboard.pluggy.ai>.
2. Configure as variáveis Pluggy e a service role key no ambiente.
3. Conecte uma instituição pelo widget seguro da Pluggy.
4. Use **Sincronizar todos** ou aguarde a sincronização automática de conexões com mais de seis horas.

O projeto não recebe ou armazena credenciais bancárias informadas no widget da Pluggy. Cada conexão é associada à família e ao usuário autenticado no servidor.

A sincronização:

- importa somente contas bancárias e cartões;
- aceita somente movimentações em BRL;
- identifica pagamentos de fatura para evitar despesas duplicadas;
- usa identificadores externos e uma chave composta para reduzir duplicidades;
- mantém uma indicação de lançamento pendente quando fornecida pela instituição.

A frequência real das atualizações depende da instituição, da configuração da Pluggy e do plano contratado.

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor Next.js de desenvolvimento |
| `npm run build` | Gera o build de produção |
| `npm run start` | Executa o build de produção |
| `npm run lint` | Executa o lint configurado pelo Next.js |
| `npm run cap:sync` | Sincroniza projetos Android/iOS com o build web |
| `npm run cap:open:android` | Abre o projeto Android no Android Studio |
| `npm run cap:open:ios` | Abre o projeto iOS no Xcode |
| `npm run cap:assets` | Gera ícones e telas de abertura nativas |

O projeto não contém atualmente uma suíte de testes automatizados.

## Estrutura do projeto

```text
.
├── src/
│   ├── app/
│   │   ├── api/pluggy/       # Rotas da integração Pluggy
│   │   ├── auth/callback/    # Callback OAuth
│   │   ├── components/       # Componentes específicos das páginas
│   │   ├── familia/          # Criação e entrada em famílias
│   │   ├── login/            # Login com Google
│   │   └── page.tsx          # Painel financeiro
│   └── lib/
│       ├── auth.ts           # Validação de e-mail e provider
│       ├── database.types.ts # Tipos das tabelas utilizadas
│       ├── pluggy*.ts        # Cliente e sincronização Pluggy
│       ├── server-*.ts       # Contexto autenticado e cliente administrativo
│       └── supabase.ts       # Cliente Supabase do navegador
├── android/                  # Projeto nativo Android
├── ios/                      # Projeto nativo iOS
├── public/                   # Ícones e recursos PWA
├── supabase-*.sql            # Migrações SQL
├── capacitor.config.ts       # Configuração do Capacitor
└── package.json
```

## Deploy na Vercel

1. Envie o projeto para o GitHub.
2. Importe o repositório na Vercel.
3. Configure no projeto as variáveis públicas e privadas necessárias.
4. Defina `NEXT_PUBLIC_PLUGGY_INCLUDE_SANDBOX=false` em produção.
5. Configure o domínio em Supabase, Google OAuth e na variável/URL da aplicação.
6. Execute o deploy.

Exemplo de build:

```powershell
npm run build
npm run start
```

## PWA e aplicativos móveis

### Instalação como PWA

Publique o projeto em HTTPS antes da instalação.

- **Android/Chrome:** menu do navegador > Instalar app ou Adicionar à tela inicial.
- **iPhone/iPad/Safari:** Compartilhar > Adicionar à Tela de Início.

O PWA precisa de internet para consultar dados no Supabase. O aplicativo não possui armazenamento offline dos dados financeiros.

### Android

1. Execute `npm run build`.
2. Execute `npm run cap:sync`.
3. Execute `npm run cap:open:android`.
4. No Android Studio, configure assinatura e gere um Android App Bundle.

### iOS

1. Execute `npm run build` em um ambiente compatível.
2. Execute `npm run cap:sync`.
3. Execute `npm run cap:open:ios` em macOS.
4. Configure assinatura da equipe Apple e gere um Archive no Xcode.

Os projetos apontam para o servidor HTTPS configurado em `capacitor.config.ts`. O identificador atual é `com.abraaoulhoa.familyfinance`.

O build iOS não pode ser realizado diretamente no Windows.

## Segurança

- Somente contas Google autorizadas podem entrar.
- Os e-mails permitidos estão definidos em `src/lib/auth.ts` e no trigger SQL de `supabase-schema.sql`.
- Middleware, callback e rotas de servidor validam novamente o usuário e o provider.
- Todas as tabelas financeiras devem manter RLS ativado.
- Operações em família verificam a associação do usuário no banco.
- Credenciais privadas devem ficar apenas no servidor.
- Nunca commit `service_role`, Client Secret ou outras credenciais.
- URLs assinadas são utilizadas para fotos privadas armazenadas no Supabase.
- Dados importados pela Pluggy são associados à família por meio da service role key, com validação da titularidade da conexão.

Ao ampliar o projeto para outros usuários, centralize a allowlist em uma configuração administrável e revisite o trigger SQL, o middleware e todas as políticas RLS.

## Solução de problemas

### A página solicita configuração do Supabase

- Confirme `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL`.
- Confirme `NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY`.
- Reinicie o servidor após editar `.env.local`.

### Google OAuth falha ou retorna ao login

- Confira o callback configurado no Google Cloud.
- Confira a Site URL e as Redirect URLs no Supabase.
- Confirme que o usuário está na allowlist de e-mails.
- Confirme que o provider registrado é `google`.

### Usuário entra, mas não visualiza dados

- Confira se existe registro em `family_members`.
- Confira se as políticas RLS foram executadas.
- Execute novamente os SQLs na ordem documentada.
- Confirme que o usuário pertence à família criada ou convidada.

### Sincronização retorna erro de configuração

- Configure `FAMILY_FINANCE_SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_SERVICE_ROLE_KEY`.
- Configure `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`.
- Confirme que essas variáveis existem no ambiente privado do servidor ou da Vercel.

### Build do Next.js falha

```powershell
Remove-Item -Recurse -Force .next
npm install
npm run build
```

Use esse procedimento como diagnóstico local; não exclua diretórios compartilhados ou arquivos de configuração do projeto.

## Contribuição

Antes de enviar alterações:

1. Crie uma branch específica.
2. Preserve a tipagem do projeto.
3. Execute `npm run lint`.
4. Execute `npm run build`.
5. Teste autenticação, criação/entrada em família e operações financeiras.
6. Teste alterações no banco em um projeto Supabase separado.
7. Não inclua credenciais, dados reais ou arquivos de ambiente no commit.
