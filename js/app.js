import * as db from './db.js';
import { seedDemo } from './demo.js';
import { html, raw, brl, fdate, today, iso, addDays, round2, sum, toast } from './ui.js';

// ============================================================
// Estado e utilitários
// ============================================================
const S = {};
db.TABLES.forEach((t) => (S[t] = []));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const byId = (t, id) => S[t].find((r) => r.id === id);
const nome = (t, id, k = 'nome') => byId(t, id)?.[k] ?? '—';
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const U = { mes: today().slice(0, 7), comFiltro: 'abertas' }; // estado de interface
const ACT = {};

const ETAPAS = [
  ['lead', 'Prospecção'], ['contato', 'Contato feito'], ['proposta', 'Proposta enviada'], ['negociacao', 'Negociação'],
  ['ganho', 'Fechado (ganho)'], ['faturado', 'Faturado'], ['entregue', 'Entregue'], ['pos_venda', 'Pós-venda'], ['perdido', 'Perdido'],
];
const ETAPA_NOME = Object.fromEntries(ETAPAS);
const ABERTAS = ['lead', 'contato', 'proposta', 'negociacao'];
const FECHADAS = ['ganho', 'faturado', 'entregue', 'pos_venda'];

const CHECKLIST_PADRAO = [
  ['Conferir se a sua ocupação pode ser MEI', 'Consulte a lista de ocupações permitidas no Portal do Empreendedor. Atenção: a atividade de representante comercial autônomo, em geral, NÃO consta como permitida ao MEI. Confirme o CNAE com um contador antes de abrir.'],
  ['Ter conta gov.br nível prata ou ouro', 'Necessária para formalizar o MEI e acessar os serviços do governo.'],
  ['Formalizar o MEI no Portal do Empreendedor', 'gov.br/mei - gratuito. Ao final, é gerado o CNPJ.'],
  ['Baixar o CCMEI (Certificado de MEI)', 'Guarde o PDF: é o seu comprovante para bancos, fornecedores e licitações.'],
  ['Verificar alvará / licença na prefeitura', 'Confirme se a sua atividade e o local de atuação exigem licença municipal.'],
  ['Abrir conta bancária PJ (ou separar as finanças)', 'Separe o dinheiro da empresa do dinheiro da família desde o primeiro dia.'],
  ['Cadastrar-se para emitir nota fiscal de serviço (NFS-e)', 'Veja com a prefeitura ou no Emissor Nacional se o MEI emite a nota por lá.'],
  ['Fechar contrato com cada fornecedor', 'Contrato de comissão/representação: percentual, prazo de pagamento, território, exclusividade. Vale revisar com contador ou advogado.'],
  ['Cadastrar fornecedores e produtos neste sistema', 'Assim as comissões são calculadas automaticamente em cada pedido.'],
  ['Gerar as obrigações do ano (DAS e DASN)', 'Na tela MEI, botão "Gerar obrigações do ano".'],
  ['Registrar todo mês a receita bruta', 'O MEI deve manter o relatório mensal de receitas brutas. Aqui, isso é feito pelos lançamentos de receita.'],
];

async function refresh() {
  U.faltaTabela = false;
  const res = await Promise.all(db.TABLES.map((t) => db.list(t).catch((e) => {
    if (!db.OPCIONAIS.has(t)) throw e;
    console.warn(`Tabela ${t} indisponível:`, e.message || e);
    U.faltaTabela = true;
    return [];
  })));
  db.TABLES.forEach((t, i) => (S[t] = res[i]));
}
async function mutate(fn) {
  try { await fn(); await refresh(); route(); }
  catch (e) { console.error(e); toast(e.message || String(e), 'err'); await refresh().catch(() => {}); route(); }
}

// ============================================================
// Regras de negócio
// ============================================================
const faturamentoAno = (ano) => sum(S.lancamentos.filter((l) => l.tipo === 'receita' && l.data.startsWith(String(ano))), 'valor');
function limiteAno(ano) {
  const p = S.perfil_mei[0];
  const anual = Number(p?.limite_anual) || 81000;
  if (p?.data_abertura && Number(p.data_abertura.slice(0, 4)) === ano) {
    const meses = 12 - (Number(p.data_abertura.slice(5, 7)) - 1); // mês de abertura conta
    return round2((anual / 12) * meses);
  }
  return anual;
}

async function syncComissao(p) {
  const ex = S.comissoes.find((c) => c.pedido_id === p.id) || (await db.list('comissoes')).find((c) => c.pedido_id === p.id);
  const valor = round2((Number(p.total) * Number(p.comissao_pct)) / 100);
  if (FECHADAS.includes(p.etapa)) {
    if (ex) {
      if (ex.status !== 'recebida') await db.update('comissoes', ex.id, { valor, fornecedor_id: p.fornecedor_id });
    } else {
      const prazo = Number(byId('fornecedores', p.fornecedor_id)?.prazo_pagamento_dias ?? 30);
      await db.insert('comissoes', clean({ pedido_id: p.id, fornecedor_id: p.fornecedor_id, valor, vencimento: addDays(p.data, prazo), status: 'prevista' }));
    }
  } else if (ex && ex.status === 'prevista') {
    await db.remove('comissoes', ex.id);
  }
}

async function syncObrigacaoLanc(o) {
  await db.removeWhere('lancamentos', 'obrigacao_id', o.id);
  if (o.pago && Number(o.valor) > 0) {
    await db.insert('lancamentos', {
      tipo: 'despesa', categoria: o.tipo === 'DAS' ? 'Impostos (DAS)' : 'Impostos', obrigacao_id: o.id,
      descricao: `${o.tipo}${o.competencia ? ' ' + o.competencia : ''}${o.descricao ? ' - ' + o.descricao : ''}`,
      valor: o.valor, data: o.pago_em || today(),
    });
  }
}

// ============================================================
// Formulários (modal)
// ============================================================
const dlg = $('#dlg');
function fieldHtml(f, val) {
  const v = val ?? f.def ?? '';
  const req = f.req ? 'required' : '';
  let inp;
  if (f.t === 'select') {
    const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
    inp = html`<select name="${f.k}" ${req}>${f.req && v !== '' ? '' : html`<option value="">${f.req ? 'Selecione…' : '—'}</option>`}${opts.map(([a, b]) => html`<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${b}</option>`)}</select>`;
  } else if (f.t === 'textarea') {
    inp = html`<textarea name="${f.k}" rows="${f.rows || 3}">${v}</textarea>`;
  } else if (f.t === 'checkbox') {
    return html`<label class="chk ${f.w ? 'wide' : ''}"><input type="checkbox" name="${f.k}" ${v === true || v === 'true' ? 'checked' : ''}><span>${f.l}</span></label>`;
  } else {
    const type = f.t === 'money' || f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : 'text';
    const step = f.t === 'money' ? 'step="0.01"' : f.t === 'number' ? 'step="any"' : '';
    const list = f.list ? `list="dl_${f.k}"` : '';
    inp = html`<input type="${type}" name="${f.k}" value="${v}" ${raw(step)} ${raw(list)} ${req}>${f.list ? html`<datalist id="dl_${f.k}">${f.list.map((x) => html`<option value="${x}">`)}</datalist>` : ''}`;
  }
  return html`<label class="${f.w ? 'wide' : ''}"><span>${f.l}${f.req ? ' *' : ''}</span>${inp}</label>`;
}
function readForm(fields, form) {
  const fd = new FormData(form), o = {};
  for (const f of fields) {
    if (f.t === 'checkbox') { o[f.k] = fd.has(f.k); continue; }
    let v = fd.get(f.k);
    if (v === null || String(v).trim() === '') v = null;
    else if (f.t === 'money' || f.t === 'number') v = Number(v);
    else v = String(v).trim();
    o[f.k] = v;
  }
  return o;
}
function openForm({ title, fields, values = {}, note, onSave, onDelete, extraHtml = '', onReady }) {
  dlg.innerHTML = html`<form class="form"><h2>${title}</h2>${note ? html`<p class="note">${note}</p>` : ''}
    <div class="grid">${fields.map((f) => fieldHtml(f, values[f.k]))}</div>${extraHtml}
    <div class="actions">${onDelete ? html`<button type="button" class="btn danger" data-d="del">Excluir</button>` : ''}<span class="sp"></span>
    <button type="button" class="btn" data-d="cancel">Cancelar</button><button class="btn primary">Salvar</button></div></form>`.s;
  const form = $('form', dlg);
  form.onsubmit = async (e) => { e.preventDefault(); const vals = readForm(fields, form); dlg.close(); await onSave(vals, form); };
  $('[data-d=cancel]', form).onclick = () => dlg.close();
  const d = $('[data-d=del]', form);
  if (d) d.onclick = async () => { if (confirm('Excluir este registro? Essa ação não pode ser desfeita.')) { dlg.close(); await onDelete(); } };
  onReady?.(form);
  dlg.showModal();
}

