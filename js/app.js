import * as db from './db.js';
import { seedDemo } from './demo.js';
import { html, raw, brl, fdate, today, iso, addDays, round2, sum, toast } from './ui.js';
import { CATEGORIAS, CATALOGO, SEGMENTOS, ORDENS, STATUS, ROTEIROS, OBJECOES, CADENCIA, QUALIFICACAO, PRINCIPIOS } from './catalogo.js';
import * as imp from './importar.js';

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

// Comissão: % do valor vendido ou, se o fornecedor paga sobre o lucro, % do lucro (receita − custos).
// Venda com prejuízo não gera comissão (fica para revisão com o fornecedor).
const CUSTOS = ['custo_produtos', 'impostos', 'frete', 'outros_custos'];
const custosPedido = (p) => CUSTOS.reduce((a, k) => a + (Number(p[k]) || 0), 0);
const sobreLucro = (fid) => byId('fornecedores', fid)?.comissao_base === 'lucro';
const lucroPedido = (p) => round2((Number(p.total) || 0) - custosPedido(p));
const baseComissao = (p) => (sobreLucro(p.fornecedor_id) ? Math.max(lucroPedido(p), 0) : Number(p.total) || 0);
const valorComissao = (p) => round2((baseComissao(p) * (Number(p.comissao_pct) || 0)) / 100);

async function syncComissao(p) {
  const ex = S.comissoes.find((c) => c.pedido_id === p.id) || (await db.list('comissoes')).find((c) => c.pedido_id === p.id);
  const valor = valorComissao(p);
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
  } else if (f.t === 'imagem') {
    return html`<div class="wide imgfield" data-img><span>${f.l}</span><div class="imgbox">
      <div class="imgprev" title="Arraste uma foto para cá">${v ? html`<img src="${v}" alt="">` : html`<small>Sem imagem</small>`}</div>
      <div class="imgctl"><input type="hidden" name="${f.k}" value="${v}">
        <label class="btn sm">Escolher foto<input type="file" accept="image/*" hidden data-img-file></label>
        <button type="button" class="btn sm" data-img-link>Colar link</button>
        <button type="button" class="btn sm danger" data-img-del ${v ? '' : 'hidden'}>Remover</button>
        <small>Também dá para arrastar a foto para o quadro ou colar com Ctrl+V.</small></div></div></div>`;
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
  $$('[data-img]', form).forEach((el) => ligarImagem(el, form));
  onReady?.(form);
  dlg.showModal();
}

