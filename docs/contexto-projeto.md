# Contexto do projeto: Sistema de gestão do negócio

> Nome: **Gestão** (gestao-nathannolacio). Mesmo formato do contexto da Central, mas é um sistema **separado** (decisão de 2026-12-05).
> Este arquivo é a fonte de verdade do sistema. Toda decisão tomada entra aqui, no mesmo pull request.
> Preços, oferta e regras comerciais ficam em `base/00-perfil-e-decisoes.md`, nos arquivos do projeto do Claude. Este arquivo trata do sistema e de quem trabalha nele.

## 1. O que é

O sistema que roda o negócio de soluções digitais do Nathan (sites, cardápios e catálogos para pequenos negócios e autônomos). Cada etapa do processo comercial e da entrega tem um lugar nele, para nada se perder no WhatsApp ou na cabeça.

Ele cresce **por fases**, e cada fase só é construída quando vai ser usada de verdade.

## 2. Quem usa

- **O Nathan**, como único usuário logado.
- **Os clientes**, só na página pública da proposta (`/proposta/[token]`), sem login.

## 3. Relação com a Central

| | Central (`central-app`) | Gestão (`gestao-nathannolacio`) |
|---|---|---|
| Para quê | Vida pessoal: rotina, tarefas, finanças pessoais | O negócio: leads, propostas, contratos, clientes, financeiro do negócio |
| Quem acessa | Só o Nathan | O Nathan + o cliente na página da proposta |
| Dinheiro | Saldo pessoal, custo de vida, economias | Recebimentos, mensalidades, despesas e metas do negócio |

- Os dois **não se misturam** (decisões de 2026-12-03 e 2026-12-05). O que o negócio paga ao Nathan entra na Central como renda, digitada lá.
- Na Central, "Projetos de trabalho" está fora do escopo justamente porque esse trabalho vive aqui.
- Fundir os dois só volta à mesa com um motivo concreto (ex.: digitar a mesma coisa nos dois todo dia) e passa pelo critério da seção 8.

## 4. Princípios (os mesmos da Central, adaptados)

1. **Começar simples.** A menor versão que resolve o problema real vence.
2. **Uma fase por vez.** A próxima só começa quando a atual está em uso.
3. **Resolver uma dor real** do processo comercial ou da entrega, e não uma ideia interessante.
4. **Integrar antes de reconstruir.** Asaas, ZapSign, WhatsApp e Claude continuam sendo usados por fora. O sistema aponta para eles (link, mensagem pronta, prompt copiado) antes de tentar substituí-los.
5. **Fronteiras claras.** Comercial, Operação e Financeiro mudam sem quebrar um ao outro.
6. **Nada de complexidade antecipada.**
7. **Vender solução, não tecnologia.** Toda tela comercial ajuda a entender o processo do cliente.

## 5. Arquitetura

Monólito Next.js, um deploy e um banco.

| Área | Telas | Regras e dados |
|---|---|---|
| Núcleo | `/hoje` (tela inicial), busca (Ctrl/⌘ K), menu, login | `lib/auth.ts`, `lib/better-auth.ts`, `proxy.ts` |
| Comercial | `/pipeline`, `/leads`, `/propostas`, `/contratos` | `lib/leads.ts`, `lib/journey.ts`, `lib/claude-prompts.ts`, `lib/proposal-*.ts`, `lib/contracts.ts` |
| Operação | `/clientes` | `lib/client-contract.ts`, `lib/document.ts` |
| Financeiro | `/financeiro` (Resumo, Receber, Despesas, Metas) | `lib/plans.ts`, `lib/receivables.ts`, `lib/expenses.ts`, `lib/summary.ts`, `lib/goals.ts` |
| Público | `/proposta/[token]`, `/login` | `app/(publico)/` |