// ============================================================
// Cadastros genéricos (CRUD)
// ============================================================
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const opt = (t, k = 'nome') => () => S[t].map((r) => [r.id, r[k]]);
const badge = (txt, c = '') => html`<span class="badge ${c}">${txt}</span>`;

const CFG = {
  clientes: {
    nome: 'cliente', add: 'Novo cliente', empty: 'Nenhum cliente cadastrado ainda.',
    fields: () => [
      { k: 'nome', l: 'Nome / Razão social', req: true, w: 1 },
      { k: 'tipo', l: 'Tipo', t: 'select', req: true, def: 'PJ', opts: [['PJ', 'Pessoa jurídica'], ['PF', 'Pessoa física']] },
      { k: 'documento', l: 'CPF / CNPJ' }, { k: 'contato', l: 'Pessoa de contato' }, { k: 'telefone', l: 'Telefone / WhatsApp' },
      { k: 'email', l: 'E-mail' }, { k: 'cidade', l: 'Cidade' }, { k: 'uf', l: 'UF', t: 'select', opts: UFS.map((u) => [u, u]) },
      { k: 'segmento', l: 'Segmento', list: ['Produtor rural', 'Cooperativa', 'Armazém/Silo', 'Indústria', 'Revenda', 'Laboratório'] },
      { k: 'observacoes', l: 'Observações', t: 'textarea', w: 1 },
    ],
    cols: [
      { l: 'Cliente', v: (r) => html`<b>${r.nome}</b><br><small>${r.segmento || ''}</small>` },
      { l: 'Local', v: (r) => [r.cidade, r.uf].filter(Boolean).join(' / ') || '—' },
      { l: 'Contato', v: (r) => html`${r.contato || ''}<br><small>${r.telefone || ''}</small>` },
      { l: 'Mensagem inicial', v: (r) => { const m = msgsIniciais(r.id); return m.length ? badge(`enviada ${fdate(m[0].enviado_em)}`, 'g') : badge('falta enviar', 'y'); } },
      { l: 'Pedidos', cls: 'r', v: (r) => { const ps = S.pedidos.filter((p) => p.cliente_id === r.id && FECHADAS.includes(p.etapa)); return html`${S.pedidos.filter((p) => p.cliente_id === r.id).length} <small>(${brl(sum(ps, 'total'))} fechado)</small>`; } },
    ],
  },
  fornecedores: {
    nome: 'fornecedor', add: 'Novo fornecedor', empty: 'Cadastre os fornecedores cujos equipamentos você vende.',
    fields: () => [
      { k: 'nome', l: 'Nome / Razão social', req: true, w: 1 }, { k: 'cnpj', l: 'CNPJ' }, { k: 'contato', l: 'Pessoa de contato' },
      { k: 'telefone', l: 'Telefone' }, { k: 'email', l: 'E-mail' },
      { k: 'comissao_padrao', l: 'Comissão padrão (%)', t: 'number', req: true, def: 5 },
      { k: 'prazo_pagamento_dias', l: 'Prazo de pagamento da comissão (dias)', t: 'number', req: true, def: 30 },
      { k: 'observacoes', l: 'Observações (regras do contrato, território…)', t: 'textarea', w: 1 },
    ],
    cols: [
      { l: 'Fornecedor', v: (r) => html`<b>${r.nome}</b><br><small>${r.cnpj || ''}</small>` },
      { l: 'Contato', v: (r) => html`${r.contato || ''}<br><small>${r.telefone || r.email || ''}</small>` },
      { l: 'Comissão', cls: 'r', v: (r) => `${r.comissao_padrao}%` },
      { l: 'Prazo', cls: 'r', v: (r) => `${r.prazo_pagamento_dias} dias` },
      { l: 'Produtos', cls: 'r', v: (r) => S.produtos.filter((p) => p.fornecedor_id === r.id).length },
    ],
  },
  produtos: {
    nome: 'produto', add: 'Novo produto', empty: 'Cadastre os equipamentos de classificação que você vende.',
    fields: () => [
      { k: 'nome', l: 'Produto', req: true, w: 1 }, { k: 'sku', l: 'Código / SKU' },
      { k: 'fornecedor_id', l: 'Fornecedor', t: 'select', req: true, opts: opt('fornecedores') },
      { k: 'categoria', l: 'Categoria', list: ['Peneiras', 'Balanças', 'Medidores de umidade', 'Calados/amostradores', 'Divisores de amostra', 'Kits de classificação', 'Outros'] },
      { k: 'unidade', l: 'Unidade', req: true, def: 'un' }, { k: 'preco', l: 'Preço de venda (R$)', t: 'money', req: true, def: 0 },
      { k: 'ativo', l: 'Produto ativo (aparece nos pedidos)', t: 'checkbox', def: true, w: 1 },
      { k: 'observacoes', l: 'Observações', t: 'textarea', w: 1 },
    ],
    cols: [
      { l: 'Produto', v: (r) => html`<b>${r.nome}</b><br><small>${r.sku || ''}</small>` },
      { l: 'Fornecedor', v: (r) => nome('fornecedores', r.fornecedor_id) }, { l: 'Categoria', v: (r) => r.categoria || '—' },
      { l: 'Preço', cls: 'r', v: (r) => brl(r.preco) }, { l: '', v: (r) => (r.ativo ? '' : badge('inativo')) },
    ],
  },
  lancamentos: {
    nome: 'lançamento', add: 'Novo lançamento', empty: 'Nenhum lançamento neste mês.',
    defaults: () => ({ data: today() }),
    fields: () => [
      { k: 'tipo', l: 'Tipo', t: 'select', req: true, def: 'despesa', opts: [['receita', 'Receita (entrada)'], ['despesa', 'Despesa (saída)']] },
      { k: 'data', l: 'Data', t: 'date', req: true, def: today() },
      { k: 'descricao', l: 'Descrição', req: true, w: 1 },
      { k: 'categoria', l: 'Categoria', list: ['Comissão', 'Combustível', 'Hospedagem', 'Alimentação', 'Amostras/Material de demonstração', 'Telefone/Internet', 'Impostos (DAS)', 'Contador', 'Outros'] },
      { k: 'valor', l: 'Valor (R$)', t: 'money', req: true },
    ],
    cols: [
      { l: 'Data', v: (r) => fdate(r.data) }, { l: 'Descrição', v: (r) => html`${r.descricao}<br><small>${r.categoria || ''}</small>` },
      { l: 'Valor', cls: 'r', v: (r) => html`<b class="${r.tipo === 'receita' ? 'pos' : 'neg'}">${r.tipo === 'receita' ? '+' : '−'} ${brl(r.valor)}</b>` },
    ],
    sort: (a, b) => b.data.localeCompare(a.data),
  },
  notas: {
    nome: 'nota fiscal', add: 'Registrar nota', empty: 'Nenhuma nota registrada. A emissão é feita no portal da prefeitura / Emissor Nacional; aqui você guarda o controle.',
    fields: () => [
      { k: 'numero', l: 'Número da nota' }, { k: 'data_emissao', l: 'Data de emissão', t: 'date', req: true, def: today() },
      { k: 'tomador', l: 'Tomador (quem pagou: fornecedor ou cliente)', w: 1 },
      { k: 'comissao_id', l: 'Comissão relacionada', t: 'select', opts: () => S.comissoes.map((c) => [c.id, `${nome('fornecedores', c.fornecedor_id)} - ${brl(c.valor)} (${nome('clientes', byId('pedidos', c.pedido_id)?.cliente_id)})`]), w: 1 },
      { k: 'valor', l: 'Valor (R$)', t: 'money', req: true }, { k: 'status', l: 'Situação', t: 'select', req: true, def: 'emitida', opts: [['emitida', 'Emitida'], ['cancelada', 'Cancelada']] },
      { k: 'link', l: 'Link do PDF / XML', w: 1 }, { k: 'observacoes', l: 'Observações', t: 'textarea', w: 1 },
    ],
    cols: [
      { l: 'Nº', v: (r) => r.numero || '—' }, { l: 'Emissão', v: (r) => fdate(r.data_emissao) }, { l: 'Tomador', v: (r) => r.tomador || '—' },
      { l: 'Valor', cls: 'r', v: (r) => brl(r.valor) }, { l: '', v: (r) => badge(r.status, r.status === 'emitida' ? 'g' : 'r') },
    ],
    sort: (a, b) => b.data_emissao.localeCompare(a.data_emissao),
  },
  obrigacoes: {
    nome: 'obrigação',
    fields: () => [
      { k: 'tipo', l: 'Tipo', t: 'select', req: true, def: 'DAS', opts: [['DAS', 'DAS (mensal)'], ['DASN', 'DASN-SIMEI (anual)'], ['OUTRA', 'Outra']] },
      { k: 'competencia', l: 'Competência (ex.: 03/2027)' }, { k: 'descricao', l: 'Descrição', w: 1 },
      { k: 'vencimento', l: 'Vencimento', t: 'date', req: true }, { k: 'valor', l: 'Valor (R$)', t: 'money' },
      { k: 'pago', l: 'Já foi pago', t: 'checkbox' }, { k: 'pago_em', l: 'Pago em', t: 'date' },
    ],
    after: (o) => syncObrigacaoLanc(o),
  },
  comissoes: {
    nome: 'comissão',
    fields: () => [
      { k: 'valor', l: 'Valor da comissão (R$)', t: 'money', req: true }, { k: 'vencimento', l: 'Previsão de pagamento pelo fornecedor', t: 'date' },
    ],
  },
};