// Imagem: reduz a foto no navegador (lado maior até 1.000 px, JPEG) antes de enviar.
async function reduzirImagem(file, max = db.demo ? 480 : 1000) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => err(new Error('Arquivo não é uma imagem que o navegador consiga abrir.')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}
// Link do Google Drive ("…/file/d/ID/view") vira o endereço da miniatura, que abre direto como imagem.
function linkImagem(u) {
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000` : u;
}
function ligarImagem(box, form) {
  const hid = $('input[type=hidden]', box), prev = $('.imgprev', box), del = $('[data-img-del]', box), salvar = $('.actions .primary', form);
  const mostrar = (v) => { hid.value = v || ''; prev.innerHTML = (v ? html`<img src="${v}" alt="">` : html`<small>Sem imagem</small>`).s; del.hidden = !v; };
  const enviar = async (file) => {
    if (!file?.type.startsWith('image/')) { toast('Escolha um arquivo de imagem (JPG, PNG ou WebP).', 'err'); return; }
    prev.innerHTML = '<small>Enviando…</small>'; salvar.disabled = true;
    try { mostrar(await db.enviarImagem(await reduzirImagem(file))); }
    catch (e) {
      console.error(e); mostrar(hid.value);
      const semPasta = /bucket|not found|row-level|policy/i.test(e.message || '');
      toast(semPasta ? `A pasta de imagens ainda não existe: rode ${SQL_IMAGENS} no SQL Editor do Supabase.` : 'Não foi possível enviar a foto: ' + (e.message || e), 'err');
    } finally { salvar.disabled = false; }
  };
  $('[data-img-file]', box).onchange = (e) => { enviar(e.target.files[0]); e.target.value = ''; };
  $('[data-img-link]', box).onclick = () => {
    const u = prompt('Cole o endereço da imagem (começa com https://)', hid.value.startsWith('http') ? hid.value : '');
    if (u == null) return;
    if (!/^https?:\/\/\S+$/.test(u.trim())) { toast('O link precisa começar com https://', 'err'); return; }
    mostrar(linkImagem(u.trim()));
  };
  del.onclick = () => mostrar('');
  prev.ondragover = (e) => { e.preventDefault(); prev.classList.add('drop'); };
  prev.ondragleave = () => prev.classList.remove('drop');
  prev.ondrop = (e) => { e.preventDefault(); prev.classList.remove('drop'); enviar(e.dataTransfer.files[0]); };
  form.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); enviar(f); } });
}

// ============================================================
// Cadastros genéricos (CRUD)
// ============================================================
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const opt = (t, k = 'nome') => () => S[t].map((r) => [r.id, r[k]]);
const badge = (txt, c = '') => html`<span class="badge ${c}">${txt}</span>`;
const ORDEM_NOME = Object.fromEntries(ORDENS.map(([k, l]) => [k, l]));
const RANK_ORDEM = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, P: 6 };
// Margem do produto: (preço − custo − imposto) / preço.
const margemProduto = (r) => (Number(r.preco) > 0 && r.custo != null ? (Number(r.preco) - Number(r.custo) - (Number(r.preco) * (Number(r.imposto_pct) || 0)) / 100) / Number(r.preco) : null);
// Campos de colunas novas somem do formulário enquanto o SQL não for rodado no banco.
const campos = (fs) => fs.filter((f) => !(f.novo === 'imagem' ? U.faltaImagem : f.novo && U.faltaColunas));

const CFG = {
  clientes: {
    nome: 'cliente', add: 'Novo cliente', empty: 'Nenhum cliente cadastrado ainda.',
    fields: () => [
      { k: 'nome', l: 'Nome / Razão social', req: true, w: 1 },
      { k: 'tipo', l: 'Tipo', t: 'select', req: true, def: 'PJ', opts: [['PJ', 'Pessoa jurídica'], ['PF', 'Pessoa física']] },
      { k: 'documento', l: 'CPF / CNPJ' }, { k: 'contato', l: 'Pessoa de contato' }, { k: 'telefone', l: 'Telefone / WhatsApp' },
      { k: 'email', l: 'E-mail' }, { k: 'cidade', l: 'Cidade' }, { k: 'uf', l: 'UF', t: 'select', opts: UFS.map((u) => [u, u]) },
      { k: 'segmento', l: 'Segmento', list: SEGMENTOS.map((s) => s[0]) },
      { k: 'ordem', l: 'Ordem de abordagem', t: 'select', opts: ORDENS.map(([k, l]) => [k, l]), novo: 1 },
      { k: 'status_comercial', l: 'Status comercial', t: 'select', opts: STATUS.map(([k]) => [k, k]), novo: 1 },
      { k: 'nao_contatar', l: 'Não contatar (pediu para não receber contato)', t: 'checkbox', w: 1, novo: 1 },
      { k: 'observacoes', l: 'Observações', t: 'textarea', rows: 5, w: 1 },
    ],
    extra: (r) => {
      const seg = SEGMENTOS.find((s) => s[0] === r?.segmento);
      return html`${seg ? html`<div class="dica"><b>${seg[0]}</b>: ofertar ${seg[1].toLowerCase()} (complementos: ${seg[2].toLowerCase()}). Pergunta de abertura: <i>${seg[3]}</i> Setor a procurar: ${seg[4]}.</div>` : ''}
      ${r?.canais?.length ? html`<div class="items"><h3>Canais de contato do CRM (${r.canais.length})</h3><div class="tw"><table><thead><tr><th>ID</th><th>Ordem</th><th>Tipo</th><th>Contato</th><th>Setor</th><th>Situação</th></tr></thead><tbody>
        ${r.canais.map((c) => html`<tr><td><small>${c.id}</small></td><td>${c.ordem}</td><td>${c.tipo}</td><td><small>${c.contato}</small></td><td><small>${c.setor || ''}</small></td><td>${badge(c.status, c.status === 'Não contatar' ? 'r' : c.status === 'Contato iniciado' ? 'g' : '')}</td></tr>`)}</tbody></table></div>
        <p><small>Um canal não é uma empresa: confira se os contatos são da mesma unidade e não aborde vários em paralelo.</small></p></div>` : ''}`;
    },
    cols: [
      { l: 'Cliente', v: (r) => html`<b>${r.nome}</b><br><small>${r.segmento || ''}</small>` },
      { l: 'Local', v: (r) => [r.cidade, r.uf].filter(Boolean).join(' / ') || '—' },
      { l: 'Contato', v: (r) => html`${r.contato || ''}<br><small>${r.telefone || r.email || ''}</small>` },
      { l: 'Abordagem', v: (r) => (r.ordem || r.status_comercial ? html`${r.ordem ? badge(ORDEM_NOME[r.ordem] || r.ordem, r.ordem === 'P' ? 'y' : 'b') : ''}<br><small>${r.status_comercial || ''}${r.canais?.length > 1 ? ` · ${r.canais.length} canais` : ''}</small>` : '—') },
      { l: 'Mensagem inicial', v: (r) => { if (r.nao_contatar) return badge('não contatar', 'r'); const m = msgsIniciais(r.id); return m.length ? badge(`enviada ${fdate(m[0].enviado_em)}`, 'g') : badge('falta enviar', 'y'); } },
      { l: 'Pedidos', cls: 'r', v: (r) => { const ps = S.pedidos.filter((p) => p.cliente_id === r.id && FECHADAS.includes(p.etapa)); return html`${S.pedidos.filter((p) => p.cliente_id === r.id).length} <small>(${brl(sum(ps, 'total'))} fechado)</small>`; } },
    ],
  },
  fornecedores: {
    nome: 'fornecedor', add: 'Novo fornecedor', empty: 'Cadastre os fornecedores cujos equipamentos você vende.',
    fields: () => [
      { k: 'nome', l: 'Nome / Razão social', req: true, w: 1 }, { k: 'cnpj', l: 'CNPJ' }, { k: 'contato', l: 'Pessoa de contato' },
      { k: 'telefone', l: 'Telefone' }, { k: 'email', l: 'E-mail' },
      { k: 'comissao_padrao', l: 'Comissão padrão (%)', t: 'number', req: true, def: 5 },
      { k: 'comissao_base', l: 'A comissão é calculada sobre', t: 'select', req: true, def: 'venda', opts: [['venda', 'o valor vendido'], ['lucro', 'o lucro da venda (receita − custos)']], novo: 1 },
      { k: 'prazo_pagamento_dias', l: 'Prazo de pagamento da comissão (dias)', t: 'number', req: true, def: 30 },
      { k: 'observacoes', l: 'Observações (regras do contrato, território…)', t: 'textarea', w: 1 },
    ],
    cols: [
      { l: 'Fornecedor', v: (r) => html`<b>${r.nome}</b><br><small>${r.cnpj || ''}</small>` },
      { l: 'Contato', v: (r) => html`${r.contato || ''}<br><small>${r.telefone || r.email || ''}</small>` },
      { l: 'Comissão', cls: 'r', v: (r) => `${r.comissao_padrao}% ${r.comissao_base === 'lucro' ? 'do lucro' : 'da venda'}` },
      { l: 'Prazo', cls: 'r', v: (r) => `${r.prazo_pagamento_dias} dias` },
      { l: 'Produtos', cls: 'r', v: (r) => S.produtos.filter((p) => p.fornecedor_id === r.id).length },
    ],
  },
  produtos: {
    nome: 'produto', add: 'Novo produto', empty: 'Cadastre os equipamentos de classificação que você vende.',
    fields: () => [
      { k: 'nome', l: 'Produto', req: true, w: 1 }, { k: 'sku', l: 'Código / SKU' },
      { k: 'fornecedor_id', l: 'Fornecedor', t: 'select', req: true, opts: opt('fornecedores') },
      { k: 'categoria', l: 'Categoria', list: CATEGORIAS },
      { k: 'unidade', l: 'Unidade', req: true, def: 'un' }, { k: 'preco', l: 'Preço de venda (R$)', t: 'money', req: true, def: 0 },
      { k: 'custo', l: 'Preço de custo (R$)', t: 'money', novo: 1 }, { k: 'imposto_pct', l: 'Imposto sobre a venda (%)', t: 'number', novo: 1 },
      { k: 'ativo', l: 'Produto ativo (aparece nos pedidos)', t: 'checkbox', def: true, w: 1 },
      { k: 'imagem', l: 'Imagem do produto', t: 'imagem', novo: 'imagem' },
      { k: 'descricao', l: 'Descrição técnica (catálogo)', t: 'textarea', w: 1, novo: 1 },
      { k: 'observacoes', l: 'Observações', t: 'textarea', w: 1 },
    ],
    // Foto trocada ou produto excluído: o arquivo antigo sai do Storage.
    trocou: (antes, depois) => antes?.imagem && antes.imagem !== depois?.imagem && db.apagarImagem(antes.imagem).catch(console.error),
    cols: [
      { l: '', cls: 'foto', v: (r) => (r.imagem ? html`<img class="thumb" src="${r.imagem}" alt="" loading="lazy">` : U.faltaImagem ? '' : html`<span class="thumb vazio" title="Sem imagem"></span>`) },
      { l: 'Produto', v: (r) => html`<b>${r.nome}</b><br><small>${r.descricao ? r.descricao.slice(0, 90) + (r.descricao.length > 90 ? '…' : '') : r.sku || ''}</small>` },
      { l: 'Fornecedor', v: (r) => nome('fornecedores', r.fornecedor_id) }, { l: 'Categoria', v: (r) => r.categoria || '—' },
      { l: 'Preço', cls: 'r', v: (r) => (Number(r.preco) ? brl(r.preco) : html`<small>sob consulta</small>`) },
      { l: 'Custo', cls: 'r', v: (r) => (r.custo ? brl(r.custo) : '—') },
      { l: 'Margem', cls: 'r', v: (r) => { const m = margemProduto(r); return m == null ? '—' : html`<span class="${m < 0.2 ? 'neg' : ''}">${(m * 100).toFixed(0)}%</span>`; } },
      { l: '', v: (r) => (r.ativo ? '' : badge('inativo')) },
    ],
    sort: (a, b) => (a.categoria || 'ZZ').localeCompare(b.categoria || 'ZZ', 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'),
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
    title: (row ? 'Editar ' : 'Novo(a) ') + c.nome, fields: campos(c.fields()), values: row || c.defaults?.() || {}, extraHtml: c.extra?.(row) || '',
    onSave: (v) => mutate(async () => {
      const saved = row ? await db.update(t, row.id, v) : await db.insert(t, clean(v));
      await c.after?.(saved);
      c.trocou?.(row, saved);
    }),
    onDelete: row ? () => mutate(async () => { await db.remove(t, row.id); c.trocou?.(row, null); }) : null,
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
  { k: 'cliente_id', l: 'Cliente', t: 'select', req: true, opts: () => [...S.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => [c.id, c.cidade ? `${c.nome} (${c.cidade}${c.uf ? '/' + c.uf : ''})` : c.nome]), w: 1 },
  { k: 'fornecedor_id', l: 'Fornecedor', t: 'select', req: true, opts: opt('fornecedores') },
  { k: 'etapa', l: 'Etapa', t: 'select', req: true, def: 'lead', opts: ETAPAS },
  { k: 'data', l: 'Data do pedido', t: 'date', req: true, def: today() },
  { k: 'comissao_pct', l: 'Comissão (%)', t: 'number', req: true, def: 0 },
  { k: 'custo_produtos', l: 'Custo dos produtos (R$)', t: 'money', def: 0, novo: 1 }, { k: 'impostos', l: 'Impostos (R$)', t: 'money', def: 0, novo: 1 },
  { k: 'frete', l: 'Frete (R$)', t: 'money', def: 0, novo: 1 }, { k: 'outros_custos', l: 'Outros custos (R$)', t: 'money', def: 0, novo: 1 },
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
    title: row ? 'Editar pedido' : 'Novo pedido', fields: campos(PEDIDO_FIELDS()), values: row || {},
    note: U.faltaColunas ? '' : 'Custo dos produtos e impostos são preenchidos pelos produtos (custo e % de imposto cadastrados) até você digitar outro valor.',
    extraHtml: html`<div class="items"><h3>Itens</h3><div id="items">${(itens.length ? itens : [{}]).map(itemRow)}</div><button type="button" class="btn sm" data-d="add">+ Item</button><div class="total">Total: <b id="tot"></b><span id="lucroBox"> · Lucro: <b id="luc"></b></span> · Comissão: <b id="com"></b> <small id="comBase"></small></div></div>`,
    onDelete: row ? () => mutate(() => db.remove('pedidos', row.id)) : null,
    onReady: (form) => {
      const el = form.elements, temCustos = !!el.custo_produtos;
      // Custo e imposto vêm dos produtos até o usuário digitar outro valor no campo.
      const manual = new Set(row ? ['custo_produtos', 'impostos'].filter((k) => Number(row[k]) > 0) : []);
      const calc = () => {
        let tot = 0, custo = 0, imposto = 0;
        $$('.item', form).forEach((r) => {
          const q = Number($('[data-k=quantidade]', r).value) || 0, pu = Number($('[data-k=preco_unit]', r).value) || 0, pr = byId('produtos', $('[data-k=produto_id]', r).value);
          tot += q * pu; $('.sub', r).textContent = brl(q * pu);
          if (pr) { custo += q * (Number(pr.custo) || 0); imposto += (q * pu * (Number(pr.imposto_pct) || 0)) / 100; }
        });
        if (temCustos) {
          if (!manual.has('custo_produtos')) el.custo_produtos.value = round2(custo);
          if (!manual.has('impostos')) el.impostos.value = round2(imposto);
        }
        const p = { total: tot, fornecedor_id: el.fornecedor_id.value, comissao_pct: el.comissao_pct.value, ...(temCustos ? Object.fromEntries(CUSTOS.map((k) => [k, el[k].value])) : {}) };
        const lucro = sobreLucro(p.fornecedor_id) || temCustos;
        $('#tot', form).textContent = brl(tot);
        $('#lucroBox', form).hidden = !lucro;
        $('#luc', form).textContent = brl(lucroPedido(p));
        $('#luc', form).className = lucroPedido(p) < 0 ? 'neg' : '';
        $('#com', form).textContent = brl(valorComissao(p));
        $('#comBase', form).textContent = sobreLucro(p.fornecedor_id) ? `(${p.comissao_pct || 0}% do lucro${lucroPedido(p) < 0 ? ': venda com prejuízo, sem comissão' : ''})` : `(${p.comissao_pct || 0}% da venda)`;
        return tot;
      };
      form.addEventListener('input', (e) => { if (CUSTOS.includes(e.target.name)) manual.add(e.target.name); calc(); });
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
        CUSTOS.forEach((k) => { if (k in data) data[k] = round2(data[k]); }); // vazio vira 0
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
      <td><b>${nome('clientes', ped?.cliente_id)}</b><br><small>${nome('fornecedores', c.fornecedor_id)} · ${ped && sobreLucro(ped.fornecedor_id) ? `lucro de ${brl(lucroPedido(ped))} (venda de ${brl(ped.total)}) a ${ped.comissao_pct}%` : `pedido de ${brl(ped?.total)} a ${ped?.comissao_pct}%`}</small></td><td class="r"><b>${brl(c.valor)}</b></td>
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
  texto_whatsapp: '{saudacao}! Aqui é {meu_nome}, da Callibra Paraná, em Cascavel. Trabalho com equipamentos para amostragem, classificação de grãos e controle de qualidade.\n\nVocês utilizam esse tipo de equipamento na {empresa}? Posso entender o que usam hoje para indicar opções adequadas?',
  assunto: 'Equipamentos para classificação de grãos — Callibra Paraná',
  texto_email: '{saudacao}, tudo bem?\n\nSou {meu_nome}, da Callibra Paraná, em Cascavel. Atendemos empresas que utilizam equipamentos de amostragem, classificação e controle de qualidade de grãos e sementes.\n\nGostaria de confirmar se a {empresa} atende à aquisição desse tipo de material. Caso positivo, posso encaminhar uma apresentação direcionada à rotina da unidade. Caso não seja o setor responsável, agradeço uma orientação de contato.\n\nAtenciosamente,\n{meu_nome} | Callibra Paraná',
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
  const todos = ordenarClientes(S.clientes);
  const cli = filtrarOrdem(todos);
  const enviado = (c) => msgsIniciais(c.id).length > 0;
  const bloqueados = cli.filter((c) => c.nao_contatar);
  const faltam = cli.filter((c) => !c.nao_contatar && !enviado(c));
  const semContato = faltam.filter((c) => !waNumero(c.telefone) && !emailDe(c.email));
  const f = U.msgFiltro;
  const rows = f === 'faltam' ? faltam : f === 'enviadas' ? cli.filter(enviado) : cli;
  const ids = new Set(cli.map((c) => c.id));
  [...U.sel].forEach((id) => { if (!ids.has(id)) U.sel.delete(id); });
  const cel = (c, canal) => {
    const x = msgsIniciais(c.id, canal)[0];
    if (!x && c.nao_contatar) return badge('não contatar', 'r');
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
    <div class="card kpi"><div class="l">Clientes${U.ordemF !== 'todas' ? ' nesta ordem' : ' cadastrados'}</div><div class="v">${cli.length}</div>${bloqueados.length ? html`<div class="s">${bloqueados.length} pediram para não ser contatados</div>` : ''}</div>
    <div class="card kpi"><div class="l">Já receberam</div><div class="v pos">${cli.filter(enviado).length}</div></div>
    <div class="card kpi"><div class="l">Falta enviar</div><div class="v">${faltam.length}</div>${semContato.length ? html`<div class="s">${semContato.length} sem telefone nem e-mail</div>` : ''}</div>
  </div>
  <div class="card"><div class="bar"><h2 style="margin:0">Texto que vai ser enviado</h2>${ex ? html`<small>exemplo para ${ex.nome}</small>` : ''}</div>
    <div class="two msg-prev"><div><small>WhatsApp</small><pre>${prev(m.texto_whatsapp)}</pre></div><div><small>E-mail · ${prev(m.assunto)}</small><pre>${prev(m.texto_email)}</pre></div></div></div>
  <div class="card"><div class="bar">
      ${[['faltam', `Falta enviar (${faltam.length})`], ['enviadas', 'Já enviadas'], ['todos', 'Todos']].map(([k, l]) => html`<button class="chip ${f === k ? 'on' : ''}" data-act="msgFiltro" data-f="${k}">${l}</button>`)}
      <input data-filter placeholder="Buscar…"><span class="sp"></span>
      <small>E-mail abre no</small>${[['gmail', 'Gmail'], ['programa', 'programa de e-mail']].map(([k, l]) => html`<button class="chip ${U.emailApp === k ? 'on' : ''}" data-act="emailApp" data-f="${k}">${l}</button>`)}
    </div>
    <div class="bar"><small>Ordem de abordagem</small>${chipsOrdem(todos)}</div>
    <div class="bar"><span id="selN">${U.sel.size} selecionado(s)</span><button class="btn sm" data-act="jaEnvieiSel">Marcar selecionados como já enviados</button>
      <span class="sp"></span><small>Pelo manual, o WhatsApp comercial só depois de autorização: comece por e-mail ou ligação (veja <a href="#/roteiros">Roteiros</a>).</small></div>
    ${rows.length ? html`<div class="tw"><table><thead><tr><th class="ck"><input type="checkbox" data-change="selTodos" title="Selecionar todos da lista"></th><th>Cliente</th><th>WhatsApp</th><th>E-mail</th><th></th></tr></thead><tbody>
    ${rows.map((c) => html`<tr><td class="ck"><input type="checkbox" data-change="selMsg" data-id="${c.id}" ${U.sel.has(c.id) ? 'checked' : ''}></td>
      <td><b>${c.nome}</b><br><small>${[c.contato, [c.cidade, c.uf].filter(Boolean).join('/'), c.segmento].filter(Boolean).join(' · ')}</small></td>
      <td>${cel(c, 'whatsapp')}<br><small>${c.telefone || ''}</small></td><td>${cel(c, 'email')}<br><small>${c.email || ''}</small></td>
      <td class="r">${c.nao_contatar || (enviado(c) && msgsIniciais(c.id, 'whatsapp').length) && msgsIniciais(c.id, 'email').length ? '' : html`<button class="btn sm" data-act="jaEnviei" data-id="${c.id}">Já enviei</button>`}</td></tr>`)}</tbody></table></div>`
    : html`<p class="empty">${f === 'faltam' ? (cli.length ? 'Todos os clientes já receberam a mensagem inicial.' : html`Nenhum cliente cadastrado. Cadastre em <a href="#/clientes">Clientes</a>.`) : 'Nenhum envio registrado ainda.'}</p>`}</div>`;
}

