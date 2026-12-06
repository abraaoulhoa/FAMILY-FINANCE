'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight, Bell, CalendarDays, Camera, Car, Check, CreditCard, FileDown,
  Filter, GraduationCap, HeartPulse, Home, LayoutDashboard, LogOut, Menu, Pause,
  Pencil, PiggyBank, Play, Plus, Search, Settings, ShoppingCart, Target, Trash2,
  TrendingDown, TrendingUp, Wallet, X
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from 'recharts';
import { allowedEmails, isAllowedGoogleUser } from '@/lib/auth';
import PluggyIntegration from '@/app/components/pluggy-integration';
import type {
  PaymentCardRow, RecurringBillRow, SavingsGoalRow, TransactionRow
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

type Transaction = {
  id: string;
  description: string;
  category: string;
  date: string;
  amount: number;
  type: 'income' | 'expense';
  method: string;
  cardId: string | null;
  isPending: boolean;
  isTransfer: boolean;
};

type CardForm = {
  name: string;
  brand: string;
  lastFour: string;
  creditLimit: string;
  closingDay: string;
  dueDay: string;
};

type BillForm = {
  description: string;
  category: string;
  amount: string;
  dueDay: string;
  paymentMethod: string;
};

type GoalForm = {
  title: string;
  targetAmount: string;
  currentAmount: string;
  targetDate: string;
};

type ModalType = 'transaction' | 'card' | 'bill' | 'goal' | null;
type PageName =
  | 'Visão geral'
  | 'Lançamentos'
  | 'Cartões'
  | 'Contas recorrentes'
  | 'Metas'
  | 'Relatórios'
  | 'Configurações';

const defaultCategories = [
  'Moradia', 'Alimentação', 'Contas da casa', 'Transporte', 'Combustível', 'Saúde',
  'Educação', 'Lazer', 'Compras', 'Vestuário', 'Assinaturas', 'Pets', 'Impostos',
  'Viagem', 'Cuidados pessoais', 'Investimentos', 'Salário', 'Renda extra',
  'Benefícios', 'Reembolso', 'Vendas', 'Transferência', 'Outros'
];
const defaultPaymentMethods = ['Pix', 'Dinheiro', 'Débito', 'Cartão', 'Cartão de débito', 'Cartão de crédito', 'Transferência', 'TED/DOC', 'Boleto', 'Débito automático', 'Cheque', 'Carteira digital', 'Outro'];
const chartColors = ['#2878D0', '#55A6E8', '#80C5F2', '#163F70', '#9BBFE5', '#B9D7F3'];
const profileImageBucket = 'family-profile-images';
const profileImageMaxSize = 5 * 1024 * 1024;
const profileImageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const currentMonth = () => today().slice(0, 7);
const parseAmount = (value: string) => {
  const normalized = value.includes(',')
    ? value.replace(/\./g, '').replace(',', '.')
    : value;
  return Number(normalized);
};
const formatDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR');

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    description: row.description,
    category: row.category,
    date: row.transaction_date,
    amount: Number(row.amount),
    type: row.type,
    method: row.payment_method,
    cardId: row.card_id,
    isPending: row.is_pending,
    isTransfer: row.is_transfer,
  };
}

function getProfileImagePath(path: unknown, ownerType: 'families' | 'users', ownerId: string): string | null {
  if (typeof path !== 'string') return null;
  const prefix = `${ownerType}/${ownerId}/`;
  if (!path.startsWith(prefix)) return null;
  return /^avatar-[0-9a-f-]+\.(jpg|png|webp)$/i.test(path.slice(prefix.length)) ? path : null;
}