function tableHtml(key, rows) {
  const c = CFG[key];
  if (c.sort) rows = [...rows].sort(c.sort);
  return html`<div class="card"><div class="bar"><input data-filter placeholder="Buscar…"><span class="sp"></span><button class="btn primary" data-act="new" data-t="${key}">+ ${c.add}</button></div>
    ${rows.length ? html`<div class="tw"><table><thead><tr>${c.cols.map((x) => html`<th class="${x.cls || ''}">${x.l}</th>`)}</tr></thead><tbody>
    ${rows.map((r) => html`<tr data-act="edit" data-t="${key}" data-id="${r.id}">${c.cols.map((x) => html`<td class="${x.cls || ''}">${x.v(r)}</td>`)}</tr>`)}</tbody></table></div>` : html`<p class="empty">${c.empty}</p>`}</div>`;
}
function openEntity(t, id) {
  const c = CFG[t], row = id ? byId(t, id) : null;
  openForm({
    title: (row ? 'Editar ' : 'Novo(a) ') + c.nome, fields: c.fields(), values: row || c.defaults?.() || {},
    onSave: (v) => mutate(async () => {
      const saved = row ? await db.update(t, row.id, v) : await db.insert(t, clean(v));
      await c.after?.(saved);
    }),
    onDelete: row ? () => mutate(() => db.remove(t, row.id)) : null,
  });
}
ACT.new = (el) => openEntity(el.dataset.t);
ACT.edit = (el) => openEntity(el.dataset.t, el.dataset.id);

// ============================================================
// Painel
// ============================================================
function gauge(fat, lim) {
  const pct = lim ? (fat / lim) * 100 : 0;
  const cls = pct > 100 ? 'danger' : pct >= 80 ? 'warn' : '';
  const msg = pct > 120 ? 'Acima de 120% do limite: risco de desenquadramento retroativo. Fale com seu contador.'
    : pct > 100 ? 'Acima do limite: o excesso (até 20%) gera imposto complementar. Fale com seu contador.'
    : pct >= 80 ? 'Atenção: você já passou de 80% do limite anual do MEI.' : 'Dentro do limite.';
  return html`<div class="gauge ${cls}"><i style="width:${Math.min(pct, 100)}%"></i></div><small>${pct.toFixed(1)}% do limite de ${brl(lim)} - ${msg}</small>`;
}
function painel() {
  const ano = new Date().getFullYear(), hoje = today();
  const fat = faturamentoAno(ano), lim = limiteAno(ano);
  const abertas = S.pedidos.filter((p) => ABERTAS.includes(p.etapa));
  const aReceber = S.comissoes.filter((c) => c.status !== 'recebida');
  const vencidas = aReceber.filter((c) => c.vencimento && c.vencimento < hoje);
  const doMes = S.lancamentos.filter((l) => l.data.startsWith(U.mes));
  const rec = sum(doMes.filter((l) => l.tipo === 'receita'), 'valor'), desp = sum(doMes.filter((l) => l.tipo === 'despesa'), 'valor');
  const obr = S.obrigacoes.filter((o) => !o.pago).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 5);
  const acoes = S.pedidos.filter((p) => p.proxima_acao_data && p.etapa !== 'perdido').sort((a, b) => a.proxima_acao_data.localeCompare(b.proxima_acao_data)).slice(0, 6);
  const ck = S.checklist_mei, ckOk = ck.filter((c) => c.concluido).length;
  return html`<div class="head"><div><h1>Painel</h1><p>Visão geral do seu negócio hoje.</p></div></div>
  <div class="cards">
    <div class="card kpi"><div class="l">Faturamento ${ano} (limite MEI)</div><div class="v">${brl(fat)}</div>${gauge(fat, lim)}</div>
    <div class="card kpi"><div class="l">Comissões a receber</div><div class="v">${brl(sum(aReceber, 'valor'))}</div><div class="s">${aReceber.length} comissão(ões)${vencidas.length ? html` · <b class="neg">${vencidas.length} atrasada(s)</b>` : ''}</div></div>
    <div class="card kpi"><div class="l">Negócios em andamento</div><div class="v">${abertas.length}</div><div class="s">${brl(sum(abertas, 'total'))} em propostas e negociações</div></div>
    <div class="card kpi"><div class="l">Resultado do mês</div><div class="v ${rec - desp >= 0 ? 'pos' : 'neg'}">${brl(rec - desp)}</div><div class="s">Receitas ${brl(rec)} · Despesas ${brl(desp)}</div></div>
  </div>
  <div class="two">
    <div class="card"><h2>Próximas ações com clientes</h2>${acoes.length ? html`<ul class="list">${acoes.map((p) => html`<li data-act="editPedido" data-id="${p.id}"><span><b>${nome('clientes', p.cliente_id)}</b><br><small>${p.proxima_acao_texto || ETAPA_NOME[p.etapa]}</small></span><span>${badge(fdate(p.proxima_acao_data), p.proxima_acao_data < hoje ? 'r' : p.proxima_acao_data === hoje ? 'y' : '')}</span></li>`)}</ul>` : html`<p class="empty">Nenhuma ação agendada. Defina a "próxima ação" nos pedidos.</p>`}</div>
    <div class="card"><h2>Obrigações do MEI</h2>${obr.length ? html`<ul class="list">${obr.map((o) => html`<li data-act="edit" data-t="obrigacoes" data-id="${o.id}"><span><b>${o.tipo} ${o.competencia || ''}</b></span><span>${badge(fdate(o.vencimento), o.vencimento < hoje ? 'r' : '')}</span></li>`)}</ul>` : html`<p class="empty">Nada pendente. Gere as obrigações do ano na tela MEI.</p>`}
      <p style="margin-top:10px"><small>Checklist de abertura: ${ckOk}/${ck.length} itens concluídos.</small></p></div>
  </div>`;
}