- Telas privadas em `app/(privado)/`, públicas em `app/(publico)/`. O `proxy.ts` protege tudo e libera só uma lista curta.
- Regras de negócio são funções puras em `lib/` com teste ao lado (`*.test.ts`, `npm test`).
- Escrita por Server Actions (sempre `requireUser()` + Zod), leitura por Server Components.
- Dinheiro em centavos inteiros. Nada que pode ser calculado é salvo.

> **Diferença para a Central:** a Gestão nasceu antes e não usa a pasta `modulos/`. Não vale a pena reorganizar só para ficar igual: mantenha a separação por área dentro de `lib/` e `app/(privado)/`.

## 6. Stack (confirmada)

| Camada | Escolha |
|---|---|
| App | Next.js 16 (App Router) + React + TypeScript + Tailwind |
| Banco | PostgreSQL no Neon, com Drizzle |
| Validação | Zod |
| Login | Better Auth (e-mail e senha, sessão no banco) |
| Hospedagem | Vercel (produção em gestao-nathannolacio.vercel.app) |
| Celular | PWA instalável + notificação push quando uma proposta é aprovada |

### 6.1 Visual
Área logada em modo escuro com vidro suave e o dourado como única cor de destaque. A página pública da proposta é clara (marfim). Fontes Inter e Space Grotesk. Tokens em `app/globals.css`.

### 6.2 Branches, banco e publicação
- `feat/*` → `dev` → `main` (produção).
- Migrations são geradas na `feat/*` e aplicadas na `preview/dev` do Neon. Na produção, a ordem é: backup do Neon, migration e só então o merge na `main`. Nada roda migration dentro do build.
- O Nathan testa direto em produção, porque o sistema é de uso próprio (2026-12-03).

## 7. Papéis

Cada papel é um "chapéu" que o Claude veste numa thread. O Nathan é o dono do produto e aprova cada passo.

| Papel | O que faz | Onde está escrito |
|---|---|---|
| **Produto (Nathan)** | Traz a dor e a prioridade. Aprova só no fim, ao revisar o PR pronto (merge) | Este arquivo + `00-perfil-e-decisoes.md` |
| **Agente de Produto** | Transforma a dor em especificação (conceito, telas, regras, casos de borda, o que muda, pronto quando) e decide o que estiver em aberto pela recomendação, registrando a escolha na especificação | Skill `especificacao-produto` |
| **Tech Lead** | Decide a arquitetura pela opção recomendada (registrando opções, prós e contras no PR), quebra a especificação em PRs, cuida das migrations, da publicação e do backup | `CLAUDE.md` do repositório + seção 6.2 |
| **Dev** | Implementa uma especificação por PR, seguindo as regras do projeto, e explica o porquê do que fez | `CLAUDE.md` do repositório |
| **QA** | Confere o "pronto quando" de cada especificação, no navegador, no computador e no celular, com lint, tipos, testes e build verdes antes do merge | Especificação + checks do PR |
| **Comercial** (SDR + Closer + Customer Success) | Leads, abordagem, follow-up, diagnóstico, proposta, fechamento, pós-venda, mensalidade e indicação. É quem mais USA o sistema e quem traz as dores para o Produto | Skill `comercial` |

### 7.1 Processo de toda funcionalidade nova (decisão de 2026-12-05)

Toda funcionalidade nova passa pelo processo inteiro, **sem parar para aprovação entre as etapas**:

1. **Agente de Produto:** especificação no formato da skill `especificacao-produto`. Ponto em aberto é decidido pela recomendação e fica anotado na seção "Decisões tomadas sem o Nathan".
2. **Tech Lead:** plano de PRs e escolhas de arquitetura, pela opção recomendada, com o motivo escrito.
3. **Dev:** um PR por especificação, na `dev`, seguindo as regras do projeto.
4. **QA:** confere o "pronto quando" no navegador (computador e celular), com lint, tipos, testes e build verdes.
5. **Nathan (fim):** recebe um resumo só com o que é novo ou arriscado e as decisões tomadas sem ele, revisa e aprova o merge.