// ============================================================
// Clientes: carteira por ordem de abordagem
// ============================================================
U.ordemF = 'todas';
// Pelo manual: dentro de cada ordem, Paraná primeiro; depois os demais estados.
const ordenarClientes = (rows) => [...rows].sort((a, b) => (RANK_ORDEM[a.ordem] || 9) - (RANK_ORDEM[b.ordem] || 9) || (a.uf === 'PR' ? 0 : 1) - (b.uf === 'PR' ? 0 : 1) || a.nome.localeCompare(b.nome, 'pt-BR'));
const ORDEM_FILTROS = [['todas', 'Todas', () => true], ['fila', 'Fila inicial (1 a 4)', (c) => ['1', '2', '3', '4'].includes(c.ordem)], ...ORDENS.map(([k, l]) => [k, l, (c) => c.ordem === k]), ['sem', 'Sem ordem', (c) => !c.ordem]];
const filtrarOrdem = (rows) => rows.filter((ORDEM_FILTROS.find((f) => f[0] === U.ordemF) || ORDEM_FILTROS[0])[2]);
const chipsOrdem = (rows) => ORDEM_FILTROS.map(([k, l, f]) => { const n = rows.filter(f).length; return n || k === 'todas' || k === U.ordemF ? html`<button class="chip ${U.ordemF === k ? 'on' : ''}" data-act="ordemF" data-f="${k}">${l} (${n})</button>` : ''; });
ACT.ordemF = (el) => { U.ordemF = el.dataset.f; route(); };
function clientesPg() {
  const todos = ordenarClientes(S.clientes);
  return html`<div class="head"><div><h1>Clientes</h1><p>Quem compra de você. A carteira do CRM entra pela tela <a href="#/importar">Importar</a>.</p></div></div>
  ${todos.some((c) => c.ordem) ? html`<div class="bar" style="margin-bottom:12px"><small>Ordem de abordagem</small>${chipsOrdem(todos)}</div>` : ''}
  ${tableHtml('clientes', filtrarOrdem(todos))}`;
}