// ============================================================
// MEI
// ============================================================
const PERFIL_FIELDS = () => [
  { k: 'nome', l: 'Seu nome' }, { k: 'razao_social', l: 'Nome empresarial (MEI)' }, { k: 'cnpj', l: 'CNPJ' }, { k: 'cnae', l: 'CNAE / ocupação principal' },
  { k: 'data_abertura', l: 'Data de abertura', t: 'date' }, { k: 'limite_anual', l: 'Limite anual de faturamento (R$)', t: 'money', req: true, def: 81000 },
];
ACT.editPerfil = () => {
  const row = S.perfil_mei[0];
  openForm({
    title: 'Dados do MEI', fields: PERFIL_FIELDS(), values: row || {},
    note: 'O limite padrão do MEI é R$ 81.000 por ano (R$ 6.750 por mês de atividade no ano de abertura). Confira se mudou.',
    onSave: (v) => mutate(() => (row ? db.update('perfil_mei', row.id, v) : db.insert('perfil_mei', clean(v)))),
  });
};
ACT.toggleCheck = (el) => mutate(() => db.update('checklist_mei', el.dataset.id, { concluido: el.checked, concluido_em: el.checked ? today() : null }));
ACT.addCheck = () => openForm({
  title: 'Novo item do checklist', fields: [{ k: 'titulo', l: 'Item', req: true, w: 1 }, { k: 'detalhe', l: 'Detalhes', t: 'textarea', w: 1 }],
  onSave: (v) => mutate(() => db.insert('checklist_mei', { ...clean(v), ordem: S.checklist_mei.length + 1 })),
});
ACT.delCheck = (el) => { if (confirm('Remover este item do checklist?')) mutate(() => db.remove('checklist_mei', el.dataset.id)); };
ACT.gerarObrigacoes = () => {
  const ano = new Date().getFullYear();
  mutate(async () => {
    const exist = new Set(S.obrigacoes.map((o) => `${o.tipo}|${o.competencia}`));
    const novas = [];
    for (let m = 1; m <= 12; m++) {
      const comp = `${String(m).padStart(2, '0')}/${ano}`;
      if (exist.has(`DAS|${comp}`)) continue;
      const venc = iso(new Date(ano, m, 20)); // dia 20 do mês seguinte
      novas.push({ tipo: 'DAS', competencia: comp, descricao: 'DAS-MEI mensal', vencimento: venc });
    }
    if (!exist.has(`DASN|${ano}`)) novas.push({ tipo: 'DASN', competencia: String(ano), descricao: `Declaração Anual DASN-SIMEI (ano-calendário ${ano})`, vencimento: `${ano + 1}-05-31` });
    await db.insertMany('obrigacoes', novas);
    toast(novas.length ? `${novas.length} obrigações criadas` : 'Já existem obrigações para este ano');
  });
};
ACT.pagarObr = (el) => {
  const o = byId('obrigacoes', el.dataset.id);
  if (!o.pago && !(Number(o.valor) > 0)) { openEntity('obrigacoes', o.id); toast('Informe o valor pago e marque como pago'); return; }
  mutate(async () => { const u = await db.update('obrigacoes', o.id, o.pago ? { pago: false, pago_em: null } : { pago: true, pago_em: today() }); await syncObrigacaoLanc(u); });
};
function mei() {
  const p = S.perfil_mei[0], ano = new Date().getFullYear(), hoje = today();
  const ck = [...S.checklist_mei].sort((a, b) => a.ordem - b.ordem), ok = ck.filter((c) => c.concluido).length;
  const obr = [...S.obrigacoes].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  return html`<div class="head"><div><h1>MEI</h1><p>Da abertura às obrigações do dia a dia.</p></div></div>
  <div class="two" style="margin-bottom:16px">
    <div class="card"><div class="bar"><h2 style="margin:0">Dados do MEI</h2><span class="sp"></span><button class="btn sm" data-act="editPerfil">Editar</button></div>
      ${p ? html`<p><b>${p.razao_social || p.nome || '—'}</b></p><p><small>CNPJ ${p.cnpj || '—'} · CNAE ${p.cnae || '—'}<br>Aberto em ${fdate(p.data_abertura)}</small></p>` : html`<p class="empty">Ainda sem dados. Clique em Editar para preencher.</p>`}</div>
    <div class="card"><h2>Limite de faturamento ${ano}</h2><div class="kpi"><div class="v">${brl(faturamentoAno(ano))}</div></div>${gauge(faturamentoAno(ano), limiteAno(ano))}</div>
  </div>
  <div class="card"><div class="bar"><h2 style="margin:0">Checklist de abertura e regularização <small>(${ok}/${ck.length})</small></h2><span class="sp"></span><button class="btn sm" data-act="addCheck">+ Item</button></div>
    <div class="gauge"><i style="width:${ck.length ? (ok / ck.length) * 100 : 0}%"></i></div>
    <ul class="chk-list">${ck.map((c) => html`<li class="${c.concluido ? 'done' : ''}"><input type="checkbox" data-change="toggleCheck" data-id="${c.id}" ${c.concluido ? 'checked' : ''}><div style="flex:1"><div class="t">${c.titulo}</div><div class="d">${c.detalhe || ''}</div></div><button class="btn sm" data-act="delCheck" data-id="${c.id}" title="Remover">×</button></li>`)}</ul></div>
  <div class="card"><div class="bar"><h2 style="margin:0">Obrigações (DAS e DASN-SIMEI)</h2><span class="sp"></span><button class="btn sm" data-act="new" data-t="obrigacoes">+ Manual</button><button class="btn sm primary" data-act="gerarObrigacoes">Gerar obrigações de ${ano}</button></div>
    ${obr.length ? html`<div class="tw"><table><thead><tr><th>Tipo</th><th>Competência</th><th>Vencimento</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
    ${obr.map((o) => html`<tr data-act="edit" data-t="obrigacoes" data-id="${o.id}"><td><b>${o.tipo}</b></td><td>${o.competencia || ''}</td><td>${fdate(o.vencimento)}</td><td class="r">${o.valor ? brl(o.valor) : '—'}</td>
      <td>${o.pago ? badge('pago em ' + fdate(o.pago_em), 'g') : o.vencimento < hoje ? badge('atrasado', 'r') : badge('a pagar', 'y')}</td>
      <td class="r"><button class="btn sm" data-act="pagarObr" data-id="${o.id}">${o.pago ? 'Desfazer' : 'Marcar pago'}</button></td></tr>`)}</tbody></table></div>`
      : html`<p class="empty">Nenhuma obrigação. Clique em "Gerar obrigações de ${ano}" para criar os 12 DAS e a declaração anual.</p>`}
    <p><small>O DAS vence todo dia 20 (referente ao mês anterior) e a DASN-SIMEI até 31 de maio do ano seguinte. O valor do DAS muda todo ano com o salário mínimo: preencha ao pagar.</small></p></div>`;
}

