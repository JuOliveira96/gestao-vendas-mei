// Leitura das planilhas da Callibra (no navegador) e montagem do que vai para o banco.
// Nada é enviado a outro lugar: o arquivo é lido aqui e gravado no seu Supabase.
import { CATALOGO } from './catalogo.js';

let XLSX = null;
async function lib() {
  XLSX ??= await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  return XLSX;
}
export async function lerArquivo(file) {
  const X = await lib();
  return X.read(await file.arrayBuffer(), { cellDates: true });
}

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const txt = (v) => (v == null ? '' : String(v).trim());
const isoData = (v) => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(txt(v));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

// Linhas de uma aba como objetos, a partir da linha de cabeçalho que contém "marca".
function linhas(ws, marca) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const h = rows.findIndex((r) => r.some((c) => norm(c) === marca));
  if (h < 0) return null;
  const cab = rows[h].map(norm);
  return rows.slice(h + 1).map((r) => Object.fromEntries(cab.map((c, i) => [c, r[i]])));
}

// ---------------- CRM: canais -> empresas ----------------
const RANK_ORDEM = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, P: 6 };
const RANK_STATUS = { 'Cliente ativo': 8, 'Negociação': 7, 'Orçamento enviado': 6, 'Qualificado': 5, 'Contato iniciado': 4, 'Sem interesse': 3, 'Revisar antes': 2, 'Não abordado': 1 };
export const chaveCliente = (nome, cidade, uf) => `${norm(nome)}|${norm(cidade)}|${norm(uf)}`;

export function lerCRM(wb) {
  const nomeAba = wb.SheetNames.find((n) => norm(n) === 'CRM');
  const rows = nomeAba && linhas(wb.Sheets[nomeAba], 'ID CANAL');
  if (!rows) throw new Error('Não achei a aba "CRM" com a coluna "ID canal". Use o arquivo Callibra_CRM_Comercial.xlsx.');
  const canais = rows.filter((r) => txt(r['ID CANAL']) && txt(r['EMPRESA'])).map((r) => {
    const ufRaw = txt(r['UF']).toUpperCase();
    return {
      id: txt(r['ID CANAL']), ordem: txt(r['ORDEM DE ABORDAGEM']).charAt(0).toUpperCase() || 'P',
      empresa: txt(r['EMPRESA']), cidade: txt(r['MUNICIPIO']), uf: /^[A-Z]{2}$/.test(ufRaw) ? ufRaw : '',
      tipo: txt(r['TIPO']), contato: txt(r['CONTATO']), segmento: txt(r['SEGMENTO REVISADO']), setor: txt(r['SETOR PUBLICADO']),
      produtos: txt(r['PRODUTOS PRIORITARIOS']), acao: txt(r['PROXIMA ACAO']), pendencia: txt(r['PENDENCIAS AUDITADAS']),
      status: txt(r['STATUS COMERCIAL']) || 'Não abordado', pessoa: txt(r['PESSOA DE CONTATO']).replace(/^-+$/, ''),
      ultima: isoData(r['ULTIMA ABORDAGEM']), permissao: txt(r['PERMISSAO / CONTATO']), obs: txt(r['OBSERVACOES COMERCIAIS']),
      acaoManual: txt(r['PROXIMA ACAO MANUAL']),
    };
  });
  const grupos = new Map();
  for (const c of canais) {
    const k = chaveCliente(c.empresa, c.cidade, c.uf);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(c);
  }
  const empresas = [...grupos.entries()].map(([chave, cs]) => {
    cs.sort((a, b) => (RANK_ORDEM[a.ordem] || 9) - (RANK_ORDEM[b.ordem] || 9));
    const ativos = cs.filter((c) => c.status !== 'Não contatar');
    const melhor = ativos[0] || cs[0];
    const naoContatar = !ativos.length;
    const status = naoContatar ? 'Não contatar' : ativos.reduce((s, c) => ((RANK_STATUS[c.status] || 0) > (RANK_STATUS[s] || 0) ? c.status : s), 'Não abordado');
    const tel = ativos.find((c) => c.tipo === 'WhatsApp') || ativos.find((c) => c.tipo === 'Telefone');
    const mail = ativos.find((c) => c.tipo === 'E-mail');
    const segmento = (cs.find((c) => c.segmento && c.segmento !== 'Não identificado') || melhor).segmento;
    const obs = ['[CRM Callibra]',
      `Produtos prioritários: ${melhor.produtos || '—'}`, `Próxima ação: ${melhor.acao || '—'}`, `Setor: ${melhor.setor || '—'}`,
      ...new Set(cs.map((c) => c.pendencia).filter(Boolean)).values()].map((x, i) => (i > 3 ? `Pendência: ${x}` : x));
    cs.filter((c) => c.obs || c.acaoManual).forEach((c) => obs.push(`${c.id}: ${[c.acaoManual, c.obs].filter(Boolean).join(' — ')}`));
    if (!cs[0].uf) obs.push('UF a confirmar.');
    return {
      chave, nome: cs[0].empresa, cidade: cs[0].cidade || null, uf: cs[0].uf || null, segmento: segmento || null,
      ordem: melhor.ordem, status_comercial: status, nao_contatar: naoContatar,
      telefone: tel?.contato || null, email: mail?.contato || null, contato: ativos.find((c) => c.pessoa)?.pessoa || null,
      observacoes: obs.join('\n'),
      canais: cs.map((c) => ({ id: c.id, tipo: c.tipo, contato: c.contato, ordem: c.ordem, setor: c.setor, status: c.status, permissao: c.permissao })),
      iniciados: cs.filter((c) => c.status === 'Contato iniciado' && (c.tipo === 'WhatsApp' || c.tipo === 'E-mail'))
        .map((c) => ({ canal: c.tipo === 'WhatsApp' ? 'whatsapp' : 'email', data: c.ultima, id: c.id })),
    };
  });
  return { canais: canais.length, empresas };
}

