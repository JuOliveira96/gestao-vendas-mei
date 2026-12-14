# Gestão do Vendedor Terceirizado (MEI)

Sistema web para administrar a operação de um vendedor terceirizado de equipamentos de classificação agrícola, da abertura do MEI até o recebimento da comissão.

## O que cobre

| Tela | Para quê |
|---|---|
| Painel | Faturamento vs. limite do MEI, comissões a receber, funil, próximas ações, resultado do mês |
| Funil de vendas | Prospecção → proposta → negociação → fechado → faturado → entregue → pós-venda |
| Clientes / Produtos / Fornecedores | Cadastros; cada fornecedor tem % de comissão e prazo de pagamento |
| Mensagem inicial | Primeiro contato com os clientes cadastrados: abre o WhatsApp (wa.me) ou o e-mail (Gmail ou programa de e-mail) com o texto pronto e registra o envio; "Já enviei" marca os contatos feitos à mão, um a um ou em lote |
| Comissões | Gerada automaticamente ao fechar o pedido; acompanha cobrança e recebimento |
| Financeiro | Receitas e despesas; o recebimento de comissão vira receita sozinho |
| Notas fiscais | Controle das notas emitidas (a emissão é feita no portal da prefeitura / Emissor Nacional) |
| MEI | Dados do MEI, checklist de abertura, DAS mensal e DASN-SIMEI, limite anual |

## Rodar localmente

```powershell
node server.js
```

Abra http://localhost:5173. Sem configuração, roda em **modo demonstração** (dados de exemplo salvos só no navegador).

## Conectar ao Supabase

1. No projeto Supabase certo, abra **SQL Editor** e rode o arquivo `supabase/schema.sql`.
2. Em **Authentication > Providers**, deixe Email habilitado (e crie seu usuário pela tela de login do app).
3. Em **Project Settings > API**, copie a *Project URL* e a chave *publishable* (ou *anon*) para `js/config.js`.
   Nunca use a chave `service_role`/`secret` no front-end.

Todas as tabelas têm RLS: cada usuário só enxerga os próprios dados.

Banco que já existia antes da tela Mensagem inicial: rode uma vez `supabase/2026-12-14-mensagens.sql` no SQL Editor. Enquanto as tabelas não existirem, o app abre normalmente e a tela avisa.

## Observações importantes

- O checklist do app alerta que a atividade de **representante comercial autônomo geralmente não é permitida ao MEI**. Confirme o enquadramento (CNAE) com um contador antes de abrir.
- O limite de faturamento padrão é R$ 81.000/ano (R$ 6.750 por mês de atividade no ano de abertura) e pode ser alterado na tela MEI.
- O valor do DAS muda todo ano; ele é informado ao marcar a guia como paga.