// ============================================================
// Funil de vendas / pedidos
// ============================================================
const PEDIDO_FIELDS = () => [
  { k: 'cliente_id', l: 'Cliente', t: 'select', req: true, opts: opt('clientes'), w: 1 },
  { k: 'fornecedor_id', l: 'Fornecedor', t: 'select', req: true, opts: opt('fornecedores') },
  { k: 'etapa', l: 'Etapa', t: 'select', req: true, def: 'lead', opts: ETAPAS },
  { k: 'data', l: 'Data do pedido', t: 'date', req: true, def: today() },
  { k: 'comissao_pct', l: 'Comissão (%)', t: 'number', req: true, def: 0 },
  { k: 'proxima_acao_data', l: 'Próxima ação em', t: 'date' }, { k: 'proxima_acao_texto', l: 'O que fazer' },
  { k: 'motivo_perda', l: 'Motivo da perda (se perdido)', w: 1 }, { k: 'observacoes', l: 'Observações', t: 'textarea', w: 1 },
];
const itemRow = (it = {}) => {
  const prods = S.produtos.filter((p) => p.ativo || p.id === it.produto_id);
  return html`<div class="item"><select data-k="produto_id"><option value="">(produto avulso)</option>${prods.map((p) => html`<option value="${p.id}" ${p.id === it.produto_id ? 'selected' : ''}>${p.nome}</option>`)}</select>
    <input data-k="descricao" placeholder="Descrição" value="${it.descricao || ''}" required><input data-k="quantidade" type="number" step="any" min="0" value="${it.quantidade ?? 1}" title="Quantidade">
    <input data-k="preco_unit" type="number" step="0.01" min="0" value="${it.preco_unit ?? 0}" title="Preço unitário"><span class="sub"></span><button type="button" class="x" data-d="rm" title="Remover item">×</button></div>`;
};
function openPedido(id) {
  const row = id ? byId('pedidos', id) : null;
  const itens = row ? S.pedido_itens.filter((i) => i.pedido_id === row.id) : [];
  openForm({
    title: row ? 'Editar pedido' : 'Novo pedido', fields: PEDIDO_FIELDS(), values: row || {},
    extraHtml: html`<div class="items"><h3>Itens</h3><div id="items">${(itens.length ? itens : [{}]).map(itemRow)}</div><button type="button" class="btn sm" data-d="add">+ Item</button><div class="total">Total: <b id="tot"></b> · Comissão: <b id="com"></b></div></div>`,
    onDelete: row ? () => mutate(() => db.remove('pedidos', row.id)) : null,
    onReady: (form) => {
      const calc = () => {
        let tot = 0;
        $$('.item', form).forEach((r) => { const s = (Number($('[data-k=quantidade]', r).value) || 0) * (Number($('[data-k=preco_unit]', r).value) || 0); tot += s; $('.sub', r).textContent = brl(s); });
        $('#tot', form).textContent = brl(tot);
        $('#com', form).textContent = brl((tot * (Number(form.elements.comissao_pct.value) || 0)) / 100);
        return tot;
      };
      form.addEventListener('input', calc);
      form.addEventListener('change', (e) => {
        if (e.target.name === 'fornecedor_id' && e.target.value) form.elements.comissao_pct.value = byId('fornecedores', e.target.value)?.comissao_padrao ?? 0;
        if (e.target.dataset.k === 'produto_id') {
          const pr = byId('produtos', e.target.value), r = e.target.closest('.item');
          if (pr) { $('[data-k=descricao]', r).value = pr.nome; $('[data-k=preco_unit]', r).value = pr.preco; if (!form.elements.fornecedor_id.value && pr.fornecedor_id) { form.elements.fornecedor_id.value = pr.fornecedor_id; form.elements.comissao_pct.value = byId('fornecedores', pr.fornecedor_id)?.comissao_padrao ?? 0; } }
        }
        calc();
      });
      form.addEventListener('click', (e) => {
        const d = e.target.dataset.d;
        if (d === 'add') { $('#items', form).insertAdjacentHTML('beforeend', itemRow().s); calc(); }
        if (d === 'rm') { e.target.closest('.item').remove(); calc(); }
      });
      calc();
    },
    onSave: (v, form) => {
      const items = $$('.item', form).map((r) => clean({
        produto_id: $('[data-k=produto_id]', r).value || null, descricao: $('[data-k=descricao]', r).value.trim(),
        quantidade: Number($('[data-k=quantidade]', r).value) || 0, preco_unit: Number($('[data-k=preco_unit]', r).value) || 0,
      }));
      const total = round2(items.reduce((a, i) => a + i.quantidade * i.preco_unit, 0));
      return mutate(async () => {
        const data = { ...v, total };
        const p = row ? await db.update('pedidos', row.id, data) : await db.insert('pedidos', clean(data));
        await db.removeWhere('pedido_itens', 'pedido_id', p.id);
        await db.insertMany('pedido_itens', items.map((i) => ({ ...i, pedido_id: p.id })));
        await syncComissao(p);
      });
    },
  });
}
ACT.novoPedido = () => {
  if (!S.clientes.length) { toast('Cadastre um cliente primeiro', 'err'); location.hash = '#/clientes'; return; }
  if (!S.fornecedores.length) { toast('Cadastre um fornecedor primeiro', 'err'); location.hash = '#/fornecedores'; return; }
  openPedido();
};
ACT.editPedido = (el) => openPedido(el.dataset.id);
ACT.moveEtapa = (el) => mutate(async () => {
  const p = await db.update('pedidos', el.dataset.id, { etapa: el.value });
  await syncComissao(p);
});
function funil() {
  const hoje = today();
  const card = (p) => html`<div class="pc" data-act="editPedido" data-id="${p.id}"><div class="n">${nome('clientes', p.cliente_id)}</div><div class="m">${nome('fornecedores', p.fornecedor_id)}</div><div class="v">${brl(p.total)}</div>
    ${p.proxima_acao_data ? html`<div class="m" style="margin-top:4px">${badge(fdate(p.proxima_acao_data), p.proxima_acao_data < hoje ? 'r' : '')} ${p.proxima_acao_texto || ''}</div>` : ''}
    <select data-change="moveEtapa" data-id="${p.id}" title="Mover de etapa">${ETAPAS.map(([k, l]) => html`<option value="${k}" ${k === p.etapa ? 'selected' : ''}>${l}</option>`)}</select></div>`;
  return html`<div class="head"><div><h1>Funil de vendas</h1><p>Do primeiro contato ao pós-venda. Ao fechar, a comissão é criada sozinha.</p></div><button class="btn primary" data-act="novoPedido">+ Novo pedido</button></div>
  <div class="kanban">${ETAPAS.map(([k, l]) => { const rs = S.pedidos.filter((p) => p.etapa === k); return html`<section class="col"><h3>${l}<small>${rs.length} · ${brl(sum(rs, 'total'))}</small></h3>${rs.map(card)}</section>`; })}</div>`;
}