// ---------------- Tabela de preços -> produtos ----------------
const SIGLAS = new Set(['UA', 'UC', 'UD', 'DG', 'PVC', 'LED', 'KG', 'MM', 'ML', 'UR', 'CX', 'UND', 'K', 'B', 'C']);
const MINUSC = new Set(['DE', 'DA', 'DO', 'COM', 'E', 'PARA']);
export function nomeBonito(s) {
  return txt(s).replace(/\s+/g, ' ').split(' ').map((w, i) => {
    if (/\d/.test(w) || SIGLAS.has(w.toUpperCase())) return w.toUpperCase();
    const l = w.toLowerCase();
    return i > 0 && MINUSC.has(w.toUpperCase()) ? l : l.charAt(0).toUpperCase() + l.slice(1);
  }).join(' ');
}
export const doCatalogo = (nome) => CATALOGO.find((c) => c.casa.test(norm(nome)));

export function lerTabela(wb) {
  for (const aba of wb.SheetNames) {
    const rows = linhas(wb.Sheets[aba], 'PRODUTO');
    if (!rows || !Object.keys(rows[0] || {}).some((k) => k.includes('PRECO VENDA'))) continue;
    const col = (r, nome) => { const k = Object.keys(r).find((x) => x.includes(nome)); return k ? r[k] : ''; };
    return rows.filter((r) => txt(r['PRODUTO'])).map((r) => {
      const original = txt(r['PRODUTO']).replace(/\s+/g, ' ');
      const cat = doCatalogo(original);
      const preco = Number(col(r, 'PRECO VENDA')) || 0, custo = Number(col(r, 'PRECO CUSTO')) || 0, imp = Number(col(r, 'IMPOSTO'));
      return { original, nome: nomeBonito(original), preco, custo: custo || null, imposto_pct: Number.isFinite(imp) && txt(col(r, 'IMPOSTO')) !== '' ? imp : null, categoria: cat?.cat || null, descricao: cat?.desc || null, catalogo: cat?.nome || null };
    }).filter((p) => p.preco > 0 || p.custo);
  }
  throw new Error('Não achei a coluna "PREÇO VENDA". Use o arquivo TABELA CALLIBRA ANDERSON.xlsx.');
}
