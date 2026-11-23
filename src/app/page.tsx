'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard, ArrowLeftRight, CreditCard, CalendarDays, Target,
  ChartNoAxesCombined, Settings, Plus, Search, Bell, ChevronDown,
  TrendingUp, TrendingDown, Wallet, Menu, X, Trash2, PiggyBank,
  Home, ShoppingCart, Car, HeartPulse, GraduationCap, Ellipsis, LogOut
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip,
  XAxis, YAxis, PieChart, Pie, Cell
} from 'recharts';
import { isAllowedEmail, allowedEmails } from '@/lib/auth';
import type { TransactionRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

type Transaction = {
  id: string; description: string; category: string; date: string;
  amount: number; type: 'income' | 'expense'; method: string;
};

const initialTransactions: Transaction[] = [
  { id:'1', description:'Salário', category:'Salário', date:'2026-11-05', amount:4000, type:'income', method:'Transferência' },
  { id:'2', description:'Moradia', category:'Moradia', date:'2026-11-07', amount:1750, type:'expense', method:'Pix' },
  { id:'3', description:'Água', category:'Contas da casa', date:'2026-11-08', amount:120, type:'expense', method:'Pix' },
  { id:'4', description:'Energia elétrica', category:'Contas da casa', date:'2026-11-10', amount:130, type:'expense', method:'Pix' },
  { id:'5', description:'Internet e celular', category:'Contas da casa', date:'2026-11-11', amount:120, type:'expense', method:'Cartão' },
  { id:'6', description:'Gás', category:'Contas da casa', date:'2026-11-12', amount:150, type:'expense', method:'Pix' },
  { id:'7', description:'Transporte', category:'Transporte', date:'2026-11-14', amount:300, type:'expense', method:'Débito' },
  { id:'8', description:'Mercado', category:'Alimentação', date:'2026-11-16', amount:700, type:'expense', method:'Cartão' },
];

const money = (v:number) => v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const categories = ['Moradia','Alimentação','Contas da casa','Transporte','Saúde','Educação','Lazer','Compras','Salário','Renda extra','Outros'];
const colors = ['#2878D0','#55A6E8','#80C5F2','#163F70','#9BBFE5','#B9D7F3'];
const demoSessionKey = 'family-finance-demo-email';

export default function HomePage() {
  const router = useRouter();
  const demoMode = process.env.NODE_ENV === 'development' && !supabase;
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [userEmail,setUserEmail] = useState<string|null>(null);
  const [userId,setUserId] = useState<string|null>(null);
  const [familyId,setFamilyId] = useState<string|null>(null);
  const [loadingData,setLoadingData] = useState(true);
  const [dashboardError,setDashboardError] = useState('');
  const [month,setMonth] = useState('2026-11');
  const [active,setActive] = useState('Visão geral');
  const [query,setQuery] = useState('');
  const [showModal,setShowModal] = useState(false);
  const [mobileOpen,setMobileOpen] = useState(false);
  const [form,setForm] = useState({description:'',amount:'',type:'expense' as 'income'|'expense',category:'Alimentação',date:new Date().toISOString().slice(0,10),method:'Pix'});
  const [cloudStatus,setCloudStatus] = useState('Conectando...');

  useEffect(() => {
    const client = supabase;
    if (!client) {
      if (demoMode) {
        const savedEmail = sessionStorage.getItem(demoSessionKey);
        if (!savedEmail || !isAllowedEmail(savedEmail)) {
          router.replace('/login');
          return;
        }
        setUserEmail(savedEmail.trim().toLowerCase());
        setCloudStatus('Modo demonstração');
        const savedTransactions = localStorage.getItem('family-finance-transactions');
        setTransactions(savedTransactions ? JSON.parse(savedTransactions) : initialTransactions);
        setLoadingData(false);
        return;
      }
      router.replace('/login?error=setup');
      return;
    }

    let active = true;
    async function loadFamilyTransactions(client: NonNullable<typeof supabase>) {
      setLoadingData(true);
      setDashboardError('');
      const { data: { user }, error } = await client.auth.getUser();
      if (!active) return;
      if (error || !user?.email) {
        router.replace(error?.name === 'AuthSessionMissingError' ? '/login' : '/login?error=session');
        return;
      }
      if (!isAllowedEmail(user.email)) {
        router.replace('/login?error=not-allowed');
        return;
      }
      setUserEmail(user.email.trim().toLowerCase());
      setUserId(user.id);
      setCloudStatus('Supabase autenticado');

      const { data: membership, error: membershipError } = await client
        .from('family_members')
        .select('family_id')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!active) return;
      if (membershipError) {
        setDashboardError(`Não foi possível carregar a família: ${membershipError.message}`);
        setCloudStatus('Erro de conexão');
        setLoadingData(false);
        return;
      }
      if (!membership) {
        setDashboardError('Esta conta ainda não foi associada a uma família. Conclua a configuração no Supabase.');
        setCloudStatus('Família não configurada');
        setLoadingData(false);
        return;
      }
      setFamilyId(membership.family_id);

      const { data: rows, error: transactionsError } = await client
        .from('transactions')
        .select('*')
        .eq('family_id', membership.family_id)
        .order('transaction_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (!active) return;
      if (transactionsError) {
        setDashboardError(`Não foi possível carregar os lançamentos: ${transactionsError.message}`);
        setCloudStatus('Erro de conexão');
        setLoadingData(false);
        return;
      }
      setTransactions(rows.map(toTransaction));
      setCloudStatus('Supabase conectado');
      setLoadingData(false);
    }
    void loadFamilyTransactions(client);

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/login');
      else if (session.user.email && isAllowedEmail(session.user.email)) {
        setUserEmail(session.user.email.trim().toLowerCase());
        setUserId(session.user.id);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [demoMode, router]);

  useEffect(() => {
    if (demoMode && userEmail) {
      localStorage.setItem('family-finance-transactions',JSON.stringify(transactions));
    }
  },[demoMode,transactions,userEmail]);

  const visible = useMemo(() => transactions.filter(t => t.date.startsWith(month)),[transactions,month]);
  const income = visible.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0);
  const expenses = visible.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const balance = income-expenses;
  const filtered = visible.filter(t => (t.description+' '+t.category).toLowerCase().includes(query.toLowerCase()));
  const pieData = categories.map(c=>({name:c,value:visible.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+t.amount,0)})).filter(x=>x.value>0);
  const chartData = Array.from({length:6},(_,i)=>{
    const d = new Date(`${month}-01T12:00:00`); d.setDate(1); d.setMonth(d.getMonth()+i-5);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    const items = transactions.filter(t=>t.date.startsWith(key));
    return {month:d.toLocaleDateString('pt-BR',{month:'short'}), receitas:items.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0), despesas:items.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0)};
  });

  async function addTransaction(e:React.FormEvent) {
    e.preventDefault();
    const amount = Number(form.amount.replace(',','.'));
    if (!form.description.trim() || !Number.isFinite(amount) || amount<=0) return;
    if (demoMode && userEmail) {
      setTransactions(prev=>[{...form,id:crypto.randomUUID(),amount},...prev]);
      setDashboardError('');
      setShowModal(false);
      setForm({...form,description:'',amount:''});
      return;
    }
    if (!supabase || !familyId || !userId) {
      setDashboardError('Não foi possível salvar: a conta não está vinculada a uma família.');
      return;
    }

    const { data, error } = await supabase.from('transactions').insert({
      family_id: familyId,
      created_by: userId,
      description: form.description.trim(),
      category: form.category,
      type: form.type,
      amount,
      transaction_date: form.date,
      payment_method: form.method,
    }).select().single();
    if (error) {
      setDashboardError(`Não foi possível salvar o lançamento: ${error.message}`);
      return;
    }

    setTransactions(prev=>[toTransaction(data),...prev]);
    setDashboardError('');
    setShowModal(false);
    setForm({...form,description:'',amount:''});
  }
  async function removeTransaction(id:string) {
    if (!confirm('Excluir este lançamento?')) return;
    if (demoMode && userEmail) {
      setTransactions(prev=>prev.filter(t=>t.id!==id));
      return;
    }
    if (!supabase || !familyId) {
      setDashboardError('Não foi possível excluir: a conta não está vinculada a uma família.');
      return;
    }
    const { data, error } = await supabase.from('transactions').delete().eq('id',id).eq('family_id',familyId).select('id').single();
    if (error) {
      setDashboardError(`Não foi possível excluir o lançamento: ${error.message}`);
      return;
    }
    if (!data) return;
    setTransactions(prev=>prev.filter(t=>t.id!==id));
    setDashboardError('');
  }
  async function signOut() {
    if (demoMode) {
      sessionStorage.removeItem(demoSessionKey);
      router.replace('/login');
      return;
    }
    if (!supabase) {
      router.replace('/login?error=setup');
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) {
      window.alert(`Não foi possível encerrar a sessão: ${error.message}`);
      return;
    }
    router.replace('/login');
    router.refresh();
  }

  const nav = [
    {name:'Visão geral',icon:LayoutDashboard},{name:'Lançamentos',icon:ArrowLeftRight},
    {name:'Cartões',icon:CreditCard},{name:'Contas recorrentes',icon:CalendarDays},
    {name:'Metas',icon:Target},{name:'Relatórios',icon:ChartNoAxesCombined}
  ];
  const accountColor = userEmail === allowedEmails[0] ? 'account-green' : 'account-purple';
  const Sidebar = () => <aside className={`sidebar ${mobileOpen?'open':''}`}>
    <div className="brand"><div className="brand-icon"><Wallet size={22}/></div><div><strong>family finance</strong><small>GESTÃO FAMILIAR</small></div><button className="close-mobile" onClick={()=>setMobileOpen(false)}><X/></button></div>
    <div className="family-switch"><div className="avatar">F</div><div><b>Minha família</b><small>Orçamento compartilhado</small></div><ChevronDown size={16}/></div>
    <span className="nav-label">MENU PRINCIPAL</span>
    <nav>{nav.map(n=><button key={n.name} className={`nav-item ${active===n.name?'selected':''}`} onClick={()=>{setActive(n.name);setMobileOpen(false)}}><n.icon size={18}/>{n.name}{n.name==='Lançamentos'&&<span className="nav-count">{transactions.length}</span>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><PiggyBank size={20}/></div><b>Pequenos passos, grandes conquistas.</b><p>Organizem juntos o futuro financeiro da família.</p></div><button className="nav-item"><Settings size={18}/> Configurações</button><div className="profile"><div className={`avatar ${accountColor}`}>{userEmail?.[0].toUpperCase()}</div><div><b>Conta familiar</b><small>{userEmail}</small></div><Ellipsis size={18}/></div></div>
  </aside>;

  return <div className="app-shell">
    <Sidebar/>
    {mobileOpen&&<div className="scrim" onClick={()=>setMobileOpen(false)}/>}
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{active}</b></div><div className="top-actions"><span className="cloud-pill"><span/> {cloudStatus}</span><button className="icon-button"><Bell size={18}/></button><button className="logout-button" onClick={signOut}><LogOut size={15}/> Sair</button><div className={`user-avatar ${accountColor}`}>{userEmail?.[0].toUpperCase()}</div></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow">SEGUNDA-FEIRA, 23 DE NOVEMBRO DE 2026</div><h1>{active==='Visão geral'?'Visão geral':active}</h1><p>Acompanhe e organize o dinheiro da família em um só lugar.</p></div><div className="heading-actions"><input className="month-input" type="month" value={month} onChange={e=>setMonth(e.target.value)}/><button className="primary-button" onClick={()=>setShowModal(true)} disabled={loadingData||(!familyId&&!demoMode)}><Plus size={18}/> Novo lançamento</button></div></div>
        {demoMode&&<div className="dashboard-notice demo" role="status">Modo de demonstração: os lançamentos ficam neste navegador e não são sincronizados com a nuvem.</div>}
        {loadingData&&<div className="dashboard-notice" role="status">Carregando os dados da família...</div>}
        {dashboardError&&<div className="dashboard-notice error" role="alert">{dashboardError}</div>}

        {active==='Visão geral' ? <>
          <section className="summary-grid">
            <div className="summary-card balance-card"><div className="card-top"><span>Saldo do período</span><div className="metric-icon blue"><Wallet size={19}/></div></div><div className="metric-value">{money(balance)}</div><div className="metric-foot"><span className="positive-dot"/> Resultado das receitas menos despesas</div></div>
            <div className="summary-card"><div className="card-top"><span>Receitas</span><div className="metric-icon green"><TrendingUp size={19}/></div></div><div className="metric-value">{money(income)}</div><div className="metric-foot muted">Total recebido no período</div></div>
            <div className="summary-card"><div className="card-top"><span>Despesas</span><div className="metric-icon red"><TrendingDown size={19}/></div></div><div className="metric-value">{money(expenses)}</div><div className="metric-foot muted">Total gasto no período</div></div>
            <div className="summary-card"><div className="card-top"><span>Taxa de economia</span><div className="metric-icon purple"><PiggyBank size={19}/></div></div><div className="metric-value">{income>0?Math.max(0,(balance/income)*100).toFixed(1):'0,0'}%</div><div className="metric-foot muted">Percentual da renda preservado</div></div>
          </section>
          <section className="dashboard-grid">
            <div className="panel chart-panel"><div className="panel-heading"><div><h2>Fluxo financeiro</h2><p>Receitas e despesas nos últimos 6 meses</p></div><span className="legend"><i className="legend-income"/> Receitas <i className="legend-expense"/> Despesas</span></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:10,right:8,left:0,bottom:0}}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2878D0" stopOpacity={.22}/><stop offset="100%" stopColor="#2878D0" stopOpacity={0}/></linearGradient><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F08A8A" stopOpacity={.18}/><stop offset="100%" stopColor="#F08A8A" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF1F6"/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill:'#8996A8',fontSize:12}}/><YAxis axisLine={false} tickLine={false} tick={{fill:'#8996A8',fontSize:11}} tickFormatter={v=>`R$${v/1000}k`} width={48}/><Tooltip formatter={(v:any)=>money(Number(v))}/><Area type="monotone" dataKey="receitas" stroke="#2878D0" strokeWidth={2.5} fill="url(#incomeFill)"/><Area type="monotone" dataKey="despesas" stroke="#EF8888" strokeWidth={2.5} fill="url(#expenseFill)"/></AreaChart></ResponsiveContainer></div></div>
            <div className="panel category-panel"><div className="panel-heading"><div><h2>Despesas por categoria</h2><p>Distribuição dos gastos</p></div><button className="more-button">•••</button></div>{pieData.length?<><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pieData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3} stroke="none">{pieData.map((_,i)=><Cell key={i} fill={colors[i%colors.length]}/>)}</Pie><Tooltip formatter={(v:any)=>money(Number(v))}/></PieChart></ResponsiveContainer><div className="donut-center"><b>{money(expenses)}</b><small>Total gasto</small></div></div><div className="category-legend">{pieData.slice(0,4).map((p,i)=><div key={p.name}><span><i style={{background:colors[i%colors.length]}}/>{p.name}</span><b>{money(p.value)}</b></div>)}</div></>:<div className="empty-chart">Adicione despesas para visualizar as categorias.</div>}</div>
          </section>
          <section className="panel transactions-panel"><div className="panel-heading"><div><h2>Últimos lançamentos</h2><p>Movimentações do orçamento familiar</p></div><button className="text-button" onClick={()=>setActive('Lançamentos')}>Ver todos <span>→</span></button></div><TransactionTable items={filtered.slice(0,5)} onDelete={removeTransaction}/></section>
        </>: active==='Lançamentos'?<section className="panel transactions-panel"><div className="panel-heading"><div><h2>Todos os lançamentos</h2><p>Receitas e despesas do mês selecionado</p></div><div className="search-box"><Search size={16}/><input placeholder="Buscar lançamento..." value={query} onChange={e=>setQuery(e.target.value)}/></div></div><TransactionTable items={filtered} onDelete={removeTransaction}/></section>
        :<section className="panel coming-soon"><div className="coming-icon"><ChartNoAxesCombined size={28}/></div><h2>{active} está no planejamento</h2><p>Este módulo será conectado aos lançamentos e ao orçamento familiar nas próximas etapas.</p><button className="primary-button" onClick={()=>setShowModal(true)} disabled={loadingData||(!familyId&&!demoMode)}><Plus size={18}/> Adicionar lançamento</button></section>}
        <footer>© 2026 Family Finance <span>Feito para cuidar do que importa.</span></footer>
      </div>
    </main>
    {showModal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowModal(false)}}><form className="modal" onSubmit={addTransaction}><div className="modal-head"><div><h2>Novo lançamento</h2><p>Registre uma movimentação da família.</p></div><button type="button" className="icon-button" onClick={()=>setShowModal(false)}><X/></button></div><div className="type-switch"><button type="button" className={form.type==='expense'?'active expense':''} onClick={()=>setForm({...form,type:'expense'})}>Despesa</button><button type="button" className={form.type==='income'?'active income':''} onClick={()=>setForm({...form,type:'income'})}>Receita</button></div><label>Descrição<input required placeholder="Ex.: Compra no mercado" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Valor (R$)<input required inputMode="decimal" placeholder="0,00" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/></label><div className="form-row"><label>Categoria<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.filter(c=>form.type==='income'?['Salário','Renda extra','Outros'].includes(c):!['Salário','Renda extra'].includes(c)).map(c=><option key={c}>{c}</option>)}</select></label><label>Data<input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label></div><label>Forma de pagamento<select value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>{['Pix','Dinheiro','Débito','Cartão','Transferência','Boleto'].map(x=><option key={x}>{x}</option>)}</select></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setShowModal(false)}>Cancelar</button><button className="primary-button" type="submit" disabled={loadingData||(!familyId&&!demoMode)}>Salvar lançamento</button></div></form></div>}
  </div>;
}

