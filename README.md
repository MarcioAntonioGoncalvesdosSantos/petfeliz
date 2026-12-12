# PetFeliz 🐾 — Vercel + Supabase

Sistema real do Pet Shop **PetFeliz**: landing page, login/cadastro, perfil do tutor,
cadastro de pets, agendamento veterinário com horários ocupados bloqueados e painel
administrativo. O site fica na **Vercel** e os dados ficam salvos no **Supabase**
(tutores, pets e agendamentos num banco só — o admin enxerga tudo).

> ⚠️ **Segurança:** nunca coloque a chave `service_role` do Supabase no site nem na
> Vercel. O site usa só a **Project URL** e a chave pública **anon key**. A segurança
> dos dados é feita pelas regras (RLS) do arquivo `supabase/schema.sql`.

---

## Passo 1 — Criar o projeto no Supabase

1. Entre em https://supabase.com e faça login (pode ser com o Google ou GitHub).
2. Clique em **New project**.
3. Dê um nome (ex.: `petfeliz`), crie uma senha forte para o banco (guarde essa senha)
   e escolha a região mais perto do Brasil (ex.: *South America (São Paulo)*, se aparecer).
4. Clique em **Create new project** e espere alguns minutos até ficar pronto.

## Passo 2 — Criar as tabelas (rodar o schema.sql)

1. No menu do Supabase, abra **SQL Editor** → **New query**.
2. Abra o arquivo `supabase/schema.sql` deste projeto, copie **tudo** e cole no editor.
3. Clique em **Run**.
4. Deve aparecer uma mensagem de sucesso. Se rodar de novo, não tem problema:
   o script foi feito para poder repetir.

Isso cria as tabelas `profiles`, `pets` e `appointments`, as regras de segurança
(cada tutor só vê os próprios dados; admin vê tudo), o bloqueio de horário duplicado
e a promoção automática da conta admin.

## Passo 3 — Copiar a URL e a chave pública

1. No Supabase, abra **Project Settings** (engrenagem) → **API**.
2. Copie a **Project URL** (algo como `https://abcdefgh.supabase.co`).
3. Copie a chave **anon public**.
4. **Não** copie nem use a `service_role` no site.

## Passo 4 — (Recomendado) Desativar a confirmação de e-mail

Por padrão, o Supabase pode exigir que a pessoa confirme o e-mail antes de entrar.
Para testar sem fricção (e para clientes não travarem):

1. No Supabase, abra **Authentication** → **Sign In / Providers** → **Email**.
2. Desative **Confirm email** e salve.

Se preferir manter a confirmação ligada, tudo bem: o site avisa a pessoa para
confirmar pelo link enviado ao e-mail dela antes do primeiro login.

## Passo 5 — Subir o projeto na Vercel

O jeito mais simples é pelo GitHub:

1. Crie um repositório novo no GitHub (ex.: `petfeliz`) e suba **o conteúdo desta
   pasta** para ele (sem a pasta `node_modules`, se ela existir).
2. Entre em https://vercel.com, clique em **Add New… → Project** e importe o
   repositório `petfeliz`.
3. A Vercel detecta o Vite sozinha (build `npm run build`, saída `dist`).
   **Antes de clicar em Deploy**, abra **Environment Variables** e cadastre:

   | Nome | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | a Project URL do Passo 3 |
   | `VITE_SUPABASE_ANON_KEY` | a anon public key do Passo 3 |

4. Clique em **Deploy** e espere terminar. Você recebe um link tipo
   `https://petfeliz.vercel.app`.

> Alternativas: dá para usar a Vercel CLI (`npm i -g vercel`, depois `vercel` nesta
> pasta) ou arrastar a pasta do projeto já com build feito. O caminho do GitHub é o
> mais fácil de atualizar depois: cada alteração enviada ao GitHub republica o site.
>
> Se você esquecer as variáveis de ambiente, o site abre mas mostra um aviso de que
> o Supabase não está configurado e o login não funciona. Cadastre as variáveis em
> **Settings → Environment Variables** e faça um novo deploy (**Deployments → ⋯ →
> Redeploy**).

## Passo 6 — Criar a conta do administrador