- A aprovação do Nathan é uma só, no fim. Antes disso o processo só para se surgir algo que não pode ser desfeito (produção, banco de produção, apagar dados, mensagem para cliente) ou uma dúvida que mude o objetivo da funcionalidade.
- O **Comercial** não entra nesse processo. Ele só atua em tarefas de vendas e traz as dores do uso para o Produto.
- O processo vai sendo ajustado com o uso. Toda mudança entra no registro de decisões.
- **Fluxo comercial:** o sistema copia um prompt `[Sistema de gestão · etapa X]` e o Comercial responde no formato que a tela espera (lote, mensagem, proposta, contrato).
- **Fora daqui:** marketing e conteúdo (projeto próprio do Nathan) e a construção de sites (skill `site-processo`).


## 8. Critério para criar uma fase ou funcionalidade nova

1. Qual etapa do método ela atende (Nicho, Posicionamento, Vender, Entregar, Indicar, Investir)?
2. Qual dor real do dia a dia ela resolve? Descreva uma situação concreta.
3. Como o Nathan resolve isso hoje (WhatsApp, planilha, Asaas) e o que incomoda?
4. Dá para só apontar para a ferramenta que já existe?
5. Qual é a menor versão útil?
6. A fase anterior já está em uso?

## 9. Roteiro

| Fase | Conteúdo | Situação |
|---|---|---|
| MVP | Propostas com página pública, aprovação e escolha do pagamento | No ar |
| 1 | Leads, follow-up, Hoje, prospecção em lote, pipeline e jornada comercial | No ar |
| 2 | Clientes, fichas, contrato gerado da proposta | No ar (falta a Etapa 2B: status do contrato) |
| 3 | Financeiro: sites no ar, planos, recebimentos, despesas, resumo e metas | No ar desde 2026-12-03 |
| 4 | API/webhook do Asaas + métricas do funil | Só com 3 a 4 mensalistas |

## 10. Decisões em aberto

- [ ] Cadência de follow-up da abordagem (D2, D5 e D10, proposta no 00).
- [ ] Trocar o `previewPrompt` do sistema de `/site-rapido` para `/site-processo`.
- [ ] Etapa 2B dos contratos (status, assinatura, parcelas).
- [ ] Status de proposta perdida/recusada.

## 11. Registro de decisões

| Data | Decisão | Motivo |
|---|---|---|
| 2026-11-02 | O sistema cresce por fases, cada uma só quando for usada | Evitar construir o que não será usado |
| 2026-12-03 | Financeiro do negócio separado das finanças pessoais da Central | Pessoas, perguntas e dinheiro diferentes |
| 2026-12-03 | O Nathan testa em produção | Sistema de uso próprio |
| 2026-12-05 | Gestão e Central continuam separados, com contextos no mesmo formato | A Central já marca o trabalho como fora do escopo, e fundir agora vai contra "um módulo por vez" |
| 2026-12-05 | Toda funcionalidade nova roda Produto → Tech Lead → Dev → QA sem paradas, e o Nathan aprova só no fim | Deixar o processo mais automático, sem esperar aprovação no meio |
| 2026-12-05 | Novo papel Comercial (SDR + Closer + CS), sem agente de marketing | O Nathan quer alguém cuidando do lead até a recorrência; o conteúdo tem projeto próprio |

## 12. Glossário

- **Lead:** negócio em negociação, que ainda não é cliente.
- **Pipeline:** o quadro com os leads por etapa do funil.
- **Follow-up:** o próximo contato combinado com um lead ou cliente.
- **Cortesia:** os 30 dias grátis de hospedagem e manutenção depois que o site vai ao ar.
- **Mensalista:** cliente que paga um plano mensal (Plano Site ou cardápio/catálogo).
- **MRR:** receita recorrente por mês, a soma das mensalidades ativas.
- **SDR / Closer / CS:** pré-venda, fechamento e pós-venda. No projeto, os três ficam com o papel Comercial.
- **Especificação:** o documento aprovado que diz o que uma funcionalidade faz, antes de qualquer código.