// ============================================================
// Comissões
// ============================================================
ACT.comFiltro = (el) => { U.comFiltro = el.dataset.f; route(); };
ACT.comStatus = (el) => {
  const c = byId('comissoes', el.dataset.id), to = el.dataset.to;
  if (to === 'recebida') {
    openForm({
      title: 'Registrar recebimento da comissão', fields: [{ k: 'recebido_em', l: 'Recebido em', t: 'date', req: true, def: today() }, { k: 'valor', l: 'Valor recebido (R$)', t: 'money', req: true, def: c.valor }],
      note: 'Isso cria uma receita no financeiro, que conta para o limite de faturamento do MEI.',
      onSave: (v) => mutate(async () => {
        await db.update('comissoes', c.id, { status: 'recebida', recebido_em: v.recebido_em, valor: v.valor });
        const ped = byId('pedidos', c.pedido_id);
        await db.insert('lancamentos', { tipo: 'receita', categoria: 'Comissão', descricao: `Comissão - ${nome('fornecedores', c.fornecedor_id)} / ${nome('clientes', ped?.cliente_id)}`, valor: v.valor, data: v.recebido_em, comissao_id: c.id });
      }),
    });
    return;
  }
  mutate(async () => {
    if (c.status === 'recebida') await db.removeWhere('lancamentos', 'comissao_id', c.id);
    await db.update('comissoes', c.id, { status: to, recebido_em: null });
  });
};
function comissoes() {
  const hoje = today();
  const f = U.comFiltro;
  const rows = S.comissoes.filter((c) => (f === 'abertas' ? c.status !== 'recebida' : f === 'recebidas' ? c.status === 'recebida' : true))
    .sort((a, b) => (a.vencimento || '9').localeCompare(b.vencimento || '9'));
  const abertas = S.comissoes.filter((c) => c.status !== 'recebida');
  const mes = sum(S.comissoes.filter((c) => c.status === 'recebida' && c.recebido_em?.startsWith(today().slice(0, 7))), 'valor');
  return html`<div class="head"><div><h1>Comissões</h1><p>Quanto cada fornecedor deve a você e quando.</p></div></div>
  <div class="cards"><div class="card kpi"><div class="l">A receber</div><div class="v">${brl(sum(abertas, 'valor'))}</div></div>
    <div class="card kpi"><div class="l">Atrasadas</div><div class="v neg">${brl(sum(abertas.filter((c) => c.vencimento && c.vencimento < hoje), 'valor'))}</div></div>
    <div class="card kpi"><div class="l">Recebido neste mês</div><div class="v pos">${brl(mes)}</div></div></div>
  <div class="card"><div class="bar">${[['abertas', 'Em aberto'], ['recebidas', 'Recebidas'], ['todas', 'Todas']].map(([k, l]) => html`<button class="chip ${f === k ? 'on' : ''}" data-act="comFiltro" data-f="${k}">${l}</button>`)}</div>
  ${rows.length ? html`<div class="tw"><table><thead><tr><th>Cliente / Fornecedor</th><th class="r">Comissão</th><th>Previsão</th><th>Situação</th><th></th></tr></thead><tbody>
    ${rows.map((c) => { const ped = byId('pedidos', c.pedido_id); return html`<tr data-act="edit" data-t="comissoes" data-id="${c.id}">
      <td><b>${nome('clientes', ped?.cliente_id)}</b><br><small>${nome('fornecedores', c.fornecedor_id)} · pedido de ${brl(ped?.total)} a ${ped?.comissao_pct}%</small></td><td class="r"><b>${brl(c.valor)}</b></td>
      <td>${c.status === 'recebida' ? fdate(c.recebido_em) : html`${fdate(c.vencimento)} ${c.vencimento && c.vencimento < hoje ? badge('atrasada', 'r') : ''}`}</td>
      <td>${c.status === 'prevista' ? badge('prevista', 'y') : c.status === 'a_receber' ? badge('cobrada / a receber', 'b') : badge('recebida', 'g')}</td>
      <td class="r">${c.status === 'prevista' ? html`<button class="btn sm" data-act="comStatus" data-id="${c.id}" data-to="a_receber">Nota emitida / cobrar</button>` : ''}
        ${c.status !== 'recebida' ? html`<button class="btn sm primary" data-act="comStatus" data-id="${c.id}" data-to="recebida">Recebi</button>` : html`<button class="btn sm" data-act="comStatus" data-id="${c.id}" data-to="prevista">Desfazer</button>`}</td></tr>`; })}</tbody></table></div>`
    : html`<p class="empty">Nenhuma comissão aqui. Elas aparecem quando um pedido chega em "Fechado (ganho)".</p>`}</div>`;
}

// ============================================================
// Mensagem inicial aos clientes (WhatsApp e e-mail)
// ============================================================
const MODELO_PADRAO = {
  texto_whatsapp: '{saudacao}, tudo bem? Aqui é {meu_nome}, represento a Callibra, que trabalha com equipamentos e materiais para classificação de grãos.\n\nGostaria de apresentar a linha para a {empresa}. Posso te enviar o catálogo?',
  assunto: 'Equipamentos e materiais para classificação de grãos - Callibra',
  texto_email: '{saudacao}, tudo bem?\n\nMeu nome é {meu_nome} e represento a Callibra, que trabalha com equipamentos e materiais para classificação de grãos.\n\nGostaria de apresentar a linha para a {empresa}. Posso enviar o catálogo e uma proposta?\n\nFico à disposição.\n\n{meu_nome}',
};
const CANAL_NOME = { whatsapp: 'WhatsApp', email: 'E-mail' };
U.msgFiltro = 'faltam';
U.sel = new Set();
U.emailApp = localStorage.getItem('cv:emailApp') || 'gmail';

