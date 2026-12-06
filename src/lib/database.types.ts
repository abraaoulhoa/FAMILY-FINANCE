export type TransactionRow = {
  id: string;
  family_id: string;
  created_by: string | null;
  card_id: string | null;
  description: string;
  category: string;
  type: 'income' | 'expense';
  amount: number;
  transaction_date: string;
  payment_method: string;
  source_provider: string | null;
  external_id: string | null;
  source_item_id: string | null;
  source_account_id: string | null;
  is_pending: boolean;
  is_transfer: boolean;
  created_at: string;
};

export type PaymentCardRow = {
  id: string;
  family_id: string;
  name: string;
  brand: string;
  last_four: string | null;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  pluggy_account_id: string | null;
  pluggy_item_id: string | null;
  created_at: string;
};

export type FinancialConnectionRow = {
  id: string;
  family_id: string;
  item_id: string;
  institution_name: string;
  status: string;
  connected_by: string;
  last_synced_at: string | null;
  created_at: string;
};

export type RecurringBillRow = {
  id: string;
  family_id: string;
  description: string;
  category: string;
  amount: number;
  due_day: number;
  payment_method: string;
  is_active: boolean;
  last_paid_date: string | null;
  created_at: string;
};

export type SavingsGoalRow = {
  id: string;
  family_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      families: {
        Row: {
          id: string;
          name: string;
          avatar_path: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name?: string;
          avatar_path?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          avatar_path?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      family_members: {
        Row: {
          family_id: string;
          user_id: string;
          role: 'owner' | 'member';
          created_at: string;
        };
        Insert: {
          family_id: string;
          user_id: string;
          role?: 'owner' | 'member';
          created_at?: string;
        };
        Update: {
          family_id?: string;
          user_id?: string;
          role?: 'owner' | 'member';
          created_at?: string;
        };
        Relationships: [];
      };
      family_profiles: {
        Row: {
          user_id: string;
          family_id: string;
          display_name: string;
          avatar_path: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          family_id: string;
          display_name: string;
          avatar_path?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          family_id?: string;
          display_name?: string;
          avatar_path?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: TransactionRow;
        Insert: {
          id?: string;
          family_id: string;
          created_by?: string | null;
          card_id?: string | null;
          description: string;
          category?: string;
          type: 'income' | 'expense';
          amount: number;
          transaction_date?: string;
          payment_method?: string;
          source_provider?: string | null;
          external_id?: string | null;
          source_item_id?: string | null;
          source_account_id?: string | null;
          is_pending?: boolean;
          is_transfer?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          created_by?: string | null;
          card_id?: string | null;
          description?: string;
          category?: string;
          type?: 'income' | 'expense';
          amount?: number;
          transaction_date?: string;
          payment_method?: string;
          source_provider?: string | null;
          external_id?: string | null;
          source_item_id?: string | null;
          source_account_id?: string | null;
          is_pending?: boolean;
          is_transfer?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      payment_cards: {
        Row: PaymentCardRow;
        Insert: {
          id?: string;
          family_id: string;
          name: string;
          brand?: string;
          last_four?: string | null;
          credit_limit?: number;
          closing_day: number;
          due_day: number;
          pluggy_account_id?: string | null;
          pluggy_item_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          name?: string;
          brand?: string;
          last_four?: string | null;
          credit_limit?: number;
          closing_day?: number;
          due_day?: number;
          pluggy_account_id?: string | null;
          pluggy_item_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      financial_connections: {
        Row: FinancialConnectionRow;
        Insert: {
          id?: string;
          family_id: string;
          item_id: string;
          institution_name?: string;
          status?: string;
          connected_by: string;
          last_synced_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          item_id?: string;
          institution_name?: string;
          status?: string;
          connected_by?: string;
          last_synced_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      recurring_bills: {
        Row: RecurringBillRow;
        Insert: {
          id?: string;
          family_id: string;
          description: string;
          category?: string;
          amount: number;
          due_day: number;
          payment_method?: string;
          is_active?: boolean;
          last_paid_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          description?: string;
          category?: string;
          amount?: number;
          due_day?: number;
          payment_method?: string;
          is_active?: boolean;
          last_paid_date?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      savings_goals: {
        Row: SavingsGoalRow;
        Insert: {
          id?: string;
          family_id: string;
          title: string;
          target_amount: number;
          current_amount?: number;
          target_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          title?: string;
          target_amount?: number;
          current_amount?: number;
          target_date?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_family_for_current_user: {
        Args: { family_name: string };
        Returns: string;
      };
      create_family_invite: {
        Args: { target_family: string };
        Returns: string;
      };
      join_family_with_code: {
        Args: { invite_code: string };
        Returns: string;
      };
      pay_recurring_bill: {
        Args: { target_bill: string; paid_on?: string };
        Returns: string;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
