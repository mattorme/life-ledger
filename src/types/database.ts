export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_balances: {
        Row: {
          account_id: string
          amount_minor: number
          as_of_date: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount_minor: number
          as_of_date: string
          created_at?: string
          id: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount_minor?: number
          as_of_date?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_balances_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_balances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          created_at: string
          currency: string
          id: string
          is_active: boolean
          is_liability: boolean
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          currency?: string
          id: string
          is_active?: boolean
          is_liability?: boolean
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          is_liability?: boolean
          kind?: Database["public"]["Enums"]["account_kind"]
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          title: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          title?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          analytics_payload: Json | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          model: string | null
          role: string
          user_id: string
        }
        Insert: {
          analytics_payload?: Json | null
          content: string
          conversation_id: string
          created_at?: string
          id: string
          model?: string | null
          role: string
          user_id: string
        }
        Update: {
          analytics_payload?: Json | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          model?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          after: Json | null
          at: string
          before: Json | null
          id: number
          op: string
          row_id: string
          table_name: string
          user_id: string
        }
        Insert: {
          after?: Json | null
          at?: string
          before?: Json | null
          id?: number
          op: string
          row_id: string
          table_name: string
          user_id: string
        }
        Update: {
          after?: Json | null
          at?: string
          before?: Json | null
          id?: number
          op?: string
          row_id?: string
          table_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      body_measurements: {
        Row: {
          body_fat_ratio: number | null
          body_mass_g: number | null
          chest_mm: number | null
          created_at: string
          deleted_at: string | null
          id: string
          local_date: string
          measured_at: string
          tz: string
          updated_at: string
          user_id: string
          waist_mm: number | null
        }
        Insert: {
          body_fat_ratio?: number | null
          body_mass_g?: number | null
          chest_mm?: number | null
          created_at?: string
          deleted_at?: string | null
          id: string
          local_date: string
          measured_at: string
          tz: string
          updated_at?: string
          user_id: string
          waist_mm?: number | null
        }
        Update: {
          body_fat_ratio?: number | null
          body_mass_g?: number | null
          chest_mm?: number | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          local_date?: string
          measured_at?: string
          tz?: string
          updated_at?: string
          user_id?: string
          waist_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          archived_at: string | null
          created_at: string
          currency: string | null
          default_rate_minor: number | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          currency?: string | null
          default_rate_minor?: number | null
          id: string
          is_active?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          currency?: string | null
          default_rate_minor?: number | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      correlation_results: {
        Row: {
          computed_at: string
          is_notable: boolean
          lag_days: number
          metric_a: string
          metric_b: string
          n: number
          p_value: number | null
          pearson_r: number | null
          q_value: number | null
          spearman_rho: number | null
          user_id: string
          window_end: string
          window_start: string
        }
        Insert: {
          computed_at?: string
          is_notable?: boolean
          lag_days?: number
          metric_a: string
          metric_b: string
          n: number
          p_value?: number | null
          pearson_r?: number | null
          q_value?: number | null
          spearman_rho?: number | null
          user_id: string
          window_end: string
          window_start: string
        }
        Update: {
          computed_at?: string
          is_notable?: boolean
          lag_days?: number
          metric_a?: string
          metric_b?: string
          n?: number
          p_value?: number | null
          pearson_r?: number | null
          q_value?: number | null
          spearman_rho?: number | null
          user_id?: string
          window_end?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "correlation_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_metric_rollups: {
        Row: {
          last_value: number | null
          local_date: string
          max_value: number | null
          mean: number | null
          metric_id: string
          min_value: number | null
          n: number
          total: number
          updated_at: string
          user_id: string
        }
        Insert: {
          last_value?: number | null
          local_date: string
          max_value?: number | null
          mean?: number | null
          metric_id: string
          min_value?: number | null
          n?: number
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          last_value?: number | null
          local_date?: string
          max_value?: number | null
          mean?: number | null
          metric_id?: string
          min_value?: number | null
          n?: number
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_metric_rollups_metric_id_fkey"
            columns: ["metric_id"]
            isOneToOne: false
            referencedRelation: "metric_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_metric_rollups_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      domains: {
        Row: {
          accent_token: string
          display_name: string
          id: string
          is_optional: boolean
          sort_order: number
        }
        Insert: {
          accent_token: string
          display_name: string
          id: string
          is_optional?: boolean
          sort_order: number
        }
        Update: {
          accent_token?: string
          display_name?: string
          id?: string
          is_optional?: boolean
          sort_order?: number
        }
        Relationships: []
      }
      exercises: {
        Row: {
          created_at: string
          display_name: string
          id: string
          is_unilateral: boolean
          modality: string
          primary_muscle: string | null
          secondary_muscles: string[]
          slug: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          display_name: string
          id: string
          is_unilateral?: boolean
          modality: string
          primary_muscle?: string | null
          secondary_muscles?: string[]
          slug: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          is_unilateral?: boolean
          modality?: string
          primary_muscle?: string | null
          secondary_muscles?: string[]
          slug?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          brand: string | null
          carbohydrate_g: number
          created_at: string
          energy_kcal: number
          fat_g: number
          fibre_g: number
          id: string
          name: string
          protein_g: number
          user_id: string | null
        }
        Insert: {
          brand?: string | null
          carbohydrate_g?: number
          created_at?: string
          energy_kcal: number
          fat_g?: number
          fibre_g?: number
          id: string
          name: string
          protein_g?: number
          user_id?: string | null
        }
        Update: {
          brand?: string | null
          carbohydrate_g?: number
          created_at?: string
          energy_kcal?: number
          fat_g?: number
          fibre_g?: number
          id?: string
          name?: string
          protein_g?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "foods_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fx_rates: {
        Row: {
          as_of_date: string
          base_currency: string
          fetched_at: string
          quote_currency: string
          rate: number
          source: string
        }
        Insert: {
          as_of_date: string
          base_currency: string
          fetched_at?: string
          quote_currency: string
          rate: number
          source?: string
        }
        Update: {
          as_of_date?: string
          base_currency?: string
          fetched_at?: string
          quote_currency?: string
          rate?: number
          source?: string
        }
        Relationships: []
      }
      goal_snapshots: {
        Row: {
          as_of_date: string
          created_at: string
          current_rate: number | null
          current_value: number
          goal_id: string
          pace_status: string
          progress_ratio: number
          projected_completion: string | null
          required_rate: number | null
          user_id: string
        }
        Insert: {
          as_of_date: string
          created_at?: string
          current_rate?: number | null
          current_value: number
          goal_id: string
          pace_status: string
          progress_ratio: number
          projected_completion?: string | null
          required_rate?: number | null
          user_id: string
        }
        Update: {
          as_of_date?: string
          created_at?: string
          current_rate?: number | null
          current_value?: number
          goal_id?: string
          pace_status?: string
          progress_ratio?: number
          projected_completion?: string | null
          required_rate?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_snapshots_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          achieved_at: string | null
          baseline_value: number
          created_at: string
          currency: string | null
          deadline: string | null
          domain_id: string | null
          id: string
          kind: Database["public"]["Enums"]["goal_kind"]
          metric_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["goal_status"]
          target_value: number
          title: string
          updated_at: string
          user_id: string
          window_kind: string
        }
        Insert: {
          achieved_at?: string | null
          baseline_value?: number
          created_at?: string
          currency?: string | null
          deadline?: string | null
          domain_id?: string | null
          id: string
          kind: Database["public"]["Enums"]["goal_kind"]
          metric_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["goal_status"]
          target_value: number
          title: string
          updated_at?: string
          user_id: string
          window_kind?: string
        }
        Update: {
          achieved_at?: string | null
          baseline_value?: number
          created_at?: string
          currency?: string | null
          deadline?: string | null
          domain_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["goal_kind"]
          metric_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["goal_status"]
          target_value?: number
          title?: string
          updated_at?: string
          user_id?: string
          window_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_metric_id_fkey"
            columns: ["metric_id"]
            isOneToOne: false
            referencedRelation: "metric_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      insights: {
        Row: {
          body: string
          created_at: string
          dismissed_at: string | null
          domain_ids: string[]
          id: string
          provenance: Database["public"]["Enums"]["insight_provenance"]
          supporting: Json
          title: string
          user_id: string
          valid_from: string
          valid_to: string | null
        }
        Insert: {
          body: string
          created_at?: string
          dismissed_at?: string | null
          domain_ids?: string[]
          id: string
          provenance: Database["public"]["Enums"]["insight_provenance"]
          supporting?: Json
          title: string
          user_id: string
          valid_from: string
          valid_to?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          dismissed_at?: string | null
          domain_ids?: string[]
          id?: string
          provenance?: Database["public"]["Enums"]["insight_provenance"]
          supporting?: Json
          title?: string
          user_id?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_connections: {
        Row: {
          config: Json
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          provider_id: string
          status: Database["public"]["Enums"]["integration_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          config?: Json
          created_at?: string
          id: string
          last_error?: string | null
          last_synced_at?: string | null
          provider_id: string
          status?: Database["public"]["Enums"]["integration_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          config?: Json
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider_id?: string
          status?: Database["public"]["Enums"]["integration_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      language_sessions: {
        Row: {
          created_at: string
          deleted_at: string | null
          duration_s: number
          ended_at: string
          id: string
          language_id: string
          local_date: string
          note: string | null
          skill: Database["public"]["Enums"]["language_skill"]
          started_at: string
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          ended_at: string
          id: string
          language_id: string
          local_date: string
          note?: string | null
          skill: Database["public"]["Enums"]["language_skill"]
          started_at: string
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          ended_at?: string
          id?: string
          language_id?: string
          local_date?: string
          note?: string | null
          skill?: Database["public"]["Enums"]["language_skill"]
          started_at?: string
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "language_sessions_language_id_fkey"
            columns: ["language_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "language_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      languages: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          started_on: string
          starting_level: Database["public"]["Enums"]["cefr_level"] | null
          target_level: Database["public"]["Enums"]["cefr_level"] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          is_active?: boolean
          name: string
          started_on?: string
          starting_level?: Database["public"]["Enums"]["cefr_level"] | null
          target_level?: Database["public"]["Enums"]["cefr_level"] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          started_on?: string
          starting_level?: Database["public"]["Enums"]["cefr_level"] | null
          target_level?: Database["public"]["Enums"]["cefr_level"] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "languages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_items: {
        Row: {
          created_at: string
          food_id: string
          id: string
          meal_id: string
          quantity_g: number
          user_id: string
        }
        Insert: {
          created_at?: string
          food_id: string
          id: string
          meal_id: string
          quantity_g: number
          user_id: string
        }
        Update: {
          created_at?: string
          food_id?: string
          id?: string
          meal_id?: string
          quantity_g?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_items_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          created_at: string
          deleted_at: string | null
          eaten_at: string
          id: string
          local_date: string
          note: string | null
          slot: string
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          eaten_at: string
          id: string
          local_date: string
          note?: string | null
          slot?: string
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          eaten_at?: string
          id?: string
          local_date?: string
          note?: string | null
          slot?: string
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      measurements: {
        Row: {
          created_at: string
          deleted_at: string | null
          external_id: string | null
          id: string
          is_estimated: boolean
          local_date: string
          metric_id: string
          note: string | null
          occurred_at: string
          source: Database["public"]["Enums"]["measurement_source"]
          source_id: string | null
          source_table: string | null
          tz: string
          updated_at: string
          user_id: string
          value: number
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          external_id?: string | null
          id: string
          is_estimated?: boolean
          local_date: string
          metric_id: string
          note?: string | null
          occurred_at: string
          source?: Database["public"]["Enums"]["measurement_source"]
          source_id?: string | null
          source_table?: string | null
          tz: string
          updated_at?: string
          user_id: string
          value: number
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          external_id?: string | null
          id?: string
          is_estimated?: boolean
          local_date?: string
          metric_id?: string
          note?: string | null
          occurred_at?: string
          source?: Database["public"]["Enums"]["measurement_source"]
          source_id?: string | null
          source_table?: string | null
          tz?: string
          updated_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "measurements_metric_id_fkey"
            columns: ["metric_id"]
            isOneToOne: false
            referencedRelation: "metric_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "measurements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      metric_definitions: {
        Row: {
          canonical_unit: string
          correlatable: boolean
          created_at: string
          daily_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          direction: Database["public"]["Enums"]["metric_direction"]
          display_name: string
          display_precision: number
          domain_id: string
          id: string
          missing_policy: Database["public"]["Enums"]["missing_policy"]
          period_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          slug: string
          user_id: string | null
          value_type: Database["public"]["Enums"]["metric_value_type"]
        }
        Insert: {
          canonical_unit: string
          correlatable?: boolean
          created_at?: string
          daily_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          direction?: Database["public"]["Enums"]["metric_direction"]
          display_name: string
          display_precision?: number
          domain_id: string
          id?: string
          missing_policy?: Database["public"]["Enums"]["missing_policy"]
          period_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          slug: string
          user_id?: string | null
          value_type: Database["public"]["Enums"]["metric_value_type"]
        }
        Update: {
          canonical_unit?: string
          correlatable?: boolean
          created_at?: string
          daily_aggregation?: Database["public"]["Enums"]["metric_aggregation"]
          direction?: Database["public"]["Enums"]["metric_direction"]
          display_name?: string
          display_precision?: number
          domain_id?: string
          id?: string
          missing_policy?: Database["public"]["Enums"]["missing_policy"]
          period_aggregation?: Database["public"]["Enums"]["metric_aggregation"]
          slug?: string
          user_id?: string | null
          value_type?: Database["public"]["Enums"]["metric_value_type"]
        }
        Relationships: [
          {
            foreignKeyName: "metric_definitions_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metric_definitions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proficiency_assessments: {
        Row: {
          as_of_date: string
          created_at: string
          id: string
          language_id: string
          level: Database["public"]["Enums"]["cefr_level"]
          note: string | null
          source: string
          user_id: string
        }
        Insert: {
          as_of_date: string
          created_at?: string
          id: string
          language_id: string
          level: Database["public"]["Enums"]["cefr_level"]
          note?: string | null
          source: string
          user_id: string
        }
        Update: {
          as_of_date?: string
          created_at?: string
          id?: string
          language_id?: string
          level?: Database["public"]["Enums"]["cefr_level"]
          note?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proficiency_assessments_language_id_fkey"
            columns: ["language_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proficiency_assessments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          base_currency: string
          created_at: string
          day_start_offset_minutes: number
          display_name: string | null
          enabled_domains: string[]
          id: string
          locale: string
          onboarded_at: string | null
          theme_preference: string
          timezone: string
          unit_system: string
          updated_at: string
          week_starts_on: number
        }
        Insert: {
          base_currency?: string
          created_at?: string
          day_start_offset_minutes?: number
          display_name?: string | null
          enabled_domains?: string[]
          id: string
          locale?: string
          onboarded_at?: string | null
          theme_preference?: string
          timezone?: string
          unit_system?: string
          updated_at?: string
          week_starts_on?: number
        }
        Update: {
          base_currency?: string
          created_at?: string
          day_start_offset_minutes?: number
          display_name?: string | null
          enabled_domains?: string[]
          id?: string
          locale?: string
          onboarded_at?: string | null
          theme_preference?: string
          timezone?: string
          unit_system?: string
          updated_at?: string
          week_starts_on?: number
        }
        Relationships: []
      }
      projects: {
        Row: {
          client_id: string | null
          created_at: string
          currency: string | null
          id: string
          name: string
          rate_minor: number | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          currency?: string | null
          id: string
          name: string
          rate_minor?: number | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          name?: string
          rate_minor?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_rules: {
        Row: {
          account_id: string | null
          amount_minor: number
          category_id: string | null
          created_at: string
          currency: string
          description: string
          end_date: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          id: string
          interval: number
          is_active: boolean
          materialised_to: string | null
          occurrence_count: number | null
          start_date: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          amount_minor: number
          category_id?: string | null
          created_at?: string
          currency?: string
          description: string
          end_date?: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          id: string
          interval?: number
          is_active?: boolean
          materialised_to?: string | null
          occurrence_count?: number | null
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount_minor?: number
          category_id?: string | null
          created_at?: string
          currency?: string
          description?: string
          end_date?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          id?: string
          interval?: number
          is_active?: boolean
          materialised_to?: string | null
          occurrence_count?: number | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          created_at: string
          hour: number
          id: string
          is_enabled: boolean
          label: string
          minute: number
          updated_at: string
          user_id: string
          weekdays: number[]
        }
        Insert: {
          created_at?: string
          hour: number
          id: string
          is_enabled?: boolean
          label: string
          minute?: number
          updated_at?: string
          user_id: string
          weekdays?: number[]
        }
        Update: {
          created_at?: string
          hour?: number
          id?: string
          is_enabled?: boolean
          label?: string
          minute?: number
          updated_at?: string
          user_id?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "reminders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sleep_sessions: {
        Row: {
          bedtime: string
          created_at: string
          deleted_at: string | null
          duration_s: number
          id: string
          local_date: string
          note: string | null
          quality: number | null
          tz: string
          updated_at: string
          user_id: string
          wake_time: string
        }
        Insert: {
          bedtime: string
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          id: string
          local_date: string
          note?: string | null
          quality?: number | null
          tz: string
          updated_at?: string
          user_id: string
          wake_time: string
        }
        Update: {
          bedtime?: string
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          id?: string
          local_date?: string
          note?: string | null
          quality?: number | null
          tz?: string
          updated_at?: string
          user_id?: string
          wake_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "sleep_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sessions: {
        Row: {
          created_at: string
          deleted_at: string | null
          duration_s: number
          ended_at: string
          id: string
          local_date: string
          note: string | null
          pages: number | null
          started_at: string
          subject_id: string | null
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          ended_at: string
          id: string
          local_date: string
          note?: string | null
          pages?: number | null
          started_at: string
          subject_id?: string | null
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          duration_s?: number
          ended_at?: string
          id?: string
          local_date?: string
          note?: string | null
          pages?: number | null
          started_at?: string
          subject_id?: string | null
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_runs: {
        Row: {
          connection_id: string
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          rows_applied: number
          rows_fetched: number
          rows_skipped: number
          started_at: string
          user_id: string
        }
        Insert: {
          connection_id: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id: string
          rows_applied?: number
          rows_fetched?: number
          rows_skipped?: number
          started_at?: string
          user_id: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          rows_applied?: number
          rows_fetched?: number
          rows_skipped?: number
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_runs_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "integration_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sync_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_categories: {
        Row: {
          direction: string
          id: string
          name: string
          user_id: string | null
        }
        Insert: {
          direction: string
          id: string
          name: string
          user_id?: string | null
        }
        Update: {
          direction?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaction_categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string | null
          amount_minor: number
          base_amount_minor: number
          category_id: string | null
          created_at: string
          currency: string
          deleted_at: string | null
          description: string | null
          fx_rate_to_base: number
          id: string
          is_recurring: boolean
          local_date: string
          occurred_at: string
          recurrence_date: string | null
          recurring_rule_id: string | null
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          amount_minor: number
          base_amount_minor: number
          category_id?: string | null
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          fx_rate_to_base?: number
          id: string
          is_recurring?: boolean
          local_date: string
          occurred_at: string
          recurrence_date?: string | null
          recurring_rule_id?: string | null
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount_minor?: number
          base_amount_minor?: number
          category_id?: string | null
          created_at?: string
          currency?: string
          deleted_at?: string | null
          description?: string | null
          fx_rate_to_base?: number
          id?: string
          is_recurring?: boolean
          local_date?: string
          occurred_at?: string
          recurrence_date?: string | null
          recurring_rule_id?: string | null
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recurring_rule_id_fkey"
            columns: ["recurring_rule_id"]
            isOneToOne: false
            referencedRelation: "recurring_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vocabulary_snapshots: {
        Row: {
          as_of_date: string
          created_at: string
          id: string
          known_words: number
          language_id: string
          user_id: string
        }
        Insert: {
          as_of_date: string
          created_at?: string
          id: string
          known_words: number
          language_id: string
          user_id: string
        }
        Update: {
          as_of_date?: string
          created_at?: string
          id?: string
          known_words?: number
          language_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocabulary_snapshots_language_id_fkey"
            columns: ["language_id"]
            isOneToOne: false
            referencedRelation: "languages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vocabulary_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wellbeing_checkins: {
        Row: {
          created_at: string
          deleted_at: string | null
          energy: number | null
          focus: number | null
          id: string
          local_date: string
          mood: number | null
          note: string | null
          recorded_at: string
          stress: number | null
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          energy?: number | null
          focus?: number | null
          id: string
          local_date: string
          mood?: number | null
          note?: string | null
          recorded_at: string
          stress?: number | null
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          energy?: number | null
          focus?: number | null
          id?: string
          local_date?: string
          mood?: number | null
          note?: string | null
          recorded_at?: string
          stress?: number | null
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wellbeing_checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      work_sessions: {
        Row: {
          created_at: string
          currency: string | null
          deleted_at: string | null
          duration_s: number
          ended_at: string
          id: string
          is_billable: boolean
          is_deep_work: boolean
          is_meeting: boolean
          local_date: string
          note: string | null
          project_id: string | null
          rate_minor: number | null
          started_at: string
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          duration_s?: number
          ended_at: string
          id: string
          is_billable?: boolean
          is_deep_work?: boolean
          is_meeting?: boolean
          local_date: string
          note?: string | null
          project_id?: string | null
          rate_minor?: number | null
          started_at: string
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string | null
          deleted_at?: string | null
          duration_s?: number
          ended_at?: string
          id?: string
          is_billable?: boolean
          is_deep_work?: boolean
          is_meeting?: boolean
          local_date?: string
          note?: string | null
          project_id?: string | null
          rate_minor?: number | null
          started_at?: string
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          created_at: string
          distance_m: number | null
          duration_s: number | null
          exercise_id: string
          id: string
          is_warmup: boolean
          load_g: number | null
          reps: number | null
          rpe: number | null
          set_index: number
          user_id: string
          workout_id: string
        }
        Insert: {
          created_at?: string
          distance_m?: number | null
          duration_s?: number | null
          exercise_id: string
          id: string
          is_warmup?: boolean
          load_g?: number | null
          reps?: number | null
          rpe?: number | null
          set_index: number
          user_id: string
          workout_id: string
        }
        Update: {
          created_at?: string
          distance_m?: number | null
          duration_s?: number | null
          exercise_id?: string
          id?: string
          is_warmup?: boolean
          load_g?: number | null
          reps?: number | null
          rpe?: number | null
          set_index?: number
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          deleted_at: string | null
          ended_at: string | null
          id: string
          local_date: string
          modality: string
          note: string | null
          perceived_effort: number | null
          started_at: string
          tz: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          ended_at?: string | null
          id: string
          local_date: string
          modality?: string
          note?: string | null
          perceived_effort?: number | null
          started_at: string
          tz: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          ended_at?: string | null
          id?: string
          local_date?: string
          modality?: string
          note?: string | null
          perceived_effort?: number | null
          started_at?: string
          tz?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      compute_local_date: {
        Args: { p_at: string; p_offset_minutes?: number; p_tz: string }
        Returns: string
      }
      fx_rate_on: {
        Args: { p_base: string; p_date: string; p_quote: string }
        Returns: number
      }
      get_metric_catalogue: {
        Args: never
        Returns: {
          canonical_unit: string
          correlatable: boolean
          daily_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          direction: Database["public"]["Enums"]["metric_direction"]
          display_name: string
          display_precision: number
          domain_id: string
          missing_policy: Database["public"]["Enums"]["missing_policy"]
          period_aggregation: Database["public"]["Enums"]["metric_aggregation"]
          slug: string
          value_type: Database["public"]["Enums"]["metric_value_type"]
        }[]
      }
      get_metric_coverage: {
        Args: never
        Returns: {
          canonical_unit: string
          display_name: string
          first_date: string
          last_date: string
          logged_days: number
          metric_slug: string
        }[]
      }
      get_metric_series: {
        Args: { p_from: string; p_slugs: string[]; p_to: string }
        Returns: {
          last_value: number
          local_date: string
          max_value: number
          mean: number
          metric_slug: string
          min_value: number
          n: number
          total: number
        }[]
      }
      get_paired_series: {
        Args: {
          p_from: string
          p_metric_a: string
          p_metric_b: string
          p_to: string
        }
        Returns: {
          local_date: string
          value_a: number
          value_b: number
        }[]
      }
      project_meal: { Args: { p_meal_id: string }; Returns: undefined }
      project_net_worth: {
        Args: { p_from: string; p_user_id: string }
        Returns: undefined
      }
      project_workout: { Args: { p_workout_id: string }; Returns: undefined }
      system_metric_id: { Args: { p_slug: string }; Returns: string }
    }
    Enums: {
      account_kind:
        | "cash"
        | "savings"
        | "investment"
        | "superannuation"
        | "property"
        | "debt"
        | "credit"
      cefr_level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2"
      goal_kind:
        | "cumulative_total"
        | "target_value"
        | "daily_average"
        | "streak"
        | "reduction"
      goal_status: "active" | "achieved" | "missed" | "paused" | "archived"
      insight_provenance:
        | "raw"
        | "derived"
        | "trend"
        | "correlation"
        | "projection"
        | "goal"
        | "ai_interpretation"
      integration_status: "connected" | "error" | "disconnected"
      language_skill:
        | "listening"
        | "speaking"
        | "reading"
        | "writing"
        | "vocabulary"
        | "grammar"
      measurement_source:
        | "manual"
        | "timer"
        | "derived"
        | "imported"
        | "estimated"
      metric_aggregation: "sum" | "avg" | "last" | "max" | "min"
      metric_direction:
        | "higher_better"
        | "lower_better"
        | "target_band"
        | "neutral"
      metric_value_type:
        | "count"
        | "duration_s"
        | "distance_m"
        | "mass_g"
        | "volume_ml"
        | "energy_kcal"
        | "money_minor"
        | "ratio"
        | "score"
      missing_policy: "zero" | "carry_forward" | "gap"
      recurrence_frequency:
        | "daily"
        | "weekly"
        | "fortnightly"
        | "monthly"
        | "quarterly"
        | "yearly"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_kind: [
        "cash",
        "savings",
        "investment",
        "superannuation",
        "property",
        "debt",
        "credit",
      ],
      cefr_level: ["A1", "A2", "B1", "B2", "C1", "C2"],
      goal_kind: [
        "cumulative_total",
        "target_value",
        "daily_average",
        "streak",
        "reduction",
      ],
      goal_status: ["active", "achieved", "missed", "paused", "archived"],
      insight_provenance: [
        "raw",
        "derived",
        "trend",
        "correlation",
        "projection",
        "goal",
        "ai_interpretation",
      ],
      integration_status: ["connected", "error", "disconnected"],
      language_skill: [
        "listening",
        "speaking",
        "reading",
        "writing",
        "vocabulary",
        "grammar",
      ],
      measurement_source: [
        "manual",
        "timer",
        "derived",
        "imported",
        "estimated",
      ],
      metric_aggregation: ["sum", "avg", "last", "max", "min"],
      metric_direction: [
        "higher_better",
        "lower_better",
        "target_band",
        "neutral",
      ],
      metric_value_type: [
        "count",
        "duration_s",
        "distance_m",
        "mass_g",
        "volume_ml",
        "energy_kcal",
        "money_minor",
        "ratio",
        "score",
      ],
      missing_policy: ["zero", "carry_forward", "gap"],
      recurrence_frequency: [
        "daily",
        "weekly",
        "fortnightly",
        "monthly",
        "quarterly",
        "yearly",
      ],
    },
  },
} as const