const modelo = () => ({ ...MODELO_PADRAO, ...clean(S.modelos_mensagem[0] || {}) });
const meuNome = () => S.perfil_mei[0]?.nome || S.perfil_mei[0]?.razao_social || '';
function preencher(txt, c) {
  const vars = { saudacao: c.contato ? `Olá, ${c.contato}` : 'Olá', contato: c.contato || '', empresa: c.nome, cidade: c.cidade || '', meu_nome: meuNome() };
  return String(txt || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}
// Mensagens iniciais do cliente (mais recente primeiro), de um canal ou de todos.
function msgsIniciais(clienteId, canal) {
  return S.mensagens.filter((m) => m.cliente_id === clienteId && m.tipo === 'inicial' && (!canal || m.canal === canal))
    .sort((a, b) => b.enviado_em.localeCompare(a.enviado_em));
}
// Primeiro número do campo que serve para WhatsApp, no formato 55DDDNÚMERO (ignora 0800).
function waNumero(tel) {
  for (const parte of String(tel || '').split(/[/;,|·]|\s+e\s+|\s+ou\s+/)) {
    const dig = parte.replace(/\D/g, '');
    if (/^0?800/.test(dig)) continue;
    const d = dig.replace(/^0+/, '');
    if (d.startsWith('55') && (d.length === 12 || d.length === 13)) return d;
    if (d.length === 10 || d.length === 11) return '55' + d;
    if (d.length >= 12) return d; // número de fora do Brasil, já com o código do país
  }
  return null;
}
const ehFixo = (n) => n?.startsWith('55') && n.length === 12; // DDD + 8 dígitos: telefone fixo
const emailDe = (e) => String(e || '').split(/[;,\s]+/).find((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) || null;
function abrirLink(url, novaAba) {
  const a = document.createElement('a');
  a.href = url;
  if (novaAba) { a.target = '_blank'; a.rel = 'noopener'; }
  document.body.appendChild(a); a.click(); a.remove();
}
const avisoTabela = () => toast('Rode antes o arquivo supabase/2026-12-14-mensagens.sql no SQL Editor do Supabase.', 'err');

ACT.msgFiltro = (el) => { U.msgFiltro = el.dataset.f; route(); };
ACT.emailApp = (el) => { U.emailApp = el.dataset.f; localStorage.setItem('cv:emailApp', U.emailApp); route(); };
ACT.enviarMsg = (el) => {
  if (U.faltaTabela) { avisoTabela(); return; }
  const c = byId('clientes', el.dataset.id), canal = el.dataset.canal, m = modelo();
  let texto;
  if (canal === 'whatsapp') {
    texto = preencher(m.texto_whatsapp, c);
    abrirLink(`https://wa.me/${waNumero(c.telefone)}?text=${encodeURIComponent(texto)}`, true);
  } else {
    const para = emailDe(c.email), assunto = preencher(m.assunto, c);
    texto = preencher(m.texto_email, c);
    if (U.emailApp === 'gmail') abrirLink(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(para)}&su=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`, true);
    else abrirLink(`mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`);
  }
  mutate(async () => {
    await db.insert('mensagens', { cliente_id: c.id, canal, tipo: 'inicial', origem: 'sistema', enviado_em: today(), texto });
    toast(`${CANAL_NOME[canal]} de ${c.nome} marcado como enviado. Se não chegou a enviar, clique no × ao lado.`);
  });
};
ACT.desfazerMsg = (el) => {
  const m = byId('mensagens', el.dataset.id);
  if (confirm(`Desfazer o registro do ${CANAL_NOME[m.canal]} enviado para ${nome('clientes', m.cliente_id)}?`)) mutate(() => db.remove('mensagens', m.id));
};
function marcarManual(ids) {
  if (U.faltaTabela) { avisoTabela(); return; }
  const n = ids.length;
  openForm({
    title: n === 1 ? `Já enviei para ${nome('clientes', ids[0])}` : `Já enviei para ${n} clientes`,
    note: 'Use para as mensagens que você mandou fora do sistema. Elas saem da lista "Falta enviar".',
    fields: [
      { k: 'canal', l: 'Por onde', t: 'select', req: true, def: 'whatsapp', opts: [['whatsapp', 'WhatsApp'], ['email', 'E-mail'], ['ambos', 'WhatsApp e e-mail']] },
      { k: 'enviado_em', l: 'Enviada em', t: 'date', req: true, def: today() },
    ],
    onSave: (v) => mutate(async () => {
      const canais = v.canal === 'ambos' ? ['whatsapp', 'email'] : [v.canal];
      const novas = ids.flatMap((id) => canais.filter((cn) => !msgsIniciais(id, cn).length)
        .map((cn) => ({ cliente_id: id, canal: cn, tipo: 'inicial', origem: 'manual', enviado_em: v.enviado_em })));
      await db.insertMany('mensagens', novas);
      U.sel.clear();
      toast(novas.length ? `${novas.length} envio(s) registrado(s)` : 'Esses envios já estavam registrados');
    }),
  });
}
ACT.jaEnviei = (el) => marcarManual([el.dataset.id]);
ACT.jaEnvieiSel = () => { if (!U.sel.size) { toast('Selecione os clientes na lista', 'err'); return; } marcarManual([...U.sel]); };
const contarSel = () => { const s = $('#selN'); if (s) s.textContent = `${U.sel.size} selecionado(s)`; };
ACT.selMsg = (el) => { el.checked ? U.sel.add(el.dataset.id) : U.sel.delete(el.dataset.id); contarSel(); };
ACT.selTodos = (el) => {
  $$('input[data-change=selMsg]', view).forEach((cb) => { if (cb.closest('tr').hidden) return; cb.checked = el.checked; el.checked ? U.sel.add(cb.dataset.id) : U.sel.delete(cb.dataset.id); });
  contarSel();
};
ACT.editarModelo = () => {
  if (U.faltaTabela) { avisoTabela(); return; }
  const row = S.modelos_mensagem[0];
  openForm({
    title: 'Texto da mensagem inicial', values: modelo(),
    note: 'Na hora do envio, {saudacao} vira "Olá, <contato>" (ou só "Olá" quando o cliente não tem contato), e {contato}, {empresa}, {cidade} e {meu_nome} viram os dados do cliente e os seus.',
    fields: [
      { k: 'texto_whatsapp', l: 'Texto do WhatsApp', t: 'textarea', rows: 7, req: true, w: 1 },
      { k: 'assunto', l: 'Assunto do e-mail', req: true, w: 1 },
      { k: 'texto_email', l: 'Texto do e-mail', t: 'textarea', rows: 10, req: true, w: 1 },
    ],
    onSave: (v) => mutate(() => (row ? db.update('modelos_mensagem', row.id, v) : db.insert('modelos_mensagem', clean(v)))),
  });
};

function mensagensPg() {
  const m = modelo();
  const cli = [...S.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const enviado = (c) => msgsIniciais(c.id).length > 0;
  const faltam = cli.filter((c) => !enviado(c));
  const semContato = faltam.filter((c) => !waNumero(c.telefone) && !emailDe(c.email));
  const f = U.msgFiltro;
  const rows = f === 'faltam' ? faltam : f === 'enviadas' ? cli.filter(enviado) : cli;
  const ids = new Set(cli.map((c) => c.id));
  [...U.sel].forEach((id) => { if (!ids.has(id)) U.sel.delete(id); });
  const cel = (c, canal) => {
    const x = msgsIniciais(c.id, canal)[0];
    if (x) return html`${badge(`${x.origem === 'manual' ? 'feito à mão' : 'enviado'} ${fdate(x.enviado_em)}`, 'g')}<button class="x-msg" data-act="desfazerMsg" data-id="${x.id}" title="Desfazer o registro">×</button>`;
    if (canal === 'whatsapp') {
      const n = waNumero(c.telefone);
      return n ? html`<button class="btn sm primary" data-act="enviarMsg" data-canal="whatsapp" data-id="${c.id}">Enviar WhatsApp</button>${ehFixo(n) ? html`<br><small>número fixo: confira se tem WhatsApp</small>` : ''}` : html`<small>sem telefone</small>`;
    }
    return emailDe(c.email) ? html`<button class="btn sm primary" data-act="enviarMsg" data-canal="email" data-id="${c.id}">Enviar e-mail</button>` : html`<small>sem e-mail</small>`;
  };
  const ex = faltam[0] || cli[0];
  const prev = (t) => (ex ? preencher(t, ex) : t);
  const precisaNome = !meuNome() && /\{meu_nome\}/.test(m.texto_whatsapp + m.texto_email);
  return html`<div class="head"><div><h1>Mensagem inicial</h1><p>Primeiro contato com os clientes cadastrados, por WhatsApp e por e-mail.</p></div><button class="btn" data-act="editarModelo">Editar texto</button></div>
  ${U.faltaTabela ? html`<div class="card alerta"><b>Falta criar as tabelas de mensagens no banco.</b> Abra o SQL Editor do Supabase e rode o arquivo <code>supabase/2026-12-14-mensagens.sql</code>. Até lá, nenhum envio fica registrado.</div>` : ''}
  ${precisaNome ? html`<div class="card alerta">O texto usa <code>{meu_nome}</code>, mas o seu nome não está preenchido. Preencha em <a href="#/mei">MEI › Dados do MEI</a>.</div>` : ''}
  <div class="cards">
    <div class="card kpi"><div class="l">Clientes cadastrados</div><div class="v">${cli.length}</div></div>
    <div class="card kpi"><div class="l">Já receberam</div><div class="v pos">${cli.length - faltam.length}</div></div>
    <div class="card kpi"><div class="l">Falta enviar</div><div class="v">${faltam.length}</div>${semContato.length ? html`<div class="s">${semContato.length} sem telefone nem e-mail</div>` : ''}</div>
  </div>
  <div class="card"><div class="bar"><h2 style="margin:0">Texto que vai ser enviado</h2>${ex ? html`<small>exemplo para ${ex.nome}</small>` : ''}</div>
    <div class="two msg-prev"><div><small>WhatsApp</small><pre>${prev(m.texto_whatsapp)}</pre></div><div><small>E-mail · ${prev(m.assunto)}</small><pre>${prev(m.texto_email)}</pre></div></div></div>
  <div class="card"><div class="bar">
      ${[['faltam', `Falta enviar (${faltam.length})`], ['enviadas', 'Já enviadas'], ['todos', 'Todos']].map(([k, l]) => html`<button class="chip ${f === k ? 'on' : ''}" data-act="msgFiltro" data-f="${k}">${l}</button>`)}
      <input data-filter placeholder="Buscar…"><span class="sp"></span>
      <small>E-mail abre no</small>${[['gmail', 'Gmail'], ['programa', 'programa de e-mail']].map(([k, l]) => html`<button class="chip ${U.emailApp === k ? 'on' : ''}" data-act="emailApp" data-f="${k}">${l}</button>`)}
    </div>
    <div class="bar"><span id="selN">${U.sel.size} selecionado(s)</span><button class="btn sm" data-act="jaEnvieiSel">Marcar selecionados como já enviados</button></div>
    ${rows.length ? html`<div class="tw"><table><thead><tr><th class="ck"><input type="checkbox" data-change="selTodos" title="Selecionar todos da lista"></th><th>Cliente</th><th>WhatsApp</th><th>E-mail</th><th></th></tr></thead><tbody>
    ${rows.map((c) => html`<tr><td class="ck"><input type="checkbox" data-change="selMsg" data-id="${c.id}" ${U.sel.has(c.id) ? 'checked' : ''}></td>
      <td><b>${c.nome}</b><br><small>${[c.contato, [c.cidade, c.uf].filter(Boolean).join('/'), c.segmento].filter(Boolean).join(' · ')}</small></td>
      <td>${cel(c, 'whatsapp')}<br><small>${c.telefone || ''}</small></td><td>${cel(c, 'email')}<br><small>${c.email || ''}</small></td>
      <td class="r">${enviado(c) && msgsIniciais(c.id, 'whatsapp').length && msgsIniciais(c.id, 'email').length ? '' : html`<button class="btn sm" data-act="jaEnviei" data-id="${c.id}">Já enviei</button>`}</td></tr>`)}</tbody></table></div>`
    : html`<p class="empty">${f === 'faltam' ? (cli.length ? 'Todos os clientes já receberam a mensagem inicial.' : html`Nenhum cliente cadastrado. Cadastre em <a href="#/clientes">Clientes</a>.`) : 'Nenhum envio registrado ainda.'}</p>`}</div>`;
}

// ============================================================
// Financeiro
// ============================================================
ACT.mes = (el) => { if (el.value) { U.mes = el.value; route(); } };
function lancamentos() {
  const rows = S.lancamentos.filter((l) => l.data.startsWith(U.mes));
  const rec = sum(rows.filter((l) => l.tipo === 'receita'), 'valor'), desp = sum(rows.filter((l) => l.tipo === 'despesa'), 'valor');
  return html`<div class="head"><div><h1>Financeiro</h1><p>Receitas e despesas. As receitas contam para o limite do MEI.</p></div><input type="month" value="${U.mes}" data-change="mes" style="max-width:170px"></div>
  <div class="cards"><div class="card kpi"><div class="l">Receitas</div><div class="v pos">${brl(rec)}</div></div><div class="card kpi"><div class="l">Despesas</div><div class="v neg">${brl(desp)}</div></div>
    <div class="card kpi"><div class="l">Resultado</div><div class="v ${rec - desp >= 0 ? 'pos' : 'neg'}">${brl(rec - desp)}</div></div></div>${tableHtml('lancamentos', rows)}`;
}
const simples = (titulo, sub, key) => () => html`<div class="head"><div><h1>${titulo}</h1><p>${sub}</p></div></div>${tableHtml(key, S[key])}`;

// ============================================================
// Roteador e inicialização
// ============================================================
const PAGES = {
  painel: { l: 'Painel', f: painel }, funil: { l: 'Funil de vendas', f: funil }, clientes: { l: 'Clientes', f: simples('Clientes', 'Quem compra de você.', 'clientes') },
  mensagens: { l: 'Mensagem inicial', f: mensagensPg },
  produtos: { l: 'Produtos', f: simples('Produtos', 'Equipamentos de classificação que você vende.', 'produtos') },
  fornecedores: { l: 'Fornecedores', f: simples('Fornecedores', 'Quem fabrica e paga a sua comissão.', 'fornecedores') },
  comissoes: { l: 'Comissões', f: comissoes }, lancamentos: { l: 'Financeiro', f: lancamentos },
  notas: { l: 'Notas fiscais', f: simples('Notas fiscais', 'Controle das notas que você emitiu.', 'notas') }, mei: { l: 'MEI', f: mei },
};
const view = $('#view');
function route() {
  const key = location.hash.replace(/^#\//, '') || 'painel';
  const pg = PAGES[key] || PAGES.painel;
  $$('#nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#/' + (PAGES[key] ? key : 'painel')));
  view.innerHTML = pg.f().s;
}
window.addEventListener('hashchange', route);
view.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const inner = e.target.closest('select, input, button');
  if (inner && inner !== el && inner.tagName !== 'BUTTON') return; // clique em campo dentro de uma linha/cartão clicável
  if (inner && inner !== el && inner.dataset.act === undefined) return;
  ACT[el.dataset.act]?.(el, e);
});
view.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el) ACT[el.dataset.change]?.(el, e); });
view.addEventListener('input', (e) => {
  if (!e.target.matches('[data-filter]')) return;
  const q = e.target.value.toLowerCase();
  $$('tbody tr', e.target.closest('.card')).forEach((tr) => (tr.hidden = !tr.textContent.toLowerCase().includes(q)));
});

function renderNav(user) {
  $('#nav').innerHTML = html`<div class="brand">Gestão de Vendas<small>MEI · equipamentos de classificação</small></div>
    ${Object.entries(PAGES).map(([k, p]) => html`<a href="#/${k}">${p.l}</a>`)}
    <div class="out">${user.email}<br>${db.demo ? '' : html`<button class="btn sm ghost" id="logout">Sair</button>`}</div>`.s;
  $('#logout')?.addEventListener('click', async () => { await db.signOut(); location.reload(); });
  if (db.demo) {
    const b = $('#demo-banner');
    b.hidden = false;
    b.innerHTML = html`<b>Modo demonstração</b> - os dados ficam só neste navegador. Para usar o banco online, preencha <code>js/config.js</code>.<button class="btn sm" id="reset">Apagar dados de exemplo</button>`.s;
    $('#reset').onclick = () => { if (confirm('Apagar todos os dados de demonstração?')) { db.resetDemo(); location.reload(); } };
  }
}

async function boot(user) {
  $('#login').hidden = true;
  $('#app').hidden = false;
  if (db.demo) await seedDemo();
  await refresh();
  if (!S.checklist_mei.length) {
    await db.insertMany('checklist_mei', CHECKLIST_PADRAO.map(([titulo, detalhe], i) => ({ titulo, detalhe, ordem: i + 1 })));
    await refresh();
  }
  renderNav(user);
  route();
}

// Traduz os erros mais comuns do Supabase Auth.
function msgAuth(e) {
  const m = String(e?.message || e || '').toLowerCase();
  if (m.includes('rate limit')) return 'Muitos e-mails enviados em pouco tempo (limite do Supabase). Aguarde cerca de 1 hora e tente de novo.';
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('not confirmed')) return 'E-mail ainda não confirmado. Abra o link do e-mail ou use "Reenviar e-mail de confirmação".';
  if (m.includes('already registered')) return 'Este e-mail já tem conta. Clique em Entrar.';
  if (m.includes('password should be')) return 'A senha precisa ter pelo menos 6 caracteres.';
  return e?.message || 'Não foi possível concluir. Tente novamente.';
}

function loginScreen() {
  const el = $('#login');
  el.hidden = false;
  el.innerHTML = html`<div class="card"><h1>Gestão de Vendas</h1><p class="muted">Entre para acessar o seu painel.</p>
    <form id="lf"><label>E-mail<input type="email" name="email" required autocomplete="username"></label>
    <label>Senha<input type="password" name="password" required minlength="6" autocomplete="current-password"></label>
    <div class="bar"><button class="btn primary" data-m="in">Entrar</button><button type="button" class="btn" data-m="up">Criar conta</button></div>
    <p><button type="button" class="btn sm" data-m="re">Reenviar e-mail de confirmação</button></p></form></div>`.s;
  const f = $('#lf');
  $('[data-m=re]', f).onclick = async () => {
    const email = f.elements.email.value.trim();
    if (!email) { toast('Digite o seu e-mail acima primeiro', 'err'); return; }
    try { await db.resendConfirmation(email); toast('Enviamos um novo e-mail de confirmação. Abra o link mais recente.'); }
    catch (e) { toast(msgAuth(e), 'err'); }
  };
  const go = async (mode) => {
    if (!f.reportValidity()) return;
    const { email, password } = Object.fromEntries(new FormData(f));
    try {
      if (mode === 'up') {
        const r = await db.signUp(email, password);
        if (!r.session) { toast('Conta criada. Confirme o e-mail e depois entre.'); return; }
      } else await db.signIn(email, password);
      location.reload();
    } catch (e) { toast(msgAuth(e), 'err'); }
  };
  f.onsubmit = (e) => { e.preventDefault(); go('in'); };
  $('[data-m=up]', f).onclick = () => go('up');
}

// O Supabase devolve erros do link de e-mail no #hash (ex.: link expirado). Mostra em português e limpa a URL.
function avisoDoLink() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (!h.get('error_code') && !h.get('error')) return;
  const msgs = {
    otp_expired: 'O link do e-mail expirou ou já foi usado. Se você já confirmou, é só entrar. Se não, use "Reenviar e-mail de confirmação".',
    access_denied: 'Não foi possível validar o link do e-mail. Tente entrar ou peça um novo link.',
  };
  toast(msgs[h.get('error_code')] || msgs[h.get('error')] || 'Não foi possível validar o link do e-mail.', 'err');
  history.replaceState(null, '', location.pathname + location.search);
}

(async () => {
  try {
    avisoDoLink();
    await db.init();
    const user = await db.currentUser();
    if (user) await boot(user); else loginScreen();
  } catch (e) {
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin', `<p style="padding:20px;color:#b3382c">Erro ao iniciar: ${String(e.message || e).replace(/</g, '&lt;')}</p>`);
  }
})();