function toTransaction(row:TransactionRow):Transaction {
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    date: row.transaction_date,
    amount: Number(row.amount),
    type: row.type,
    method: row.payment_method,
  };
}

function TransactionTable({items,onDelete}:{items:Transaction[],onDelete:(id:string)=>void|Promise<void>}) {
  const iconFor=(c:string)=>c==='Moradia'?Home:c==='Alimentação'?ShoppingCart:c==='Transporte'?Car:c==='Saúde'?HeartPulse:c==='Educação'?GraduationCap:Wallet;
  if(!items.length)return <div className="empty-table">Nenhum lançamento encontrado neste período.</div>;
  return <div className="table-scroll"><table><thead><tr><th>DESCRIÇÃO</th><th>CATEGORIA</th><th>DATA</th><th>FORMA</th><th>VALOR</th><th/></tr></thead><tbody>{items.map(t=>{const Icon=iconFor(t.category);return <tr key={t.id}><td><div className="transaction-name"><span className={`transaction-icon ${t.type}`}><Icon size={17}/></span><b>{t.description}</b></div></td><td><span className="category-tag">{t.category}</span></td><td>{new Date(t.date+'T12:00:00').toLocaleDateString('pt-BR')}</td><td>{t.method}</td><td className={t.type==='income'?'amount-in':'amount-out'}>{t.type==='income'?'+':'−'} {money(t.amount)}</td><td><button className="delete-button" title="Excluir" onClick={()=>onDelete(t.id)}><Trash2 size={15}/></button></td></tr>})}</tbody></table></div>;
}
