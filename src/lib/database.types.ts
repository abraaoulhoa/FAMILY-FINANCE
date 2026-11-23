export type TransactionRow = {
  id: string;
  family_id: string;
  created_by: string | null;
  description: string;
  category: string;
  type: 'income' | 'expense';
  amount: number;
  transaction_date: string;
  payment_method: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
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
      transactions: {
        Row: TransactionRow;
        Insert: {
          id?: string;
          family_id: string;
          created_by?: string | null;
          description: string;
          category?: string;
          type: 'income' | 'expense';
          amount: number;
          transaction_date?: string;
          payment_method?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          family_id?: string;
          created_by?: string | null;
          description?: string;
          category?: string;
          type?: 'income' | 'expense';
          amount?: number;
          transaction_date?: string;
          payment_method?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
