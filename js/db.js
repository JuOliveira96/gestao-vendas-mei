// Camada de dados: Supabase (se configurado) ou localStorage (modo demonstração).
import { CONFIG } from './config.js';

export const demo = !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_KEY;
export const TABLES = [
  'perfil_mei', 'checklist_mei', 'obrigacoes', 'fornecedores', 'produtos', 'clientes',
  'pedidos', 'pedido_itens', 'comissoes', 'lancamentos', 'notas', 'mensagens', 'modelos_mensagem',
];
// Tabelas novas: se ainda não foram criadas no banco, o app abre sem elas e avisa.
export const OPCIONAIS = new Set(['mensagens', 'modelos_mensagem']);

let sb = null;
export async function init() {
  if (demo) return;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
}

// ---------- autenticação ----------
export async function currentUser() {
  if (demo) return { email: 'demonstração' };
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
export async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
// O link do e-mail de confirmação volta para o endereço de onde o app foi aberto
// (esse endereço precisa estar em Authentication > URL Configuration > Redirect URLs).
const voltarPara = () => location.origin + location.pathname;
export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: voltarPara() } });
  if (error) throw error;
  return data;
}
export async function resendConfirmation(email) {
  const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: voltarPara() } });
  if (error) throw error;
}
export async function signOut() { if (!demo) await sb.auth.signOut(); }

// ---------- demo (localStorage) ----------
const ls = (t) => JSON.parse(localStorage.getItem('cv:' + t) || '[]');
const put = (t, rows) => localStorage.setItem('cv:' + t, JSON.stringify(rows));
// Emula o ON DELETE do banco: [tabela filha, coluna, 'delete' | 'null']
const CASCADE = {
  pedidos: [['pedido_itens', 'pedido_id', 'delete'], ['comissoes', 'pedido_id', 'delete']],
  comissoes: [['lancamentos', 'comissao_id', 'delete'], ['notas', 'comissao_id', 'null']],
  obrigacoes: [['lancamentos', 'obrigacao_id', 'delete']],
  clientes: [['pedidos', 'cliente_id', 'null'], ['mensagens', 'cliente_id', 'delete']],
  fornecedores: [['produtos', 'fornecedor_id', 'null'], ['pedidos', 'fornecedor_id', 'null'], ['comissoes', 'fornecedor_id', 'null']],
  produtos: [['pedido_itens', 'produto_id', 'null']],
};
function demoRemove(t, pred) {
  const gone = ls(t).filter(pred);
  put(t, ls(t).filter((r) => !pred(r)));
  for (const g of gone) {
    for (const [child, col, how] of CASCADE[t] || []) {
      if (how === 'delete') demoRemove(child, (r) => r[col] === g.id);
      else put(child, ls(child).map((r) => (r[col] === g.id ? { ...r, [col]: null } : r)));
    }
  }
}

// ---------- CRUD ----------
const SEM_CREATED_AT = new Set(['pedido_itens']); // tabelas sem a coluna created_at
// O Supabase devolve no máximo 1.000 linhas por consulta: busca em páginas.
export async function list(t) {
  if (demo) return ls(t);
  const out = [], PAG = 1000;
  for (let de = 0; ; de += PAG) {
    let q = sb.from(t).select('*');
    q = SEM_CREATED_AT.has(t) ? q.order('id') : q.order('created_at').order('id');
    const { data, error } = await q.range(de, de + PAG - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAG) return out;
  }
}
// Confere se as colunas existem no banco (migrations ainda não rodadas).
export async function temColunas(t, cols) {
  if (demo) return true;
  const { error } = await sb.from(t).select(cols.join(',')).limit(1);
  return !error;
}
export async function insert(t, row) {
  if (demo) {
    const r = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    put(t, [...ls(t), r]);
    return r;
  }
  const { data, error } = await sb.from(t).insert(row).select().single();
  if (error) throw error;
  return data;
}
// Insere em lotes e devolve as linhas gravadas (com id), na mesma ordem.
export async function insertMany(t, rows) {
  if (!rows.length) return [];
  if (demo) {
    const novas = rows.map((row) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }));
    put(t, [...ls(t), ...novas]);
    return novas;
  }
  const out = [];
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await sb.from(t).insert(rows.slice(i, i + 500)).select();
    if (error) throw error;
    out.push(...data);
  }
  return out;
}
export async function update(t, id, patch) {
  if (demo) {
    let out;
    put(t, ls(t).map((r) => (r.id === id ? (out = { ...r, ...patch }) : r)));
    return out;
  }
  const { data, error } = await sb.from(t).update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data;
}
export async function remove(t, id) {
  if (demo) return demoRemove(t, (r) => r.id === id);
  const { error } = await sb.from(t).delete().eq('id', id);
  if (error) throw error;
}
export async function removeWhere(t, col, val) {
  if (demo) return demoRemove(t, (r) => r[col] === val);
  const { error } = await sb.from(t).delete().eq(col, val);
  if (error) throw error;
}
// ---------- imagens dos produtos (Storage) ----------
const BUCKET = 'produtos';
// Envia a foto (já reduzida) e devolve o endereço público. Na demonstração a foto fica no próprio registro.
export async function enviarImagem(blob) {
  if (demo) return await new Promise((ok, err) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = err; fr.readAsDataURL(blob); });
  const { data: { user } } = await sb.auth.getUser();
  const caminho = `${user.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(caminho, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
}
// Apaga do Storage uma foto enviada pelo sistema (links externos são ignorados).
export async function apagarImagem(url) {
  if (demo || !url) return;
  const marca = `/storage/v1/object/public/${BUCKET}/`, i = url.indexOf(marca);
  if (!url.startsWith(CONFIG.SUPABASE_URL) || i < 0) return;
  await sb.storage.from(BUCKET).remove([decodeURIComponent(url.slice(i + marca.length))]);
}
export function resetDemo() { TABLES.forEach((t) => localStorage.removeItem('cv:' + t)); localStorage.removeItem('cv:seeded'); }
