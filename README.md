# Gestão do Vendedor Terceirizado (MEI)

Sistema web para administrar a operação de um vendedor terceirizado de equipamentos de classificação agrícola, da abertura do MEI até o recebimento da comissão.

## O que cobre

| Tela | Para quê |
|---|---|
| Painel | Faturamento vs. limite do MEI, comissões a receber, funil, próximas ações, resultado do mês |
| Funil de vendas | Prospecção → proposta → negociação → fechado → faturado → entregue → pós-venda |
| Clientes / Produtos / Fornecedores | Cadastros; clientes filtrados pela ordem de abordagem do CRM (Paraná primeiro); produtos com foto (arquivo enviado ou link), custo, imposto e margem; cada fornecedor tem % de comissão (sobre a venda ou sobre o lucro) e prazo de pagamento |
| Mensagem inicial | Primeiro contato com os clientes cadastrados: abre o WhatsApp (wa.me) ou o e-mail (Gmail ou programa de e-mail) com o texto pronto e registra o envio; "Já enviei" marca os contatos feitos à mão, um a um ou em lote |
| Roteiros | Manual de operação comercial da Callibra: princípios, roteiros com botão Copiar, objeções, cadência, ficha de qualificação e o que oferecer por segmento |
| Importar planilhas | Lê no navegador o CRM (Callibra_CRM_Comercial.xlsx) e a tabela de preços e grava no banco: clientes por empresa e cidade com os canais, contatos já iniciados como mensagem feita à mão, produtos com custo e descrição do catálogo, fornecedor Callibra com 30% do lucro. Pode repetir sem duplicar |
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

Banco que já existia: rode uma vez, no SQL Editor, `supabase/2026-12-14-mensagens.sql` (tela Mensagem inicial), `supabase/2026-12-14-conteudo-callibra.sql` (importação, custos e comissão sobre o lucro) e `supabase/2026-12-14-imagens-produtos.sql` (foto dos produtos; cria a pasta pública "produtos" no Storage). Enquanto não rodar, o app abre normalmente, esconde os campos novos e avisa.

O repositório é público: contatos, preços e custos não ficam no código, só no banco, pela tela Importar planilhas.

## Observações importantes

- O checklist do app alerta que a atividade de **representante comercial autônomo geralmente não é permitida ao MEI**. Confirme o enquadramento (CNAE) com um contador antes de abrir.
- O limite de faturamento padrão é R$ 81.000/ano (R$ 6.750 por mês de atividade no ano de abertura) e pode ser alterado na tela MEI.
- O valor do DAS muda todo ano; ele é informado ao marcar a guia como paga.