1. Abra o link do site publicado e clique em **LOGIN / CONTA** → **Cadastre-se**.
2. Cadastre com o e-mail **petshop@magadosites.com** e a senha de teste definida
   no seu prompt: `teste123`.
3. Essa conta vira **administrador automaticamente** (regra do `schema.sql`) e cai
   direto no **Painel Administrativo**.
4. Troque essa senha depois, em **Perfil do Tutor → Alterar senha**, antes de
   divulgar o site de verdade.

## Passo 7 — Testar o fluxo completo

1. Saia da conta admin e crie uma conta de tutor com outro e-mail.
2. No primeiro acesso, o site pede o **Perfil do Tutor** (nome e WhatsApp).
3. Cadastre um pet em **Meus Pets** (pode enviar foto).
4. Em **Agendar Consulta**, escolha o pet, o motivo, uma data de segunda a sábado
   e um horário livre. Horário já ocupado aparece como **“ocupado”** e bloqueado.
5. Entre de novo como admin e confira o agendamento na aba **Agendamentos** —
   dá para mudar o status (Pendente/Confirmado/Concluído/Cancelado) ou excluir.
6. Na aba **Pets & Tutores**, clique num tutor para ver os pets dele.

---

## Como funciona por dentro

- **Tecnologia:** Vite + JavaScript puro (sem framework), `@supabase/supabase-js`.
- **Login:** Supabase Auth (e-mail e senha). Primeiro acesso/perfil incompleto →
  Perfil do Tutor; perfil completo → Meus Pets; admin → Painel Administrativo.
- **Horários:** segunda a sábado, de hora em hora, das 08h às 20h. Os horários
  ocupados vêm de uma função do banco (`occupied_times`) que devolve **só os
  horários**, sem expor dados de outros tutores. O banco também impede dois
  agendamentos ativos no mesmo dia/horário; cancelar libera o horário.
- **Foto do pet:** a imagem é reduzida no navegador (máx. 600px, JPEG) e salva
  como texto (data URL) na coluna `photo_url`, com limite de tamanho. Simples e
  funciona sem configurar nada. Se um dia tiver muitos pets/fotos grandes, o
  caminho é migrar para o **Supabase Storage** (bucket público + URL na mesma
  coluna) — o site já exibe qualquer URL nessa coluna.
- **Administradores:** por segurança, o site não cria login de outra pessoa.
  Para adicionar um admin: a pessoa cria a conta normalmente no site e um admin
  promove o e-mail dela na aba **Administração**. “Remover admin” volta a pessoa
  para tutor, sem apagar a conta. A conta principal
  `petshop@magadosites.com` não pode ser rebaixada pela tela.
- **WhatsApp:** botão flutuante em pílula verde para (41) 99928-6936.
  Para trocar o número, edite a constante `WHATSAPP` em `src/main.js`
  (formato: `55` + DDD + número, só dígitos) e publique de novo.
  Telefone, endereço e horário exibidos estão em `src/main.js` (função `landing`).

## Rodar no seu computador (opcional)

```bash
npm install
cp .env.example .env   # preencha com a URL e a anon key do seu Supabase
npm run dev            # abre em http://localhost:5173
npm run build          # gera a pasta dist/ (o que a Vercel publica)
```

## Limitações honestas

- Sem as variáveis de ambiente, o login não funciona (o site avisa na tela).
- Com a confirmação de e-mail ligada no Supabase, a pessoa só entra depois de
  clicar no link enviado ao e-mail dela (Passo 4 explica como desativar).
- A foto do pet fica no banco como texto comprimido; funciona bem para um pet
  shop pequeno, mas não é o ideal para milhares de fotos (ver Storage acima).
- Não há envio automático de e-mail/WhatsApp de confirmação — o botão de
  WhatsApp abre a conversa com a mensagem pronta, quem envia é a pessoa.
- Horário de funcionamento exibido (Seg–Sáb, 8h às 18h) é o do prompt; a agenda
  de consultas aceita 08h às 20h, também conforme o prompt.

> Site em produção: https://petfeliz-vercel-supabase.vercel.app — WhatsApp (41) 99928-6936, Rua Padre Estanislau Trzebiatowski, 470 - Curitiba - PR.
