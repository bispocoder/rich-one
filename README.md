# RICH ONE

Plataforma Inteligente de Gestão Empresarial — **RICH Technologies**.

Este repositório contém a **Fase 1 — Fundação**: identidade visual, autenticação,
multiempresa, dashboard, banco de dados e permissões com Row Level Security.

## Stack

| Camada    | Tecnologia |
|-----------|------------|
| Frontend  | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, lucide-react |
| Backend   | Supabase (PostgreSQL, Auth, RLS). Storage e Edge Functions entram nas próximas fases |
| Testes DB | SQL puro (`supabase/tests`) rodando em Postgres local ou no Supabase local |

Dependências mantidas no mínimo: sem biblioteca de componentes, sem gerenciador de estado.

## Como rodar localmente

Pré-requisitos: Node 20+, Docker (para o Supabase local).

```bash
npm install
npx supabase start            # sobe Postgres + Auth localmente e aplica as migrations
cp .env.example .env.local    # preencha com API_URL e PUBLISHABLE_KEY mostrados pelo comando acima
npm run dev                   # http://localhost:5173
```

No Supabase local a confirmação de e-mail fica desligada; em produção, ligue-a no painel
(Authentication → Providers → Email) e configure o `Site URL` e as URLs de redirecionamento.

### Testes de isolamento (RLS)

```bash
# Contra o Supabase local (dentro de uma transação que é desfeita no final):
(echo 'begin;'; cat supabase/tests/10_rls_tests.sql; echo 'rollback;') \
  | psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -q -o /dev/null

# Ou em um Postgres puro, sem Docker (usa um stub mínimo do schema auth):
supabase/tests/run_local.sh
```

Os testes cobrem: isolamento entre empresas, cada papel vendo só o que pode, convites
(e-mail errado, reutilização, expiração), regras de proprietário/administrador, proteção do
último proprietário, campos de plano bloqueados para o cliente, admin da RICH sem acesso a
dados internos e usuário anônimo sem acesso.

## Estrutura

```
supabase/
  migrations/
    ..._foundation_schema.sql   tabelas, papéis, permissões, planos
    ..._foundation_rls.sql      funções de acesso, políticas RLS, RPCs, auditoria
  tests/                        testes de RLS
src/
  lib/          cliente Supabase, rótulos, validação CPF/CNPJ
  contexts/     AuthContext (sessão/perfil), CompanyContext (empresa atual + permissões)
  routes/       guards: RequireAuth, RequireCompany, RequirePermission
  components/
    ui/         Button, Field, Card, Badge, Alert, Logo...
    layout/     AppLayout, Sidebar (menu por departamentos), Header (empresa, notificações, perfil)
    dashboard/  MetricGroup
  pages/        auth, onboarding, dashboard, configurações
```

## Arquitetura multiempresa

- **Tenant = `companies`.** Todo dado de negócio (Fase 2 em diante) terá `company_id`.
- **`company_members`** liga usuário × empresa × papel. Um usuário pode estar em várias empresas
  com papéis diferentes; o seletor no cabeçalho troca a empresa ativa.
- **Papéis:** Proprietário, Administrador, Gerente, Financeiro, Comercial, Marketing, Atendente.
- **Permissões** ficam no banco (`permissions` + `role_permissions`). A UI lê as mesmas regras
  (`my_permissions`) só para esconder o que o usuário não pode usar; quem bloqueia de fato é o RLS.
- **Funções de acesso** (`security definer`, `search_path` vazio):
  `company_role`, `is_company_member`, `has_permission`, `is_platform_admin`.
- **Escritas sensíveis por RPC:** `create_company`, `create_invitation`, `accept_invitation`,
  `revoke_invitation`, `update_member`, `remove_member`. O cliente não tem `INSERT/DELETE`
  direto nessas tabelas.
- **Convites:** o token aparece uma única vez; o banco guarda só o hash SHA-256. Vale 7 dias e só
  pode ser aceito pelo mesmo e-mail convidado. O envio por e-mail entra quando houver um provedor;
  por enquanto o link é copiado e enviado pelo administrador.
- **Auditoria:** `audit_logs` é gravado somente pelo banco (criação de empresa, alterações,
  convites, mudanças de papel, saídas).
- **Admin da RICH (`platform_admins`):** vê metadados de empresas e assinaturas, **não** vê
  membros, auditoria nem dados de negócio. Acesso excepcional (suporte) será desenhado na Fase 6
  com autorização do cliente, prazo e registro.

### Padrão para tabelas das próximas fases

```sql
create table public.<tabela> (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ...
);
alter table public.<tabela> enable row level security;
create policy <tabela>_select on public.<tabela> for select to authenticated
  using (public.has_permission(company_id, '<modulo>.view'));
create policy <tabela>_write on public.<tabela> for all to authenticated
  using (public.has_permission(company_id, '<modulo>.manage'))
  with check (public.has_permission(company_id, '<modulo>.manage'));
create index on public.<tabela> (company_id);
```

## Diretrizes seguidas

- Nenhum número fictício: indicadores sem fonte de dados aparecem como “—”, com a explicação.
- Módulos ainda não lançados aparecem no menu como “Em breve”, sem clique.
- Só a chave **pública** do Supabase vai para o frontend. Chaves de IA, Meta e gateway de
  pagamento ficarão em Edge Functions.
- Planos (Starter R$ 99, Professional R$ 199, Business R$ 299) estão cadastrados com seus módulos;
  os **limites numéricos** (usuários, consumo de IA, automações) ainda não foram definidos e
  ficam vazios até decisão da RICH Technologies.
- Assinaturas nascem com status `pending` (cobrança não configurada) até a integração do gateway.

## Próximas fases

2. Financeiro, CRM, Tarefas, Relatórios básicos
3. Agente de IA, base de conhecimento, controle de consumo, WhatsApp Business Platform
4. Redes sociais (Instagram/Facebook), calendário editorial, RICH Content AI
5. RICH Automations
6. Planos, pagamentos, painel administrativo da RICH, onboarding

---
© RICH Technologies. RICH ONE é um produto proprietário da RICH Technologies.