// ============================================================
// Roteiros (manual de operação comercial)
// ============================================================
const comMeuNome = (t) => t.replace(/\{meu_nome\}/g, meuNome() || '[seu nome]');
ACT.copiar = async (el) => {
  try { await navigator.clipboard.writeText(comMeuNome(ROTEIROS[Number(el.dataset.i)][1])); toast('Texto copiado'); }
  catch { toast('Não foi possível copiar. Selecione o texto e copie à mão.', 'err'); }
};
function roteirosPg() {
  const porOrdem = (k) => S.clientes.filter((c) => c.ordem === k).length;
  const porSeg = (s) => S.clientes.filter((c) => c.segmento === s).length;
  const tabela = (cab, rows) => html`<div class="tw"><table><thead><tr>${cab.map((c) => html`<th>${c}</th>`)}</tr></thead><tbody>${rows.map((r) => html`<tr>${r.map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table></div>`;
  return html`<div class="head"><div><h1>Roteiros</h1><p>Manual de operação comercial da Callibra Paraná: como abordar, o que dizer e o que registrar.</p></div></div>
  <div class="card"><h2>Princípios da operação</h2><ul class="lista">${PRINCIPIOS.map((p) => html`<li>${p}</li>`)}</ul></div>
  <div class="two">
    <div class="card"><h2>Ordem de abordagem</h2>${tabela(['Ordem', 'Clientes', 'Como abordar'], ORDENS.map(([k, l, d]) => [html`<b>${l}</b>`, porOrdem(k), d]))}
      <p><small>Dentro de cada ordem: Paraná primeiro, depois os demais estados. Um canal não é uma empresa: não aborde vários números da mesma unidade em paralelo.</small></p></div>
    <div class="card"><h2>Status comercial</h2>${tabela(['Status', 'Quando usar'], STATUS.map(([k, d]) => [html`<b>${k}</b>`, d]))}</div>
  </div>
  <div class="card"><h2>Mensagens e roteiros de contato</h2><p><small>Copie e personalize. Os campos entre colchetes precisam ser preenchidos. Não invente nome, histórico de contato, exclusividade, descontos ou prazos.</small></p>
    <div class="roteiros">${ROTEIROS.map(([t, x], i) => html`<div class="roteiro"><div class="bar"><b>${t}</b><span class="sp"></span><button class="btn sm" data-act="copiar" data-i="${i}">Copiar</button></div><pre>${comMeuNome(x)}</pre></div>`)}</div></div>
  <div class="two">
    <div class="card"><h2>Objeções</h2>${tabela(['O cliente diz', 'Resposta sugerida'], OBJECOES.map(([a, b]) => [html`<b>${a}</b>`, b]))}</div>
    <div class="card"><h2>Cadência de retorno</h2>${tabela(['Momento', 'Ação'], CADENCIA.map(([a, b]) => [html`<b>${a}</b>`, b]))}
      <p><small>Use dias úteis, ajuste à preferência do cliente e encerre quando não houver interesse.</small></p>
      <h2 style="margin-top:16px">Ficha mínima de qualificação</h2>${tabela(['Informação', 'O que registrar'], QUALIFICACAO.map(([a, b]) => [html`<b>${a}</b>`, b]))}
      <p><small>Antes da proposta: confirmar modelo, quantidade, preço aprovado, disponibilidade, impostos, frete, prazo, pagamento, validade e garantia com a Callibra.</small></p></div>
  </div>
  <div class="card"><h2>O que oferecer por segmento</h2><p><small>Hipóteses a confirmar com o cliente, não catálogo vigente. UBS = unidade de beneficiamento de sementes.</small></p>
    ${tabela(['Segmento', 'Clientes', 'Famílias a explorar', 'Complementos', 'Pergunta de abertura', 'Setor a procurar'], SEGMENTOS.map(([s, a, b, q, st]) => [html`<b>${s}</b>`, porSeg(s), a, b, html`<i>${q}</i>`, st]))}</div>`;
}

// ============================================================
// Importar planilhas da Callibra (CRM e tabela de preços)
// ============================================================
U.impCRM = null; U.impTab = null; U.impMsg = '';
const OBS_CALLIBRA = 'Comissão de 30% sobre o lucro de cada venda (receita − custo dos produtos − impostos − frete − outros custos). Os outros 70% do lucro ficam com a Callibra. Venda com prejuízo fica em revisão, sem comissão. Competência combinada com a Callibra.';
const SQL_CONTEUDO = 'supabase/2026-12-14-conteudo-callibra.sql';
const SQL_IMAGENS = 'supabase/2026-12-14-imagens-produtos.sql';

async function checarColunas() {
  const ok = await Promise.all([
    db.temColunas('clientes', ['ordem', 'status_comercial', 'nao_contatar', 'canais']), db.temColunas('produtos', ['custo', 'imposto_pct', 'descricao']),
    db.temColunas('fornecedores', ['comissao_base']), db.temColunas('pedidos', CUSTOS),
  ]);
  U.faltaColunas = !ok.every(Boolean);
  U.faltaImagem = !(await db.temColunas('produtos', ['imagem']));
}
ACT.verificarColunas = async () => { await checarColunas(); route(); const falta = U.faltaColunas || U.faltaImagem; toast(falta ? 'As colunas novas ainda não existem no banco.' : 'Banco pronto.', falta ? 'err' : 'ok'); };
ACT.arqCRM = async (el) => {
  const f = el.files[0]; if (!f) return;
  try { U.impCRM = { arquivo: f.name, ...imp.lerCRM(await imp.lerArquivo(f)) }; U.impMsg = ''; }
  catch (e) { console.error(e); toast(e.message || String(e), 'err'); }
  route();
};
ACT.arqTabela = async (el) => {
  const f = el.files[0]; if (!f) return;
  try { U.impTab = { arquivo: f.name, produtos: imp.lerTabela(await imp.lerArquivo(f)) }; U.impMsg = ''; }
  catch (e) { console.error(e); toast(e.message || String(e), 'err'); }
  route();
};
ACT.limparImport = () => { U.impCRM = null; U.impTab = null; U.impMsg = ''; route(); };

// Compara o que já está no sistema com o que veio das planilhas.
function planejar() {
  const pl = { prodNovos: [], prodAtual: [], catNovos: [], cliNovos: [], cliAtual: [], msgs: 0 };
  if (U.impTab) {
    const porNome = new Map(S.produtos.map((p) => [imp.norm(p.nome), p]));
    for (const t of U.impTab.produtos) {
      const ex = porNome.get(imp.norm(t.nome)) || porNome.get(imp.norm(t.original));
      if (ex) {
        const patch = { preco: t.preco, custo: t.custo, imposto_pct: t.imposto_pct, categoria: ex.categoria || t.categoria, descricao: ex.descricao || t.descricao };
        if (Object.entries(patch).some(([k, v]) => String(ex[k] ?? '') !== String(v ?? ''))) pl.prodAtual.push([ex, patch]);
      } else { pl.prodNovos.push(t); porNome.set(imp.norm(t.nome), t); }
    }
    const usados = new Set(U.impTab.produtos.map((t) => t.catalogo).filter(Boolean));
    pl.catNovos = CATALOGO.filter((c) => !usados.has(c.nome) && !porNome.has(imp.norm(c.nome)) && c.desc);
  }
  if (U.impCRM) {
    const porChave = new Map(S.clientes.map((c) => [imp.chaveCliente(c.nome, c.cidade, c.uf), c]));
    const porNome = new Map();
    S.clientes.forEach((c) => { const k = imp.norm(c.nome); porNome.set(k, [...(porNome.get(k) || []), c]); });
    for (const e of U.impCRM.empresas) {
      // Mesmo nome e cidade (ou cliente cadastrado sem cidade) também conta como o mesmo cliente.
      const ex = porChave.get(e.chave) || (porNome.get(imp.norm(e.nome)) || []).find((c) => !c.cidade || imp.norm(c.cidade) === imp.norm(e.cidade));
      if (!ex) { pl.cliNovos.push(e); pl.msgs += new Set(e.iniciados.map((m) => m.canal)).size; continue; }
      const patch = {
        ordem: e.ordem, canais: e.canais, nao_contatar: !!(ex.nao_contatar || e.nao_contatar), status_comercial: ex.status_comercial || e.status_comercial,
        segmento: ex.segmento || e.segmento, telefone: ex.telefone || e.telefone, email: ex.email || e.email, contato: ex.contato || e.contato,
        cidade: ex.cidade || e.cidade, uf: ex.uf || e.uf,
        observacoes: String(ex.observacoes || '').includes('[CRM Callibra]') ? ex.observacoes : [ex.observacoes, e.observacoes].filter(Boolean).join('\n\n'),
      };
      const muda = Object.entries(patch).some(([k, v]) => JSON.stringify(ex[k] ?? null) !== JSON.stringify(v ?? null));
      const msgs = [...new Set(e.iniciados.map((m) => m.canal))].filter((cn) => !msgsIniciais(ex.id, cn).length);
      if (muda || msgs.length) pl.cliAtual.push([ex, muda ? patch : null, e]);
      pl.msgs += msgs.length;
    }
  }
  return pl;
}

ACT.importar = (el) => {
  if (U.faltaColunas) { toast(`Rode antes o arquivo ${SQL_CONTEUDO} no SQL Editor do Supabase.`, 'err'); return; }
  el.disabled = true; el.textContent = 'Importando… (não feche a página)';
  const pl = planejar();
  mutate(async () => {
    const r = [];
    // Fornecedor Callibra: comissão de 30% sobre o lucro
    let forn = S.fornecedores.find((f) => /callibra/i.test(f.nome));
    const regra = { comissao_padrao: 30, comissao_base: 'lucro' };
    if (!forn) { forn = await db.insert('fornecedores', { nome: 'Callibra Paraná', telefone: '(45) 98801-9899', prazo_pagamento_dias: 30, observacoes: OBS_CALLIBRA, ...regra }); r.push('fornecedor Callibra Paraná criado (30% do lucro)'); }
    else if (forn.comissao_base !== 'lucro' || Number(forn.comissao_padrao) !== 30) { await db.update('fornecedores', forn.id, { ...regra, observacoes: forn.observacoes || OBS_CALLIBRA }); r.push(`${forn.nome}: comissão passou a 30% do lucro`); }
    // Produtos
    if (U.impTab) {
      await db.insertMany('produtos', pl.prodNovos.map((t) => clean({ fornecedor_id: forn.id, nome: t.nome, categoria: t.categoria, unidade: 'un', preco: t.preco, custo: t.custo, imposto_pct: t.imposto_pct, descricao: t.descricao, ativo: true })));
      for (const [ex, patch] of pl.prodAtual) await db.update('produtos', ex.id, patch);
      await db.insertMany('produtos', pl.catNovos.map((c) => ({ fornecedor_id: forn.id, nome: c.nome, categoria: c.cat, unidade: 'un', preco: 0, descricao: c.desc, ativo: true, observacoes: 'Preço sob consulta: item do catálogo que não está na tabela de preços.' })));
      r.push(`${pl.prodNovos.length} produtos novos, ${pl.prodAtual.length} atualizados e ${pl.catNovos.length} do catálogo sem preço`);
    }
    // Clientes e mensagens já feitas à mão
    if (U.impCRM) {
      const dadosCli = (e) => clean({ nome: e.nome, tipo: 'PJ', cidade: e.cidade, uf: e.uf, segmento: e.segmento, ordem: e.ordem, status_comercial: e.status_comercial, nao_contatar: e.nao_contatar, telefone: e.telefone, email: e.email, contato: e.contato, observacoes: e.observacoes, canais: e.canais });
      const gravados = await db.insertMany('clientes', pl.cliNovos.map(dadosCli));
      const idPorChave = new Map(gravados.map((c) => [imp.chaveCliente(c.nome, c.cidade, c.uf), c.id]));
      const msgs = [];
      const fila = (id, e) => e.iniciados.forEach((m) => {
        if (msgsIniciais(id, m.canal).length || msgs.some((x) => x.cliente_id === id && x.canal === m.canal)) return;
        msgs.push({ cliente_id: id, canal: m.canal, tipo: 'inicial', origem: 'manual', enviado_em: m.data || today(), texto: `Contato iniciado antes da importação (CRM ${m.id})` });
      });
      pl.cliNovos.forEach((e) => { const id = idPorChave.get(imp.chaveCliente(e.nome, e.cidade, e.uf)); if (id) fila(id, e); });
      for (const [ex, patch, e] of pl.cliAtual) { if (patch) await db.update('clientes', ex.id, patch); fila(ex.id, e); }
      if (U.faltaTabela) r.push('mensagens já feitas não registradas: falta rodar supabase/2026-12-14-mensagens.sql');
      else await db.insertMany('mensagens', msgs);
      r.push(`${pl.cliNovos.length} clientes novos, ${pl.cliAtual.length} já cadastrados completados e ${msgs.length} mensagens marcadas como feitas à mão`);
    }
    U.impCRM = null; U.impTab = null;
    U.impMsg = `Importação concluída: ${r.join('; ')}.`;
    toast('Importação concluída');
  });
};

function importarPg() {
  const pl = planejar(), c = U.impCRM, t = U.impTab;
  const naoContatar = c ? c.empresas.filter((e) => e.nao_contatar).length : 0;
  return html`<div class="head"><div><h1>Importar planilhas</h1><p>Carteira do CRM, tabela de preços e catálogo da Callibra para dentro do sistema.</p></div></div>
  ${U.faltaColunas ? html`<div class="card alerta"><b>Falta preparar o banco.</b> Abra o SQL Editor do Supabase e rode o arquivo <code>${SQL_CONTEUDO}</code>. Depois clique em <button class="btn sm" data-act="verificarColunas">Já rodei, verificar</button></div>` : ''}
  ${U.impMsg ? html`<div class="card ok-box">${U.impMsg}</div>` : ''}
  <div class="two">
    <div class="card"><h2>1. Carteira do CRM</h2><p><small>Arquivo <b>Callibra_CRM_Comercial.xlsx</b>, aba CRM. Os canais da mesma empresa na mesma cidade viram uma ficha de cliente; os canais ficam listados dentro dela.</small></p>
      <input type="file" accept=".xlsx" data-change="arqCRM">
      ${c ? html`<p class="okt">${c.arquivo}: ${c.canais.toLocaleString('pt-BR')} canais de ${c.empresas.length.toLocaleString('pt-BR')} empresas.</p>` : ''}</div>
    <div class="card"><h2>2. Tabela de preços</h2><p><small>Arquivo <b>TABELA CALLIBRA ANDERSON.xlsx</b>: preço de venda, preço de custo e % de imposto. A descrição técnica e a categoria vêm do catálogo de dezembro/2026.</small></p>
      <input type="file" accept=".xlsx" data-change="arqTabela">
      ${t ? html`<p class="okt">${t.arquivo}: ${t.produtos.length} produtos com preço.</p>` : ''}</div>
  </div>
  ${c || t ? html`<div class="card"><h2>O que vai acontecer</h2><ul class="lista">
      <li>Fornecedor <b>Callibra Paraná</b> com comissão de <b>30% sobre o lucro</b> de cada venda (cria ou ajusta).</li>
      ${t ? html`<li><b>${pl.prodNovos.length}</b> produtos novos e <b>${pl.prodAtual.length}</b> com preço/custo atualizados${pl.catNovos.length ? html`; mais <b>${pl.catNovos.length}</b> itens do catálogo sem preço na tabela (entram como "sob consulta")` : ''}.</li>` : ''}
      ${c ? html`<li><b>${pl.cliNovos.length.toLocaleString('pt-BR')}</b> clientes novos e <b>${pl.cliAtual.length}</b> já cadastrados completados com os dados do CRM (o que você já preencheu não é apagado).</li>
      <li><b>${pl.msgs}</b> contatos que o CRM marca como "Contato iniciado" (e-mail ou WhatsApp) entram como mensagem inicial <b>feita à mão</b>.</li>
      ${naoContatar ? html`<li><b>${naoContatar}</b> empresa(s) que pediram para não ser contatadas ficam bloqueadas na Mensagem inicial.</li>` : ''}` : ''}
    </ul>
    <p><small>Nada é apagado. Pode importar de novo depois de atualizar as planilhas: o que já existe é atualizado, sem duplicar.</small></p>
    <div class="bar"><button class="btn primary" data-act="importar" ${U.faltaColunas ? 'disabled' : ''}>Importar agora</button><button class="btn" data-act="limparImport">Cancelar</button></div></div>` : ''}
  <div class="card"><h2>Os outros arquivos</h2><ul class="lista">
    <li><b>Manual de operação comercial</b>: os roteiros, objeções, cadência e a matriz por segmento estão na tela <a href="#/roteiros">Roteiros</a>, e o texto da <a href="#/mensagens">Mensagem inicial</a> segue o e-mail institucional do manual.</li>
    <li><b>Catálogo Callibra Paraná</b> e <b>relação de peneiras</b>: descrição técnica, categoria e aberturas de peneira de cada produto já estão no sistema e entram junto com a tabela de preços.</li>
    <li><b>Classificação comercial aprofundada</b>: os campos que o CRM usa (ordem, segmento, setor, produtos prioritários, pendências) já vêm no arquivo do CRM.</li>
  </ul><p><small>Os arquivos são lidos neste navegador e gravados só no seu banco. Contatos e preços não ficam no código do sistema.</small></p></div>`;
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
function produtosPg() {
  return html`<div class="head"><div><h1>Produtos</h1><p>Equipamentos de classificação que você vende. Clique no produto para vincular a foto.</p></div></div>
  ${U.faltaImagem ? html`<div class="card alerta"><b>Para vincular imagens aos produtos</b>, abra o SQL Editor do Supabase e rode o arquivo <code>${SQL_IMAGENS}</code>. Depois clique em <button class="btn sm" data-act="verificarColunas">Já rodei, verificar</button></div>` : ''}
  ${tableHtml('produtos', S.produtos)}`;
}
const simples = (titulo, sub, key) => () => html`<div class="head"><div><h1>${titulo}</h1><p>${sub}</p></div></div>${tableHtml(key, S[key])}`;

// ============================================================
// Roteador e inicialização
// ============================================================
const PAGES = {
  painel: { l: 'Painel', f: painel }, funil: { l: 'Funil de vendas', f: funil }, clientes: { l: 'Clientes', f: clientesPg },
  mensagens: { l: 'Mensagem inicial', f: mensagensPg }, roteiros: { l: 'Roteiros', f: roteirosPg },
  produtos: { l: 'Produtos', f: produtosPg },
  fornecedores: { l: 'Fornecedores', f: simples('Fornecedores', 'Quem fabrica e paga a sua comissão.', 'fornecedores') },
  comissoes: { l: 'Comissões', f: comissoes }, lancamentos: { l: 'Financeiro', f: lancamentos },
  notas: { l: 'Notas fiscais', f: simples('Notas fiscais', 'Controle das notas que você emitiu.', 'notas') }, mei: { l: 'MEI', f: mei },
  importar: { l: 'Importar planilhas', f: importarPg },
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
// Foto que não abre (link apagado ou sem permissão): fica marcada na lista.
view.addEventListener('error', (e) => { if (e.target.matches?.('img.thumb')) { e.target.classList.add('quebrada'); e.target.title = 'A imagem não abre: confira o link'; } }, true);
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
  await checarColunas();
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
