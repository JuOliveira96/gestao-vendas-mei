// Dados de exemplo (só no modo demonstração) para você ver o sistema funcionando.
import * as db from './db.js';
import { today, addDays } from './ui.js';

export async function seedDemo() {
  if (localStorage.getItem('cv:seeded')) return;
  localStorage.setItem('cv:seeded', '1');
  const f1 = await db.insert('fornecedores', { nome: 'AgroClass Equipamentos', cnpj: '12.345.678/0001-90', contato: 'Marcos', telefone: '(11) 4000-1000', email: 'vendas@agroclass.example', comissao_padrao: 6, prazo_pagamento_dias: 30 });
  const f2 = await db.insert('fornecedores', { nome: 'Peneiras Brasil', contato: 'Ana', comissao_padrao: 8, prazo_pagamento_dias: 45 });
  const p1 = await db.insert('produtos', { fornecedor_id: f1.id, nome: 'Medidor de umidade de grãos', sku: 'MU-200', categoria: 'Medidores de umidade', unidade: 'un', preco: 4200, ativo: true });
  const p2 = await db.insert('produtos', { fornecedor_id: f1.id, nome: 'Calador de amostragem 1,5 m', sku: 'CA-150', categoria: 'Calados/amostradores', unidade: 'un', preco: 890, ativo: true });
  const p3 = await db.insert('produtos', { fornecedor_id: f2.id, nome: 'Jogo de peneiras classificadoras (soja)', sku: 'PN-SJ', categoria: 'Peneiras', unidade: 'jogo', preco: 1650, ativo: true });
  const c1 = await db.insert('clientes', { nome: 'Cooperativa Vale Verde', tipo: 'PJ', documento: '98.765.432/0001-10', contato: 'Sr. Paulo', telefone: '(64) 99999-1111', cidade: 'Rio Verde', uf: 'GO', segmento: 'Cooperativa' });
  const c2 = await db.insert('clientes', { nome: 'Fazenda Santa Luzia', tipo: 'PJ', contato: 'Dona Maria', telefone: '(65) 98888-2222', cidade: 'Sorriso', uf: 'MT', segmento: 'Produtor rural' });
  const c3 = await db.insert('clientes', { nome: 'Armazéns Cerrado Ltda', tipo: 'PJ', cidade: 'Uberaba', uf: 'MG', segmento: 'Armazém/Silo' });

  const mk = async (cli, forn, etapa, data, itens, extra = {}) => {
    const total = itens.reduce((a, i) => a + i.q * i.p, 0);
    const pct = forn.comissao_padrao;
    const ped = await db.insert('pedidos', { cliente_id: cli.id, fornecedor_id: forn.id, etapa, data, total, comissao_pct: pct, ...extra });
    for (const i of itens) await db.insert('pedido_itens', { pedido_id: ped.id, produto_id: i.prod.id, descricao: i.prod.nome, quantidade: i.q, preco_unit: i.p });
    return ped;
  };
  const d = today();
  await mk(c1, f1, 'proposta', d, [{ prod: p1, q: 3, p: 4200 }], { proxima_acao_data: addDays(d, 2), proxima_acao_texto: 'Ligar para confirmar proposta' });
  await mk(c3, f2, 'lead', d, [{ prod: p3, q: 4, p: 1650 }], { proxima_acao_data: addDays(d, -1), proxima_acao_texto: 'Enviar catálogo' });
  const ped = await mk(c2, f1, 'faturado', addDays(d, -20), [{ prod: p2, q: 5, p: 890 }, { prod: p1, q: 1, p: 4200 }]);
  await db.insert('comissoes', { pedido_id: ped.id, fornecedor_id: f1.id, valor: Math.round((5 * 890 + 4200) * 0.06 * 100) / 100, vencimento: addDays(d, 10), status: 'a_receber' });
  const ped2 = await mk(c1, f2, 'entregue', addDays(d, -60), [{ prod: p3, q: 6, p: 1650 }], { proxima_acao_data: addDays(d, 5), proxima_acao_texto: 'Pós-venda: perguntar sobre uso das peneiras' });
  const com2 = await db.insert('comissoes', { pedido_id: ped2.id, fornecedor_id: f2.id, valor: 792, vencimento: addDays(d, -15), status: 'recebida', recebido_em: addDays(d, -12) });
  await db.insert('lancamentos', { tipo: 'receita', categoria: 'Comissão', descricao: 'Comissão - Peneiras Brasil / Cooperativa Vale Verde', valor: 792, data: addDays(d, -12), comissao_id: com2.id });
  await db.insert('lancamentos', { tipo: 'despesa', categoria: 'Combustível', descricao: 'Viagem a Rio Verde', valor: 210, data: addDays(d, -8) });
}