async function createProfileImageUrl(client: NonNullable<typeof supabase>, path: string): Promise<string> {
  const { data, error } = await client.storage.from(profileImageBucket).createSignedUrl(path, 60 * 60 * 24 * 7);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

function PhotoAvatar({ src, initials, label, className }: {
  src: string | null;
  initials: string;
  label: string;
  className: string;
}) {
  return (
    <span
      className={`${className} photo-avatar`}
      role="img"
      aria-label={label}
      style={src ? { backgroundImage: `url("${src}")` } : undefined}
    >
      {!src && initials}
    </span>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [cards, setCards] = useState<PaymentCardRow[]>([]);
  const [bills, setBills] = useState<RecurringBillRow[]>([]);
  const [goals, setGoals] = useState<SavingsGoalRow[]>([]);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [familyName, setFamilyName] = useState('Minha família');
  const [familyAvatarPath, setFamilyAvatarPath] = useState<string | null>(null);
  const [familyAvatarUrl, setFamilyAvatarUrl] = useState<string | null>(null);
  const [settingsName, setSettingsName] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userDisplayName, setUserDisplayName] = useState('');
  const [settingsDisplayName, setSettingsDisplayName] = useState('');
  const [userAvatarPath, setUserAvatarPath] = useState<string | null>(null);
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [settingsMessage, setSettingsMessage] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState<'family' | 'user' | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [cloudStatus, setCloudStatus] = useState('Conectando...');
  const [month, setMonth] = useState(currentMonth);
  const [active, setActive] = useState<PageName>('Visão geral');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [showModal, setShowModal] = useState<ModalType>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [customMethods, setCustomMethods] = useState<string[]>([]);
  const [newOption, setNewOption] = useState('');
  const [newOptionType, setNewOptionType] = useState<'category' | 'method'>('category');
  const categories = useMemo(() => [...defaultCategories, ...customCategories], [customCategories]);
  const paymentMethods = useMemo(() => [...defaultPaymentMethods, ...customMethods], [customMethods]);

  useEffect(() => {
    try {
      setCustomCategories(JSON.parse(localStorage.getItem('family-finance:categories') || '[]'));
      setCustomMethods(JSON.parse(localStorage.getItem('family-finance:payment-methods') || '[]'));
    } catch { /* Ignore invalid local preferences. */ }
  }, []);

  function addCustomOption(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = newOption.trim();
    if (!value) return;
    const defaults = newOptionType === 'category' ? defaultCategories : defaultPaymentMethods;
    const custom = newOptionType === 'category' ? customCategories : customMethods;
    if ([...defaults, ...custom].some(item => item.toLocaleLowerCase('pt-BR') === value.toLocaleLowerCase('pt-BR'))) {
      setDashboardError('Essa opção já existe.');
      return;
    }
    const updated = [...custom, value];
    if (newOptionType === 'category') {
      setCustomCategories(updated);
      localStorage.setItem('family-finance:categories', JSON.stringify(updated));
    } else {
      setCustomMethods(updated);
      localStorage.setItem('family-finance:payment-methods', JSON.stringify(updated));
    }
    setNewOption('');
    setDashboardError('');
  }

  const [transactionForm, setTransactionForm] = useState({
    description: '',
    amount: '',
    type: 'expense' as 'income' | 'expense',
    category: 'Alimentação',
    date: today(),
    method: 'Pix',
    cardId: '',
  });
  const [cardForm, setCardForm] = useState<CardForm>({
    name: '', brand: 'Visa', lastFour: '', creditLimit: '', closingDay: '1', dueDay: '10'
  });
  const [billForm, setBillForm] = useState<BillForm>({
    description: '', category: 'Contas da casa', amount: '', dueDay: '10', paymentMethod: 'Pix'
  });
  const [goalForm, setGoalForm] = useState<GoalForm>({
    title: '', targetAmount: '', currentAmount: '0', targetDate: ''
  });

  useEffect(() => {
    const client = supabase;
    if (!client) {
      router.replace('/login?error=setup');
      return;
    }
    const supabaseClient = client;

    let activeEffect = true;
    async function loadFamilyData() {
      setLoadingData(true);
      setDashboardError('');
      const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
      if (!activeEffect) return;
      if (userError || !user?.email) {
        router.replace(userError?.name === 'AuthSessionMissingError' ? '/login' : '/login?error=session');
        return;
      }
      if (!isAllowedGoogleUser(user.email, user.app_metadata.provider)) {
        router.replace('/login?error=not-allowed');
        return;
      }

      setUserEmail(user.email.trim().toLowerCase());
      setUserId(user.id);
      const providerDisplayName = user.user_metadata.full_name ?? user.user_metadata.name;
      const defaultDisplayName = typeof providerDisplayName === 'string' && providerDisplayName.trim()
        ? providerDisplayName.trim()
        : user.email.split('@')[0];
      setCloudStatus('Supabase autenticado');

      const { data: membership, error: membershipError } = await supabaseClient
        .from('family_members')
        .select('family_id')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!activeEffect) return;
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

      const id = membership.family_id;
      setFamilyId(id);
      const [profileResult, familyResult, transactionResult, cardResult, billResult, goalResult, connectionResult] = await Promise.all([
        supabaseClient.from('family_profiles').select('display_name, avatar_path')
          .eq('family_id', id).eq('user_id', user.id).maybeSingle(),
        supabaseClient.from('families').select('name, avatar_path').eq('id', id).maybeSingle(),
        supabaseClient.from('transactions').select('*').eq('family_id', id)
          .order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
        supabaseClient.from('payment_cards').select('*').eq('family_id', id).order('created_at', { ascending: true }),
        supabaseClient.from('recurring_bills').select('*').eq('family_id', id).order('due_day', { ascending: true }),
        supabaseClient.from('savings_goals').select('*').eq('family_id', id).order('created_at', { ascending: false }),
        supabaseClient.from('financial_connections').select('id, last_synced_at').eq('family_id', id),
      ]);
      if (!activeEffect) return;

      let profile = profileResult.data;
      let profileError = profileResult.error;
      if (!profileError && !profile) {
        const createdProfile = await supabaseClient.from('family_profiles').insert({
          user_id: user.id,
          family_id: id,
          display_name: defaultDisplayName,
        }).select('display_name, avatar_path').single();
        profile = createdProfile.data;
        profileError = createdProfile.error;
      }
      if (!activeEffect) return;
      if (profileError) {
        setDashboardError(`Não foi possível carregar seu perfil: ${profileError.message}`);
      }
      const displayName = profile?.display_name ?? defaultDisplayName;
      const profileImagePath = getProfileImagePath(profile?.avatar_path, 'users', user.id);
      setUserDisplayName(displayName);
      setSettingsDisplayName(displayName);
      setUserAvatarPath(profileImagePath);

      if (familyResult.error) {
        setDashboardError(`Não foi possível carregar as configurações da família: ${familyResult.error.message}`);
      } else if (familyResult.data) {
        setFamilyName(familyResult.data.name);
        setSettingsName(familyResult.data.name);
        const path = getProfileImagePath(familyResult.data.avatar_path, 'families', id);
        setFamilyAvatarPath(path);
        try {
          const [userUrl, familyUrl] = await Promise.all([
            profileImagePath ? createProfileImageUrl(supabaseClient, profileImagePath) : Promise.resolve(null),
            path ? createProfileImageUrl(supabaseClient, path) : Promise.resolve(null),
          ]);
          if (!activeEffect) return;
          setUserAvatarUrl(userUrl);
          setFamilyAvatarUrl(familyUrl);
        } catch (photoError) {
          if (activeEffect) {
            setDashboardError(photoError instanceof Error
              ? `Não foi possível carregar as fotos: ${photoError.message}`
              : 'Não foi possível carregar as fotos do perfil e da família.');
          }
        }
      }
      if (transactionResult.error) {
        setDashboardError(`Não foi possível carregar os lançamentos: ${transactionResult.error.message}`);
      } else {
        setTransactions((transactionResult.data ?? []).map(toTransaction));
      }
      if (cardResult.error) {
        setDashboardError(`Não foi possível carregar os cartões. Execute a migração do módulo financeiro no Supabase: ${cardResult.error.message}`);
      } else {
        setCards(cardResult.data ?? []);
      }
      if (billResult.error) {
        setDashboardError(`Não foi possível carregar as contas recorrentes. Execute a migração do módulo financeiro no Supabase: ${billResult.error.message}`);
      } else {
        setBills(billResult.data ?? []);
      }
      if (goalResult.error) {
        setDashboardError(`Não foi possível carregar as metas. Execute a migração do módulo financeiro no Supabase: ${goalResult.error.message}`);
      } else {
        setGoals(goalResult.data ?? []);
      }
      if (connectionResult.error) {
        setDashboardError(`Não foi possível carregar as conexões financeiras. Execute supabase-pluggy.sql: ${connectionResult.error.message}`);
      }

      const hasDataError = [profileError, familyResult.error, transactionResult.error, cardResult.error, billResult.error, goalResult.error, connectionResult.error]
        .some(Boolean);
      setCloudStatus(hasDataError ? 'Conexão parcial' : 'Supabase conectado');
      setLoadingData(false);

      const staleAfter = Date.now() - 6 * 60 * 60 * 1000;
      const hasStaleConnection = (connectionResult.data ?? []).some(connection => {
        const lastSynced = connection.last_synced_at ? Date.parse(connection.last_synced_at) : NaN;
        return !Number.isFinite(lastSynced) || lastSynced < staleAfter;
      });
      if (!hasDataError && hasStaleConnection) {
        void (async () => {
          setCloudStatus('Atualizando bancos...');
          try {
            const response = await fetch('/api/pluggy/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({}),
            });
            const result = await response.json() as { error?: string };
            if (!response.ok) throw new Error(result.error || 'Não foi possível sincronizar os bancos.');
            const [updatedTransactions, updatedCards] = await Promise.all([
              supabaseClient.from('transactions').select('*').eq('family_id', id)
                .order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
              supabaseClient.from('payment_cards').select('*').eq('family_id', id).order('created_at', { ascending: true }),
            ]);
            if (!activeEffect) return;
            if (updatedTransactions.error) throw new Error(updatedTransactions.error.message);
            if (updatedCards.error) throw new Error(updatedCards.error.message);
            setTransactions((updatedTransactions.data ?? []).map(toTransaction));
            setCards(updatedCards.data ?? []);
            setCloudStatus('Supabase conectado');
          } catch (syncError) {
            if (!activeEffect) return;
            setDashboardError(syncError instanceof Error
              ? `Não foi possível atualizar as contas conectadas: ${syncError.message}`
              : 'Não foi possível atualizar as contas conectadas.');
            setCloudStatus('Conexão parcial');
          }
        })();
      }
    }
    void loadFamilyData();

    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.replace('/login');
      } else if (session.user.email && isAllowedGoogleUser(session.user.email, session.user.app_metadata.provider)) {
        setUserEmail(session.user.email.trim().toLowerCase());
        setUserId(session.user.id);
      } else {
        router.replace('/login?error=not-allowed');
      }
    });

    return () => {
      activeEffect = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const visible = useMemo(
    () => transactions.filter(transaction => transaction.date.startsWith(month)),
    [transactions, month]
  );
  const visibleFinancial = visible.filter(transaction => !transaction.isTransfer);
  const income = visibleFinancial.filter(transaction => transaction.type === 'income').reduce((sum, item) => sum + item.amount, 0);
  const expenses = visibleFinancial.filter(transaction => transaction.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
  const balance = income - expenses;
  const [monthYear, monthNumber] = month.split('-').map(Number);
  const previousMonth = new Date(monthYear, monthNumber - 2, 1).toISOString().slice(0, 7);
  const previousTransactions = transactions.filter(transaction => transaction.date.startsWith(previousMonth) && !transaction.isTransfer);
  const previousIncome = previousTransactions.filter(transaction => transaction.type === 'income').reduce((sum, item) => sum + item.amount, 0);
  const previousExpenses = previousTransactions.filter(transaction => transaction.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
  const previousBalance = previousIncome - previousExpenses;
  const selectedMonthIsCurrent = month === currentMonth();
  const billAlerts = selectedMonthIsCurrent ? bills.filter(bill => {
    if (!bill.is_active || bill.last_paid_date?.startsWith(month)) return false;
    const due = dueDateForMonth(month, bill.due_day);
    return due >= today() && due <= dueDateOffset(7);
  }) : [];
  const overdueBills = selectedMonthIsCurrent ? bills.filter(bill => bill.is_active && !bill.last_paid_date?.startsWith(month)
    && dueDateForMonth(month, bill.due_day) < today()) : [];
  const cardAlerts = cards.map(card => {
    const used = transactions.filter(item => item.cardId === card.id && item.type === 'expense'
      && !item.isTransfer && item.date.startsWith(month))
      .reduce((sum, item) => sum + item.amount, 0);
    return { card, used, percent: card.credit_limit > 0 ? used / card.credit_limit * 100 : 0 };
  }).filter(item => item.percent >= 80);
  const selectedYear = Number(month.slice(0, 4));
  const yearlyTransactions = transactions.filter(transaction => transaction.date.startsWith(String(selectedYear)) && !transaction.isTransfer);
  const yearlyIncome = yearlyTransactions.filter(transaction => transaction.type === 'income').reduce((sum, item) => sum + item.amount, 0);
  const yearlyExpenses = yearlyTransactions.filter(transaction => transaction.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
  const yearlySavings = yearlyIncome - yearlyExpenses;
  const monthlySavings = Array.from({ length: 12 }, (_, index) => {
    const key = `${selectedYear}-${String(index + 1).padStart(2, '0')}`;
    const items = transactions.filter(transaction => transaction.date.startsWith(key) && !transaction.isTransfer);
    const received = items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.amount, 0);
    const spent = items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0);
    return { name: new Date(selectedYear, index, 1).toLocaleDateString('pt-BR', { month: 'short' }), value: received - spent };
  });
  const filtered = visible.filter(transaction => {
    const matchesText = `${transaction.description} ${transaction.category} ${transaction.method}`
      .toLowerCase().includes(query.toLowerCase());
    return matchesText && (typeFilter === 'all' || transaction.type === typeFilter);
  });
  const categoryData = categories.map(category => ({
    name: category,
    value: visibleFinancial.filter(transaction => transaction.type === 'expense' && transaction.category === category)
      .reduce((sum, item) => sum + item.amount, 0),
  })).filter(item => item.value > 0).sort((a, b) => b.value - a.value);
  const chartData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${month}-01T12:00:00`);
    date.setMonth(date.getMonth() + index - 5);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const items = transactions.filter(transaction => transaction.date.startsWith(key) && !transaction.isTransfer);
    return {
      month: date.toLocaleDateString('pt-BR', { month: 'short' }),
      receitas: items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.amount, 0),
      despesas: items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0),
    };
  });
  const pageDate = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
  }).toLocaleUpperCase('pt-BR');

  function openTransaction(transaction?: Transaction) {
    setEditingId(transaction?.id ?? null);
    setTransactionForm(transaction ? {
      description: transaction.description,
      amount: transaction.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
      type: transaction.type,
      category: transaction.category,
      date: transaction.date,
      method: transaction.method,
      cardId: transaction.cardId ?? '',
    } : {
      description: '', amount: '', type: 'expense', category: 'Alimentação',
      date: today(), method: 'Pix', cardId: ''
    });
    setDashboardError('');
    setShowModal('transaction');
  }

  function openCard(card?: PaymentCardRow) {
    setEditingId(card?.id ?? null);
    setCardForm(card ? {
      name: card.name, brand: card.brand, lastFour: card.last_four ?? '',
      creditLimit: String(card.credit_limit), closingDay: String(card.closing_day), dueDay: String(card.due_day)
    } : { name: '', brand: 'Visa', lastFour: '', creditLimit: '', closingDay: '1', dueDay: '10' });
    setDashboardError('');
    setShowModal('card');
  }

  function openBill(bill?: RecurringBillRow) {
    setEditingId(bill?.id ?? null);
    setBillForm(bill ? {
      description: bill.description, category: bill.category, amount: String(bill.amount),
      dueDay: String(bill.due_day), paymentMethod: bill.payment_method
    } : { description: '', category: 'Contas da casa', amount: '', dueDay: '10', paymentMethod: 'Pix' });
    setDashboardError('');
    setShowModal('bill');
  }

  function openGoal(goal?: SavingsGoalRow) {
    setEditingId(goal?.id ?? null);
    setGoalForm(goal ? {
      title: goal.title, targetAmount: String(goal.target_amount),
      currentAmount: String(goal.current_amount), targetDate: goal.target_date ?? ''
    } : { title: '', targetAmount: '', currentAmount: '0', targetDate: '' });
    setDashboardError('');
    setShowModal('goal');
  }

  async function saveTransaction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = parseAmount(transactionForm.amount);
    if (!transactionForm.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      setDashboardError('Informe uma descrição e um valor maior que zero.');
      return;
    }
    if (!supabase || !familyId || !userId) {
      setDashboardError('Não foi possível salvar: a conta não está vinculada a uma família.');
      return;
    }

    setSaving(true);
    const payload = {
      family_id: familyId,
      created_by: userId,
      description: transactionForm.description.trim(),
      category: transactionForm.category,
      type: transactionForm.type,
      amount,
      transaction_date: transactionForm.date,
      payment_method: transactionForm.method,
      card_id: transactionForm.method === 'Cartão' ? transactionForm.cardId || null : null,
    };
    const result = editingId
      ? await supabase.from('transactions').update(payload).eq('id', editingId)
        .eq('family_id', familyId).select().single()
      : await supabase.from('transactions').insert(payload).select().single();
    setSaving(false);
    if (result.error) {
      setDashboardError(`Não foi possível salvar o lançamento: ${result.error.message}`);
      return;
    }

    const saved = toTransaction(result.data);
    setTransactions(previous => editingId
      ? previous.map(item => item.id === saved.id ? saved : item)
      : [saved, ...previous]);
    closeModal();
  }

  async function saveCard(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const creditLimit = parseAmount(cardForm.creditLimit || '0');
    const closingDay = Number(cardForm.closingDay);
    const dueDay = Number(cardForm.dueDay);
    if (!cardForm.name.trim() || !Number.isFinite(creditLimit) || creditLimit < 0
      || closingDay < 1 || closingDay > 31 || dueDay < 1 || dueDay > 31
      || (cardForm.lastFour && !/^\d{4}$/.test(cardForm.lastFour))) {
      setDashboardError('Confira o nome, o limite, os dias de fechamento/vencimento e os quatro últimos dígitos.');
      return;
    }
    if (!supabase || !familyId) return;
    setSaving(true);
    const payload = {
      family_id: familyId, name: cardForm.name.trim(), brand: cardForm.brand,
      last_four: cardForm.lastFour || null, credit_limit: creditLimit, closing_day: closingDay, due_day: dueDay
    };
    const result = editingId
      ? await supabase.from('payment_cards').update(payload).eq('id', editingId).eq('family_id', familyId).select().single()
      : await supabase.from('payment_cards').insert(payload).select().single();
    setSaving(false);
    if (result.error) {
      setDashboardError(`Não foi possível salvar o cartão: ${result.error.message}`);
      return;
    }
    setCards(previous => editingId
      ? previous.map(item => item.id === result.data.id ? result.data : item)
      : [...previous, result.data]);
    closeModal();
  }

  async function saveBill(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = parseAmount(billForm.amount);
    const dueDay = Number(billForm.dueDay);
    if (!billForm.description.trim() || !Number.isFinite(amount) || amount <= 0 || dueDay < 1 || dueDay > 31) {
      setDashboardError('Informe a descrição, um valor maior que zero e um vencimento entre 1 e 31.');
      return;
    }
    if (!supabase || !familyId) return;
    setSaving(true);
    const payload = {
      family_id: familyId, description: billForm.description.trim(), category: billForm.category,
      amount, due_day: dueDay, payment_method: billForm.paymentMethod
    };
    const result = editingId
      ? await supabase.from('recurring_bills').update(payload).eq('id', editingId)
        .eq('family_id', familyId).select().single()
      : await supabase.from('recurring_bills').insert(payload).select().single();
    setSaving(false);
    if (result.error) {
      setDashboardError(`Não foi possível salvar a conta recorrente: ${result.error.message}`);
      return;
    }
    setBills(previous => editingId
      ? previous.map(item => item.id === result.data.id ? result.data : item)
      : [...previous, result.data].sort((a, b) => a.due_day - b.due_day));
    closeModal();
  }

  async function saveGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetAmount = parseAmount(goalForm.targetAmount);
    const currentAmount = parseAmount(goalForm.currentAmount || '0');
    if (!goalForm.title.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0
      || !Number.isFinite(currentAmount) || currentAmount < 0) {
      setDashboardError('Informe um nome, uma meta maior que zero e um saldo não negativo.');
      return;
    }
    if (!supabase || !familyId) return;
    setSaving(true);
    const payload = {
      family_id: familyId, title: goalForm.title.trim(), target_amount: targetAmount,
      current_amount: currentAmount, target_date: goalForm.targetDate || null
    };
    const result = editingId
      ? await supabase.from('savings_goals').update(payload).eq('id', editingId)
        .eq('family_id', familyId).select().single()
      : await supabase.from('savings_goals').insert(payload).select().single();
    setSaving(false);
    if (result.error) {
      setDashboardError(`Não foi possível salvar a meta: ${result.error.message}`);
      return;
    }
    setGoals(previous => editingId
      ? previous.map(item => item.id === result.data.id ? result.data : item)
      : [result.data, ...previous]);
    closeModal();
  }

  async function removeTransaction(id: string) {
    if (!window.confirm('Excluir este lançamento?')) return;
    if (!supabase || !familyId) return;
    const { data, error } = await supabase.from('transactions').delete()
      .eq('id', id).eq('family_id', familyId).select('id').single();
    if (error) {
      setDashboardError(`Não foi possível excluir o lançamento: ${error.message}`);
      return;
    }
    if (data) setTransactions(previous => previous.filter(item => item.id !== id));
  }

  async function removeCard(card: PaymentCardRow) {
    if (!window.confirm(`Excluir o cartão "${card.name}"? Lançamentos associados serão mantidos sem vínculo ao cartão.`)) return;
    if (!supabase || !familyId) return;
    const { error } = await supabase.from('payment_cards').delete().eq('id', card.id).eq('family_id', familyId);
    if (error) {
      setDashboardError(`Não foi possível excluir o cartão: ${error.message}`);
      return;
    }
    setCards(previous => previous.filter(item => item.id !== card.id));
    setTransactions(previous => previous.map(item => item.cardId === card.id ? { ...item, cardId: null } : item));
  }

  async function removeBill(bill: RecurringBillRow) {
    if (!window.confirm(`Excluir a conta recorrente "${bill.description}"?`)) return;
    if (!supabase || !familyId) return;
    const { error } = await supabase.from('recurring_bills').delete().eq('id', bill.id).eq('family_id', familyId);
    if (error) {
      setDashboardError(`Não foi possível excluir a conta recorrente: ${error.message}`);
      return;
    }
    setBills(previous => previous.filter(item => item.id !== bill.id));
  }

  async function removeGoal(goal: SavingsGoalRow) {
    if (!window.confirm(`Excluir a meta "${goal.title}"?`)) return;
    if (!supabase || !familyId) return;
    const { error } = await supabase.from('savings_goals').delete().eq('id', goal.id).eq('family_id', familyId);
    if (error) {
      setDashboardError(`Não foi possível excluir a meta: ${error.message}`);
      return;
    }
    setGoals(previous => previous.filter(item => item.id !== goal.id));
  }

  async function toggleBill(bill: RecurringBillRow) {
    if (!supabase || !familyId) return;
    const { data, error } = await supabase.from('recurring_bills').update({ is_active: !bill.is_active })
      .eq('id', bill.id).eq('family_id', familyId).select().single();
    if (error) {
      setDashboardError(`Não foi possível atualizar a conta: ${error.message}`);
      return;
    }
    setBills(previous => previous.map(item => item.id === data.id ? data : item));
  }

  async function payBill(bill: RecurringBillRow) {
    if (!supabase || !familyId) return;
    if (month !== currentMonth()) {
      setDashboardError('Selecione o mês atual para registrar o pagamento desta conta.');
      return;
    }
    if (bill.last_paid_date?.startsWith(month)) {
      setDashboardError('Esta conta já foi marcada como paga neste mês.');
      return;
    }
    if (!window.confirm(`Registrar o pagamento de ${money(bill.amount)} para "${bill.description}"? Isso também criará uma despesa nos lançamentos.`)) return;
    setSaving(true);
    const { data: transactionId, error } = await supabase.rpc('pay_recurring_bill', {
      target_bill: bill.id,
      paid_on: today(),
    });
    setSaving(false);
    if (error) {
      setDashboardError(`Não foi possível registrar o pagamento: ${error.message}`);
      return;
    }

    const { data: row, error: loadError } = await supabase.from('transactions').select('*')
      .eq('id', transactionId).eq('family_id', familyId).single();
    if (loadError) {
      setDashboardError(`Pagamento registrado, mas não foi possível atualizar a lista de lançamentos: ${loadError.message}`);
    } else {
      setTransactions(previous => [toTransaction(row), ...previous]);
      setDashboardError('');
    }
    setBills(previous => previous.map(item => item.id === bill.id ? { ...item, last_paid_date: today() } : item));
  }

  async function saveFamilySettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsMessage('');
    const name = settingsName.trim();
    if (!name) {
      setDashboardError('Informe o nome da família.');
      return;
    }
    if (!supabase || !familyId) return;
    setSaving(true);
    const { error } = await supabase.from('families').update({ name }).eq('id', familyId).select('id').single();
    setSaving(false);
    if (error) {
      setDashboardError(`Não foi possível salvar as configurações: ${error.message}`);
      return;
    }
    setFamilyName(name);
    setSettingsMessage('As informações da família foram salvas.');
    setDashboardError('');
  }

  async function saveUserSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsMessage('');
    const name = settingsDisplayName.trim();
    if (!name) {
      setDashboardError('Informe seu nome.');
      return;
    }
    if (!supabase || !userId || !familyId) return;
    setSaving(true);
    const { error } = await supabase.from('family_profiles').update({
      display_name: name,
      updated_at: new Date().toISOString(),
    }).eq('user_id', userId).eq('family_id', familyId).select('user_id').single();
    setSaving(false);
    if (error) {
      setDashboardError(`Não foi possível salvar seu perfil: ${error.message}`);
      return;
    }
    setUserDisplayName(name);
    setSettingsDisplayName(name);
    setSettingsMessage('Seu perfil foi atualizado.');
    setDashboardError('');
  }

  async function uploadSettingsPhoto(target: 'family' | 'user', file: File) {
    if (!supabase || !familyId || !userId) return;
    setSettingsMessage('');
    const extension = profileImageExtensions[file.type];
    if (!extension) {
      setDashboardError('Use uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > profileImageMaxSize) {
      setDashboardError('A imagem deve ter no máximo 5 MB.');
      return;
    }

    const client = supabase;
    const ownerId = target === 'family' ? familyId : userId;
    const ownerType = target === 'family' ? 'families' : 'users';
    const path = `${ownerType}/${ownerId}/avatar-${crypto.randomUUID()}.${extension}`;
    const previousPath = target === 'family' ? familyAvatarPath : userAvatarPath;
    setUploadingPhoto(target);
    setDashboardError('');
    setSettingsMessage('');

    try {
      const { error: uploadError } = await client.storage.from(profileImageBucket).upload(path, file, {
        cacheControl: '86400',
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw new Error(uploadError.message);

      const updateResult = target === 'family'
        ? await client.from('families').update({ avatar_path: path }).eq('id', familyId).select('id').single()
        : await client.from('family_profiles').update({
          avatar_path: path,
          updated_at: new Date().toISOString(),
        }).eq('user_id', userId).eq('family_id', familyId).select('user_id').single();
      if (updateResult.error) {
        const { error: cleanupError } = await client.storage.from(profileImageBucket).remove([path]);
        const cleanupMessage = cleanupError ? ` A imagem enviada também não pôde ser removida: ${cleanupError.message}` : '';
        throw new Error(`${updateResult.error.message}.${cleanupMessage}`);
      }

      if (target === 'family') setFamilyAvatarPath(path);
      else setUserAvatarPath(path);

      let imageUrl: string;
      try {
        imageUrl = await createProfileImageUrl(client, path);
      } catch (photoError) {
        throw new Error(`A foto foi salva, mas não pôde ser exibida: ${photoError instanceof Error ? photoError.message : 'erro desconhecido.'}`);
      }

      if (target === 'family') setFamilyAvatarUrl(imageUrl);
      else setUserAvatarUrl(imageUrl);

      if (previousPath && previousPath !== path) {
        const { error: removeError } = await client.storage.from(profileImageBucket).remove([previousPath]);
        if (removeError) {
          setDashboardError(`A foto foi atualizada, mas a imagem anterior não pôde ser removida: ${removeError.message}`);
          return;
        }
      }
      setSettingsMessage(target === 'family' ? 'Foto da família atualizada.' : 'Sua foto foi atualizada.');
    } catch (photoError) {
      setDashboardError(photoError instanceof Error
        ? `Não foi possível atualizar a foto: ${photoError.message}`
        : 'Não foi possível atualizar a foto.');
    } finally {
      setUploadingPhoto(null);
    }
  }

  async function createInvite() {
    if (!supabase || !familyId) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('create_family_invite', { target_family: familyId });
    setSaving(false);
    if (error) setDashboardError(`Não foi possível gerar o convite: ${error.message}`);
    else { setInviteCode(data); setDashboardError(''); }
  }

  async function signOut() {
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

  function closeModal() {
    setShowModal(null);
    setEditingId(null);
    setDashboardError('');
  }

  function exportReport() {
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = [
      ['Data', 'Descrição', 'Tipo', 'Categoria', 'Forma de pagamento', 'Valor'],
      ...filtered.map(item => [
        formatDate(item.date), item.description,
        item.type === 'income' ? 'Receita' : 'Despesa',
        item.category, item.method, item.amount.toFixed(2).replace('.', ',')
      ])
    ];
    const content = `\uFEFF${rows.map(row => row.map(escapeCell).join(';')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `family-finance-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const nav: { name: PageName; icon: typeof LayoutDashboard }[] = [
    { name: 'Visão geral', icon: LayoutDashboard },
    { name: 'Lançamentos', icon: ArrowLeftRight },
    { name: 'Cartões', icon: CreditCard },
    { name: 'Contas recorrentes', icon: CalendarDays },
    { name: 'Metas', icon: Target },
    { name: 'Relatórios', icon: TrendingUp },
  ];
  const accountColor = userEmail === allowedEmails[0] ? 'account-green' : 'account-purple';
  const familyInitial = familyName.trim().charAt(0).toUpperCase() || 'F';
  const userInitial = userDisplayName.trim().charAt(0).toUpperCase() || userEmail?.[0].toUpperCase() || 'U';

  async function reloadFinancialData() {
    if (!supabase || !familyId) return;
    const [transactionResult, cardResult] = await Promise.all([
      supabase.from('transactions').select('*').eq('family_id', familyId)
        .order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('payment_cards').select('*').eq('family_id', familyId).order('created_at', { ascending: true }),
    ]);
    if (transactionResult.error) {
      setDashboardError(`Não foi possível atualizar os lançamentos: ${transactionResult.error.message}`);
      return;
    }
    if (cardResult.error) {
      setDashboardError(`Não foi possível atualizar os cartões: ${cardResult.error.message}`);
      return;
    }
    setTransactions((transactionResult.data ?? []).map(toTransaction));
    setCards(cardResult.data ?? []);
    setDashboardError('');
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-icon"><Wallet size={22} /></div>
          <div><strong>family finance</strong><small>GESTÃO FAMILIAR</small></div>
          <button type="button" className="close-mobile" aria-label="Fechar menu" onClick={() => setMobileOpen(false)}><X /></button>
        </div>
        <button type="button" className="family-switch" onClick={() => { setActive('Configurações'); setMobileOpen(false); }}>
          <PhotoAvatar src={familyAvatarUrl} initials={familyInitial} label={`Foto de ${familyName}`} className="avatar" />
          <span><b>{familyName}</b><small>Orçamento compartilhado</small></span>
          <Settings size={16} />
        </button>
        <span className="nav-label">MENU PRINCIPAL</span>
        <nav>
          {nav.map(item => {
            const Icon = item.icon;
            return (
              <button type="button" key={item.name} className={`nav-item ${active === item.name ? 'selected' : ''}`}
                onClick={() => { setActive(item.name); setMobileOpen(false); }}>
                <Icon size={18} />{item.name}
                {item.name === 'Lançamentos' && <span className="nav-count">{transactions.length}</span>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><PiggyBank size={20} /></div>
            <b>Pequenos passos, grandes conquistas.</b>
            <p>Organizem juntos o futuro financeiro da família.</p>
          </div>
          <button type="button" className={`nav-item ${active === 'Configurações' ? 'selected' : ''}`}
            onClick={() => { setActive('Configurações'); setMobileOpen(false); }}>
            <Settings size={18} />Configurações
          </button>
          <button type="button" className="profile" onClick={() => setActive('Configurações')}>
            <PhotoAvatar src={userAvatarUrl} initials={userInitial} label={`Foto de ${userDisplayName}`} className={`avatar ${accountColor}`} />
            <span><b>{userDisplayName || 'Seu perfil'}</b><small>{userEmail}</small></span>
            <Settings size={16} />
          </button>
        </div>
      </aside>

      {mobileOpen && <button type="button" className="scrim" aria-label="Fechar menu" onClick={() => setMobileOpen(false)} />}
      <main className="main">
        <header className="topbar">
          <button type="button" className="mobile-menu" aria-label="Abrir menu" onClick={() => setMobileOpen(true)}><Menu /></button>
          <div className="breadcrumb">Workspace <span>/</span> <b>{active}</b></div>
          <div className="top-actions">
            <span className="cloud-pill"><span />{cloudStatus}</span>
            <button type="button" className="icon-button" aria-label="Ver contas recorrentes" title="Ver contas recorrentes"
              onClick={() => setActive('Contas recorrentes')}><Bell size={18} /></button>
            <button type="button" className="logout-button" onClick={signOut}><LogOut size={15} /> Sair</button>
            <PhotoAvatar src={userAvatarUrl} initials={userInitial} label={`Foto de ${userDisplayName}`} className={`user-avatar ${accountColor}`} />
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div><div className="eyebrow">{pageDate}</div><h1>{active}</h1>
              <p>Acompanhe e organize o dinheiro da família em um só lugar.</p></div>
            <div className="heading-actions">
              <input aria-label="Mês de referência" className="month-input" type="month" value={month}
                onChange={event => setMonth(event.target.value)} />
              {active !== 'Configurações' && (
                <button type="button" className="primary-button" onClick={() => openTransaction()}
                  disabled={loadingData || !familyId}><Plus size={18} /> Novo lançamento</button>
              )}
            </div>
          </div>

          {loadingData && <div className="dashboard-notice" role="status">Carregando os dados da família...</div>}
          {dashboardError && <div className="dashboard-notice error" role="alert">
            <span>{dashboardError}</span>
            {dashboardError.startsWith('Esta conta ainda não foi associada a uma família') && (
              <button type="button" className="primary-button" onClick={() => router.push('/familia')}>
                Criar ou entrar em uma família
              </button>
            )}
          </div>}

          {active === 'Visão geral' && (
            <>
              <SummaryCards income={income} expenses={expenses} balance={balance}
                previousIncome={previousIncome} previousExpenses={previousExpenses} previousBalance={previousBalance}
                yearlyBalance={yearlySavings} year={selectedYear} />
              {(overdueBills.length > 0 || billAlerts.length > 0 || cardAlerts.length > 0) && <section className="alerts-panel" aria-label="Alertas financeiros">
                {overdueBills.map(bill => <button type="button" className="finance-alert overdue" key={`overdue-${bill.id}`} onClick={() => setActive('Contas recorrentes')}>
                  <Bell size={16} /><span><b>{bill.description} está vencida</b><small>Vencimento dia {bill.due_day} · {money(bill.amount)}</small></span><span className="alert-link">Ver conta →</span>
                </button>)}
                {billAlerts.map(bill => <button type="button" className="finance-alert" key={`due-${bill.id}`} onClick={() => setActive('Contas recorrentes')}>
                  <CalendarDays size={16} /><span><b>{bill.description} vence em breve</b><small>Dia {bill.due_day} · {money(bill.amount)}</small></span><span className="alert-link">Ver conta →</span>
                </button>)}
                {cardAlerts.map(({ card, used, percent }) => <button type="button" className="finance-alert card-alert" key={`card-${card.id}`} onClick={() => setActive('Cartões')}>
                  <CreditCard size={16} /><span><b>{card.name} atingiu {percent.toFixed(0)}% do limite</b><small>{money(used)} de {money(card.credit_limit)}</small></span><span className="alert-link">Ver cartão →</span>
                </button>)}
              </section>}
              <SavingsSection year={selectedYear} month={Number(month.slice(5, 7)) - 1} monthly={monthlySavings} yearly={yearlySavings} monthlyTotal={balance} />
              <section className="dashboard-grid">
                <div className="panel chart-panel">
                  <div className="panel-heading"><div><h2>Fluxo financeiro</h2><p>Receitas e despesas nos últimos 6 meses</p></div>
                    <span className="legend"><i className="legend-income" /> Receitas <i className="legend-expense" /> Despesas</span>
                  </div>
                  <div className="chart"><ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2878D0" stopOpacity={0.22} /><stop offset="100%" stopColor="#2878D0" stopOpacity={0} /></linearGradient>
                        <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F08A8A" stopOpacity={0.18} /><stop offset="100%" stopColor="#F08A8A" stopOpacity={0} /></linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF1F6" />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8996A8', fontSize: 12 }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#8996A8', fontSize: 11 }}
                        tickFormatter={value => `R$${value >= 1000 ? `${(value / 1000).toFixed(0)}k` : value}`} width={48} />
                      <Tooltip formatter={(value: number) => money(Number(value))} />
                      <Area type="monotone" dataKey="receitas" stroke="#2878D0" strokeWidth={2.5} fill="url(#incomeFill)" />
                      <Area type="monotone" dataKey="despesas" stroke="#EF8888" strokeWidth={2.5} fill="url(#expenseFill)" />
                    </AreaChart>
                  </ResponsiveContainer></div>
                </div>
                <div className="panel category-panel">
                  <div className="panel-heading"><div><h2>Despesas por categoria</h2><p>Distribuição dos gastos</p></div>
                    <button type="button" className="text-button" onClick={() => setActive('Relatórios')}>Ver relatório</button>
                  </div>
                  {categoryData.length ? <>
                    <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%">
                      <PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3} stroke="none">
                        {categoryData.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]} />)}
                      </Pie><Tooltip formatter={(value: number) => money(Number(value))} /></PieChart>
                    </ResponsiveContainer><div className="donut-center"><b>{money(expenses)}</b><small>Total gasto</small></div></div>
                    <div className="category-legend">{categoryData.slice(0, 4).map((item, index) =>
                      <div key={item.name}><span><i style={{ background: chartColors[index % chartColors.length] }} />{item.name}</span><b>{money(item.value)}</b></div>)}
                    </div>
                  </> : <div className="empty-chart">Adicione despesas para visualizar as categorias.</div>}
                </div>
              </section>
              <section className="panel transactions-panel">
                <div className="panel-heading"><div><h2>Últimos lançamentos</h2><p>Movimentações do orçamento familiar</p></div>
                  <button type="button" className="text-button" onClick={() => setActive('Lançamentos')}>Ver todos <span>→</span></button>
                </div>
                <TransactionTable items={filtered.slice(0, 5)} cards={cards}
                  onEdit={openTransaction} onDelete={removeTransaction} />
              </section>
            </>
          )}

          {active === 'Lançamentos' && (
            <section className="panel transactions-panel">
              <div className="panel-heading"><div><h2>Todos os lançamentos</h2><p>Receitas e despesas do mês selecionado</p></div>
                <div className="transaction-filters">
                  <div className="search-box"><Search size={16} /><input aria-label="Buscar lançamento"
                    placeholder="Buscar lançamento..." value={query} onChange={event => setQuery(event.target.value)} /></div>
                  <select aria-label="Filtrar por tipo" value={typeFilter}
                    onChange={event => setTypeFilter(event.target.value as typeof typeFilter)}>
                    <option value="all">Todos</option><option value="income">Receitas</option><option value="expense">Despesas</option>
                  </select>
                </div>
              </div>
              <TransactionTable items={filtered} cards={cards} onEdit={openTransaction} onDelete={removeTransaction} />
            </section>
          )}

          {active === 'Cartões' && (
            <section className="panel feature-panel">
              <FeatureHeading title="Cartões da família" description="Acompanhe limites, vencimentos e despesas vinculadas."
                action="Adicionar cartão" onAdd={() => openCard()} disabled={loadingData || !familyId} />
              {cards.length ? <div className="feature-grid">{cards.map(card => {
                const used = transactions.filter(item => item.cardId === card.id && item.type === 'expense'
                  && !item.isTransfer && item.date.startsWith(month))
                  .reduce((sum, item) => sum + item.amount, 0);
                const percent = card.credit_limit > 0 ? Math.min(100, used / card.credit_limit * 100) : 0;
                return <article className="feature-card" key={card.id}>
                  <div className="card-visual"><CreditCard size={22} /><span>{card.brand}</span></div>
                  <div className="feature-card-title"><div><h3>{card.name}</h3><p>{card.last_four ? `•••• ${card.last_four}` : 'Cartão familiar'}</p></div>
                    <div className="row-actions">
                      <button type="button" className="delete-button" title="Editar cartão" aria-label={`Editar ${card.name}`} onClick={() => openCard(card)}><Pencil size={15} /></button>
                      <button type="button" className="delete-button" title="Excluir cartão" aria-label={`Excluir ${card.name}`} onClick={() => void removeCard(card)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                  <div className="feature-metrics"><span>Fatura no mês</span><b>{money(used)}</b></div>
                  <div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
                  <div className="feature-foot"><span>Limite {money(card.credit_limit)}</span>
                    <span>Fecha dia {card.closing_day} · vence dia {card.due_day}</span></div>
                </article>;
              })}</div> : <EmptyState title="Nenhum cartão cadastrado" text="Adicione cartões para registrar compras e acompanhar os limites." />}
            </section>
          )}

          {active === 'Contas recorrentes' && (
            <section className="panel feature-panel">
              <FeatureHeading title="Contas recorrentes" description="Organize vencimentos e registre pagamentos mensais."
                action="Adicionar conta" onAdd={() => openBill()} disabled={loadingData || !familyId} />
              {bills.length ? <div className="table-scroll"><table><thead><tr>
                <th>CONTA</th><th>CATEGORIA</th><th>VENCIMENTO</th><th>VALOR</th><th>STATUS NO MÊS</th><th>AÇÕES</th>
              </tr></thead><tbody>{bills.map(bill => {
                const paid = bill.last_paid_date?.startsWith(month) ?? false;
                const due = dueDateForMonth(month, bill.due_day);
                const overdue = selectedMonthIsCurrent && !paid && bill.is_active && due < today();
                return <tr key={bill.id}>
                  <td><b className="table-primary">{bill.description}</b><small className="table-secondary">{bill.payment_method}</small></td>
                  <td><span className="category-tag">{bill.category}</span></td>
                  <td>Dia {bill.due_day}</td><td>{money(bill.amount)}</td>
                  <td><span className={`status-pill ${paid ? 'paid' : overdue ? 'overdue' : bill.is_active ? 'pending' : 'inactive'}`}>
                    {paid ? 'Paga' : overdue ? 'Vencida' : bill.is_active ? 'Pendente' : 'Inativa'}
                  </span></td>
                  <td><div className="row-actions">
                    {!paid && bill.is_active && month === currentMonth() && <button type="button" className="text-button" disabled={saving}
                      onClick={() => void payBill(bill)}><Check size={14} /> Pagar</button>}
                    <button type="button" className="delete-button" title="Editar conta" aria-label={`Editar ${bill.description}`} onClick={() => openBill(bill)}><Pencil size={15} /></button>
                    <button type="button" className="delete-button" title={bill.is_active ? 'Pausar conta' : 'Ativar conta'}
                      aria-label={bill.is_active ? 'Pausar conta' : 'Ativar conta'} onClick={() => void toggleBill(bill)}>
                      {bill.is_active ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                    <button type="button" className="delete-button" title="Excluir conta" aria-label={`Excluir ${bill.description}`} onClick={() => void removeBill(bill)}><Trash2 size={15} /></button>
                  </div></td>
                </tr>;
              })}</tbody></table></div> : <EmptyState title="Nenhuma conta recorrente" text="Cadastre contas fixas para organizar os vencimentos do mês." />}
              <p className="hint-text">Marcar uma conta como paga também cria uma despesa nos lançamentos e atualiza o painel.</p>
            </section>
          )}

          {active === 'Metas' && (
            <section className="panel feature-panel">
              <FeatureHeading title="Metas da família" description="Defina objetivos e acompanhe o progresso das economias."
                action="Criar meta" onAdd={() => openGoal()} disabled={loadingData || !familyId} />
              {goals.length ? <div className="feature-grid">{goals.map(goal => {
                const percent = Math.min(100, goal.current_amount / goal.target_amount * 100);
                return <article className="feature-card goal-card" key={goal.id}>
                  <div className="feature-card-title"><div className="goal-icon"><Target size={19} /></div>
                    <div><h3>{goal.title}</h3><p>{goal.target_date ? `Prazo: ${formatDate(goal.target_date)}` : 'Sem prazo definido'}</p></div>
                    <div className="row-actions">
                      <button type="button" className="delete-button" title="Atualizar meta" aria-label={`Atualizar ${goal.title}`} onClick={() => openGoal(goal)}><Pencil size={15} /></button>
                      <button type="button" className="delete-button" title="Excluir meta" aria-label={`Excluir ${goal.title}`} onClick={() => void removeGoal(goal)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                  <div className="goal-values"><b>{money(goal.current_amount)}</b><span>de {money(goal.target_amount)}</span></div>
                  <div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
                  <div className="feature-foot"><span>{percent.toFixed(0)}% concluído</span>
                    {goal.current_amount >= goal.target_amount && <span className="status-pill paid">Concluída</span>}
                  </div>
                </article>;
              })}</div> : <EmptyState title="Nenhuma meta criada" text="Crie uma meta para acompanhar juntos uma viagem, reserva ou compra importante." />}
            </section>
          )}

          {active === 'Relatórios' && (
            <>
              <SummaryCards income={income} expenses={expenses} balance={balance}
                previousIncome={previousIncome} previousExpenses={previousExpenses} previousBalance={previousBalance}
                yearlyBalance={yearlySavings} year={selectedYear} />
              <section className="panel report-panel">
                <div className="panel-heading"><div><h2>Relatório de {month}</h2><p>Resumo por categoria no período selecionado</p></div>
                  <button type="button" className="secondary-button export-button" onClick={exportReport}><FileDown size={16} /> Exportar CSV</button>
                </div>
                {categoryData.length ? <div className="report-list">{categoryData.map((item, index) => {
                  const percentage = expenses > 0 ? item.value / expenses * 100 : 0;
                  return <div className="report-row" key={item.name}>
                    <div className="report-label"><span><i style={{ background: chartColors[index % chartColors.length] }} />{item.name}</span>
                      <b>{money(item.value)}</b></div>
                    <div className="progress-track"><span style={{ width: `${percentage}%`, background: chartColors[index % chartColors.length] }} /></div>
                  </div>;
                })}</div> : <EmptyState title="Sem despesas neste mês" text="O relatório será preenchido conforme os lançamentos forem registrados." />}
              </section>
              <section className="panel transactions-panel">
                <div className="panel-heading"><div><h2>Lançamentos do período</h2><p>{filtered.length} registro(s)</p></div>
                  <button type="button" className="text-button" onClick={() => setActive('Lançamentos')}>Gerenciar lançamentos →</button>
                </div>
                <TransactionTable items={filtered} cards={cards} onEdit={openTransaction} onDelete={removeTransaction} />
              </section>
            </>
          )}

          {active === 'Configurações' && (
            <section className="panel settings-panel">
              <div className="panel-heading"><div><h2>Configurações da família</h2><p>Preferências compartilhadas e informações da conta.</p></div></div>
              {settingsMessage && <p className="settings-feedback" role="status">{settingsMessage}</p>}
              <form className="settings-form" onSubmit={saveFamilySettings}>
                <h3>Dados da família</h3>
                <div className="settings-photo-row">
                  <PhotoAvatar src={familyAvatarUrl} initials={familyInitial} label={`Foto de ${familyName}`} className="settings-photo family-photo" />
                  <div className="settings-photo-actions">
                    <label className="secondary-button photo-upload-button">
                      <Camera size={15} />{uploadingPhoto === 'family' ? 'Enviando foto...' : 'Alterar foto da família'}
                      <input className="photo-upload-input" type="file" accept="image/jpeg,image/png,image/webp"
                        aria-label="Enviar foto da família" disabled={!familyId || uploadingPhoto !== null || loadingData}
                        onChange={event => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = '';
                          if (file) void uploadSettingsPhoto('family', file);
                        }} />
                    </label>
                    <small>JPG, PNG ou WebP, até 5 MB. Visível apenas para membros da família.</small>
                  </div>
                </div>
                <label>Nome da família<input value={settingsName} onChange={event => setSettingsName(event.target.value)}
                  required maxLength={60} disabled={!familyId} /></label>
                <button type="submit" className="primary-button" disabled={saving || loadingData || !familyId}>
                  {saving ? 'Salvando...' : 'Salvar configurações'}
                </button>
              </form>
              <form className="settings-form profile-settings-form" onSubmit={saveUserSettings}>
                <h3>Seu perfil</h3>
                <div className="settings-photo-row">
                  <PhotoAvatar src={userAvatarUrl} initials={userInitial} label={`Foto de ${userDisplayName}`} className={`settings-photo user-photo ${accountColor}`} />
                  <div className="settings-photo-actions">
                    <label className="secondary-button photo-upload-button">
                      <Camera size={15} />{uploadingPhoto === 'user' ? 'Enviando foto...' : 'Alterar sua foto'}
                      <input className="photo-upload-input" type="file" accept="image/jpeg,image/png,image/webp"
                        aria-label="Enviar sua foto" disabled={!userId || uploadingPhoto !== null || loadingData}
                        onChange={event => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = '';
                          if (file) void uploadSettingsPhoto('user', file);
                        }} />
                    </label>
                    <small>JPG, PNG ou WebP, até 5 MB. Visível apenas para membros da família.</small>
                  </div>
                </div>
                <label>Seu nome<input value={settingsDisplayName} onChange={event => setSettingsDisplayName(event.target.value)}
                  required maxLength={60} disabled={!userId} /></label>
                <div className="settings-account">
                  <PhotoAvatar src={userAvatarUrl} initials={userInitial} label={`Foto de ${userDisplayName}`} className={`avatar ${accountColor}`} />
                  <div><b>Conta Google conectada</b><small>{userEmail} · o e-mail é gerenciado pelo Google</small></div>
                </div>
                <button type="submit" className="primary-button" disabled={saving || loadingData || !userId}>
                  {saving ? 'Salvando...' : 'Salvar meu perfil'}
                </button>
              </form>
              <div className="settings-options">
                <div><h3>Categorias e formas de pagamento</h3><p>Adicione opções para usar nos lançamentos e contas recorrentes.</p></div>
                <form className="option-form" onSubmit={addCustomOption}>
                  <select aria-label="Tipo de opção" value={newOptionType} onChange={event => setNewOptionType(event.target.value as 'category' | 'method')}>
                    <option value="category">Categoria</option><option value="method">Forma de pagamento</option>
                  </select>
                  <input aria-label="Nome da opção" value={newOption} maxLength={40} placeholder="Nome da nova opção" onChange={event => setNewOption(event.target.value)} required />
                  <button type="submit" className="primary-button"><Plus size={16} />Adicionar</button>
                </form>
                <div className="option-chips"><b>Categorias</b>{categories.map(item => <span key={item}>{item}</span>)}</div>
                <div className="option-chips"><b>Formas de pagamento</b>{paymentMethods.map(item => <span key={item}>{item}</span>)}</div>
              </div>
              <div className="settings-invite">
                <div><h3>Convidar alguém</h3><p>Gere um código para outra pessoa entrar nesta família.</p></div>
                <button type="button" className="secondary-button" onClick={() => void createInvite()} disabled={saving || loadingData || !familyId}>
                  {saving ? 'Gerando...' : 'Gerar código de convite'}
                </button>
                {inviteCode && <p className="invite-code" role="status">{inviteCode}<small>Compartilhe este código com segurança.</small></p>}
              </div>
              <PluggyIntegration onSynchronized={reloadFinancialData} />
            </section>
          )}

          <footer>© {new Date().getFullYear()} Family Finance <span>Feito para cuidar do que importa.</span></footer>
        </div>
      </main>

      {showModal && <div className="modal-backdrop" onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) closeModal();
      }}>
        {showModal === 'transaction' && <form className="modal" onSubmit={saveTransaction}>
          <ModalHeader title={editingId ? 'Editar lançamento' : 'Novo lançamento'} onClose={closeModal} disabled={saving} />
          <div className="type-switch">
            <button type="button" className={transactionForm.type === 'expense' ? 'active expense' : ''}
              onClick={() => setTransactionForm(previous => ({ ...previous, type: 'expense' }))}>Despesa</button>
            <button type="button" className={transactionForm.type === 'income' ? 'active income' : ''}
              onClick={() => setTransactionForm(previous => ({ ...previous, type: 'income' }))}>Receita</button>
          </div>
          <label>Descrição<input required maxLength={120} placeholder="Ex.: Compra no mercado" value={transactionForm.description}
            onChange={event => setTransactionForm(previous => ({ ...previous, description: event.target.value }))} /></label>
          <label>Valor (R$)<input required inputMode="decimal" placeholder="0,00" value={transactionForm.amount}
            onChange={event => setTransactionForm(previous => ({ ...previous, amount: event.target.value }))} /></label>
          <div className="form-row">
            <label>Categoria<select value={transactionForm.category} onChange={event => setTransactionForm(previous => ({ ...previous, category: event.target.value }))}>
              {categories.filter(category => transactionForm.type === 'income'
                ? ['Salário', 'Renda extra', 'Outros'].includes(category)
                : !['Salário', 'Renda extra'].includes(category)).map(category => <option key={category}>{category}</option>)}
            </select></label>
            <label>Data<input required type="date" value={transactionForm.date}
              onChange={event => setTransactionForm(previous => ({ ...previous, date: event.target.value }))} /></label>
          </div>
          <label>Forma de pagamento<select value={transactionForm.method} onChange={event => setTransactionForm(previous => ({
            ...previous, method: event.target.value, cardId: event.target.value === 'Cartão' ? previous.cardId : ''
          }))}>{paymentMethods.map(method => <option key={method}>{method}</option>)}</select></label>
          {transactionForm.method === 'Cartão' && <label>Cartão<select value={transactionForm.cardId}
            onChange={event => setTransactionForm(previous => ({ ...previous, cardId: event.target.value }))}>
            <option value="">Sem cartão específico</option>{cards.map(card =>
              <option key={card.id} value={card.id}>{card.name}{card.last_four ? ` •••• ${card.last_four}` : ''}</option>)}
          </select></label>}
          <ModalActions onCancel={closeModal} saving={saving} label={editingId ? 'Salvar alterações' : 'Salvar lançamento'} />
        </form>}

        {showModal === 'card' && <form className="modal" onSubmit={saveCard}>
          <ModalHeader title={editingId ? 'Editar cartão' : 'Adicionar cartão'} onClose={closeModal} disabled={saving} />
          <label>Nome do cartão<input required maxLength={60} placeholder="Ex.: Cartão principal" value={cardForm.name}
            onChange={event => setCardForm(previous => ({ ...previous, name: event.target.value }))} /></label>
          <div className="form-row">
            <label>Bandeira<select value={cardForm.brand} onChange={event => setCardForm(previous => ({ ...previous, brand: event.target.value }))}>
              {['Visa', 'Mastercard', 'Elo', 'American Express', 'Outro'].map(brand => <option key={brand}>{brand}</option>)}
            </select></label>
            <label>Últimos 4 dígitos<input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" placeholder="Opcional" value={cardForm.lastFour}
              onChange={event => setCardForm(previous => ({ ...previous, lastFour: event.target.value.replace(/\D/g, '') }))} /></label>
          </div>
          <label>Limite (R$)<input inputMode="decimal" placeholder="0,00" value={cardForm.creditLimit}
            onChange={event => setCardForm(previous => ({ ...previous, creditLimit: event.target.value }))} /></label>
          <div className="form-row">
            <label>Dia de fechamento<input required type="number" min="1" max="31" value={cardForm.closingDay}
              onChange={event => setCardForm(previous => ({ ...previous, closingDay: event.target.value }))} /></label>
            <label>Dia de vencimento<input required type="number" min="1" max="31" value={cardForm.dueDay}
              onChange={event => setCardForm(previous => ({ ...previous, dueDay: event.target.value }))} /></label>
          </div>
          <ModalActions onCancel={closeModal} saving={saving} label={editingId ? 'Salvar alterações' : 'Adicionar cartão'} />
        </form>}

        {showModal === 'bill' && <form className="modal" onSubmit={saveBill}>
          <ModalHeader title={editingId ? 'Editar conta recorrente' : 'Adicionar conta recorrente'} onClose={closeModal} disabled={saving} />
          <label>Descrição<input required maxLength={120} placeholder="Ex.: Internet" value={billForm.description}
            onChange={event => setBillForm(previous => ({ ...previous, description: event.target.value }))} /></label>
          <div className="form-row">
            <label>Valor (R$)<input required inputMode="decimal" placeholder="0,00" value={billForm.amount}
              onChange={event => setBillForm(previous => ({ ...previous, amount: event.target.value }))} /></label>
            <label>Dia de vencimento<input required type="number" min="1" max="31" value={billForm.dueDay}
              onChange={event => setBillForm(previous => ({ ...previous, dueDay: event.target.value }))} /></label>
          </div>
          <div className="form-row">
            <label>Categoria<select value={billForm.category} onChange={event => setBillForm(previous => ({ ...previous, category: event.target.value }))}>
              {categories.filter(category => !['Salário', 'Renda extra'].includes(category)).map(category => <option key={category}>{category}</option>)}
            </select></label>
            <label>Forma de pagamento<select value={billForm.paymentMethod} onChange={event => setBillForm(previous => ({ ...previous, paymentMethod: event.target.value }))}>
              {paymentMethods.map(method => <option key={method}>{method}</option>)}
            </select></label>
          </div>
          <ModalActions onCancel={closeModal} saving={saving} label={editingId ? 'Salvar alterações' : 'Adicionar conta'} />
        </form>}

        {showModal === 'goal' && <form className="modal" onSubmit={saveGoal}>
          <ModalHeader title={editingId ? 'Atualizar meta' : 'Criar meta'} onClose={closeModal} disabled={saving} />
          <label>Nome da meta<input required maxLength={80} placeholder="Ex.: Reserva de emergência" value={goalForm.title}
            onChange={event => setGoalForm(previous => ({ ...previous, title: event.target.value }))} /></label>
          <div className="form-row">
            <label>Valor desejado (R$)<input required inputMode="decimal" placeholder="0,00" value={goalForm.targetAmount}
              onChange={event => setGoalForm(previous => ({ ...previous, targetAmount: event.target.value }))} /></label>
            <label>Valor guardado (R$)<input inputMode="decimal" placeholder="0,00" value={goalForm.currentAmount}
              onChange={event => setGoalForm(previous => ({ ...previous, currentAmount: event.target.value }))} /></label>
          </div>
          <label>Data desejada<input type="date" value={goalForm.targetDate}
            onChange={event => setGoalForm(previous => ({ ...previous, targetDate: event.target.value }))} /></label>
          <ModalActions onCancel={closeModal} saving={saving} label={editingId ? 'Salvar meta' : 'Criar meta'} />
        </form>}
      </div>}
    </div>
  );
}

function dueDateForMonth(month: string, day: number) {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function dueDateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function SummaryCards({ income, expenses, balance, previousIncome, previousExpenses, previousBalance, yearlyBalance, year }: {
  income: number; expenses: number; balance: number;
  previousIncome: number; previousExpenses: number; previousBalance: number;
  yearlyBalance: number; year: number;
}) {
  const savingsRate = income > 0 ? Math.max(0, balance / income * 100).toFixed(1).replace('.', ',') : '0,0';
  return <section className="summary-grid">
    <div className="summary-card balance-card"><div className="card-top"><span>Saldo do período</span><div className="metric-icon blue"><Wallet size={19} /></div></div>
      <div className="metric-value">{money(balance)}</div><div className="metric-foot"><span className="positive-dot" /> {comparison(balance, previousBalance)} vs. mês anterior</div></div>
    <div className="summary-card"><div className="card-top"><span>Receitas</span><div className="metric-icon green"><TrendingUp size={19} /></div></div>
      <div className="metric-value">{money(income)}</div><div className="metric-foot muted">{comparison(income, previousIncome)} vs. mês anterior</div></div>
    <div className="summary-card"><div className="card-top"><span>Despesas</span><div className="metric-icon red"><TrendingDown size={19} /></div></div>
      <div className="metric-value">{money(expenses)}</div><div className="metric-foot muted">{comparison(expenses, previousExpenses)} vs. mês anterior</div></div>
    <div className="summary-card"><div className="card-top"><span>Balanço anual</span><div className="metric-icon blue"><TrendingUp size={19} /></div></div>
      <div className="metric-value">{money(yearlyBalance)}</div><div className="metric-foot muted">Receitas menos despesas em {year}</div></div>
    <div className="summary-card"><div className="card-top"><span>Taxa de economia</span><div className="metric-icon purple"><PiggyBank size={19} /></div></div>
      <div className="metric-value">{savingsRate}%</div><div className="metric-foot muted">Percentual da renda preservado</div></div>
  </section>;
}

function comparison(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 'Sem variação' : 'Sem base anterior';
  const change = ((current - previous) / Math.abs(previous)) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(1).replace('.', ',')}%`;
}

function SavingsSection({ year, month, monthly, yearly, monthlyTotal }: {
  year: number; month: number; monthly: { name: string; value: number }[]; yearly: number; monthlyTotal: number
}) {
  return <section className="panel savings-panel">
    <div className="panel-heading"><div><h2>Economia</h2><p>Receitas menos despesas em {year}, mês a mês</p></div>
      <div className="savings-totals"><span className={monthlyTotal < 0 ? 'negative' : ''}>{money(monthlyTotal)} no mês</span><span className={yearly < 0 ? 'negative' : ''}>{money(yearly)} no ano</span></div>
    </div>
    <div className="savings-month-grid">{monthly.map((item, index) => <div className="savings-month" key={item.name}>
      <div><span>{item.name}</span><b className={item.value < 0 ? 'negative' : ''}>{money(item.value)}</b></div>
      <div className="savings-track"><i className={item.value < 0 ? 'negative' : ''} style={{ height: `${Math.max(4, Math.min(100, Math.abs(item.value) / Math.max(1, ...monthly.map(monthItem => Math.abs(monthItem.value))) * 100))}%` }} /></div>
      {index === month && <small>Mês selecionado</small>}
    </div>)}</div>
  </section>;
}

function FeatureHeading({ title, description, action, onAdd, disabled }: {
  title: string; description: string; action: string; onAdd: () => void; disabled: boolean
}) {
  return <div className="panel-heading feature-heading"><div><h2>{title}</h2><p>{description}</p></div>
    <button type="button" className="primary-button" onClick={onAdd} disabled={disabled}><Plus size={17} />{action}</button>
  </div>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-feature"><div className="coming-icon"><Wallet size={24} /></div><h3>{title}</h3><p>{text}</p></div>;
}

function TransactionTable({ items, cards, onEdit, onDelete }: {
  items: Transaction[];
  cards: PaymentCardRow[];
  onEdit: (transaction: Transaction) => void;
  onDelete: (id: string) => void;
}) {
  const [openFilter, setOpenFilter] = useState<'description' | 'category' | 'date' | 'method' | 'amount' | null>(null);
  const [descriptionFilter, setDescriptionFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [minimumAmount, setMinimumAmount] = useState('');
  const [maximumAmount, setMaximumAmount] = useState('');
  const iconFor = (category: string) => category === 'Moradia' ? Home : category === 'Alimentação' ? ShoppingCart
    : category === 'Transporte' ? Car : category === 'Saúde' ? HeartPulse
      : category === 'Educação' ? GraduationCap : Wallet;
  const categoryOptions = [...new Set(items.map(transaction => transaction.category))]
    .sort((left, right) => left.localeCompare(right, 'pt-BR'));
  const methodOptions = [...new Set(items.map(transaction => {
    const card = cards.find(item => item.id === transaction.cardId);
    return card ? `${transaction.method} · ${card.name}` : transaction.method;
  }))].sort((left, right) => left.localeCompare(right, 'pt-BR'));
  const filteredItems = items.filter(transaction => {
    const card = cards.find(item => item.id === transaction.cardId);
    const method = card ? `${transaction.method} · ${card.name}` : transaction.method;
    return transaction.description.toLowerCase().includes(descriptionFilter.trim().toLowerCase())
      && (!categoryFilter || transaction.category === categoryFilter)
      && (!dateFromFilter || transaction.date >= dateFromFilter)
      && (!dateToFilter || transaction.date <= dateToFilter)
      && (!methodFilter || method === methodFilter)
      && (!minimumAmount || !Number.isFinite(Number(minimumAmount)) || transaction.amount >= Number(minimumAmount))
      && (!maximumAmount || !Number.isFinite(Number(maximumAmount)) || transaction.amount <= Number(maximumAmount));
  });
  const clearFilters = () => {
    setDescriptionFilter('');
    setCategoryFilter('');
    setDateFromFilter('');
    setDateToFilter('');
    setMethodFilter('');
    setMinimumAmount('');
    setMaximumAmount('');
  };
  const filterTrigger = (
    column: 'description' | 'category' | 'date' | 'method' | 'amount',
    label: string,
    active: boolean
  ) => (
    <button type="button" className={`column-filter-trigger${active ? ' active' : ''}`}
      aria-label={`Filtrar por ${label.toLowerCase()}`} aria-expanded={openFilter === column}
      onClick={() => setOpenFilter(current => current === column ? null : column)}>
      {label}<Filter size={12} />
    </button>
  );
  if (!items.length) return <div className="empty-table">Nenhum lançamento encontrado neste período.</div>;
  return <div className="table-scroll"><table><thead><tr>
    <th>{filterTrigger('description', 'DESCRIÇÃO', Boolean(descriptionFilter))}</th>
    <th>{filterTrigger('category', 'CATEGORIA', Boolean(categoryFilter))}</th>
    <th>{filterTrigger('date', 'DATA', Boolean(dateFromFilter || dateToFilter))}</th>
    <th>{filterTrigger('method', 'FORMA', Boolean(methodFilter))}</th>
    <th>{filterTrigger('amount', 'VALOR', Boolean(minimumAmount || maximumAmount))}</th>
    <th>AÇÕES</th>
  </tr>
  {openFilter && <tr className="column-filter-row"><th colSpan={6}>
    <div className="column-filter-controls">
      {openFilter === 'description' && <label>Descrição contém
        <input autoFocus type="search" value={descriptionFilter} placeholder="Buscar descrição"
          onChange={event => setDescriptionFilter(event.target.value)} />
      </label>}
      {openFilter === 'category' && <label>Categoria
        <select autoFocus value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
          <option value="">Todas as categorias</option>
          {categoryOptions.map(category => <option key={category} value={category}>{category}</option>)}
        </select>
      </label>}
      {openFilter === 'date' && <>
        <label>De<input autoFocus type="date" aria-label="Data inicial" value={dateFromFilter}
          onChange={event => setDateFromFilter(event.target.value)} /></label>
        <label>Até<input type="date" aria-label="Data final" value={dateToFilter}
          onChange={event => setDateToFilter(event.target.value)} /></label>
      </>}
      {openFilter === 'method' && <label>Forma de pagamento
        <select autoFocus value={methodFilter} onChange={event => setMethodFilter(event.target.value)}>
          <option value="">Todas as formas</option>
          {methodOptions.map(method => <option key={method} value={method}>{method}</option>)}
        </select>
      </label>}
      {openFilter === 'amount' && <>
        <label>Valor mínimo<input autoFocus type="number" min="0" step="0.01" value={minimumAmount}
          onChange={event => setMinimumAmount(event.target.value)} /></label>
        <label>Valor máximo<input type="number" min="0" step="0.01" value={maximumAmount}
          onChange={event => setMaximumAmount(event.target.value)} /></label>
      </>}
      <button type="button" className="secondary-button" onClick={clearFilters}>Limpar filtros</button>
    </div>
  </th></tr>}
  </thead><tbody>{filteredItems.length ? filteredItems.map(transaction => {
    const Icon = iconFor(transaction.category);
    const card = cards.find(item => item.id === transaction.cardId);
    return <tr key={transaction.id}>
      <td><div className="transaction-name"><span className={`transaction-icon ${transaction.type}`}><Icon size={17} /></span>
        <span><b>{transaction.description}</b>
          {transaction.isPending && <small className="table-secondary">Pendente</small>}
          {transaction.isTransfer && <small className="table-secondary">Transferência · fora dos totais</small>}
        </span>
      </div></td>
      <td><span className="category-tag">{transaction.category}</span></td>
      <td>{formatDate(transaction.date)}</td>
      <td>{card ? `${transaction.method} · ${card.name}` : transaction.method}</td>
      <td className={transaction.type === 'income' ? 'amount-in' : 'amount-out'}>{transaction.type === 'income' ? '+' : '−'} {money(transaction.amount)}</td>
      <td><div className="row-actions">
        <button type="button" className="delete-button" title="Editar lançamento" aria-label={`Editar ${transaction.description}`}
          onClick={() => onEdit(transaction)}><Pencil size={15} /></button>
        <button type="button" className="delete-button" title="Excluir lançamento" aria-label={`Excluir ${transaction.description}`}
          onClick={() => void onDelete(transaction.id)}><Trash2 size={15} /></button>
      </div></td>
    </tr>;
  }) : <tr><td colSpan={6} className="empty-table">Nenhum lançamento corresponde aos filtros.</td></tr>}</tbody></table></div>;
}

function ModalHeader({ title, onClose, disabled }: { title: string; onClose: () => void; disabled: boolean }) {
  return <div className="modal-head"><div><h2>{title}</h2><p>Os dados serão compartilhados com a família.</p></div>
    <button type="button" className="icon-button" aria-label="Fechar" disabled={disabled} onClick={onClose}><X /></button>
  </div>;
}

function ModalActions({ onCancel, saving, label }: { onCancel: () => void; saving: boolean; label: string }) {
  return <div className="modal-actions"><button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Cancelar</button>
    <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Salvando...' : label}</button>
  </div>;
}
