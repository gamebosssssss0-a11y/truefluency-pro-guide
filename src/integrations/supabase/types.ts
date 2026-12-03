export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_daily_usage: {
        Row: {
          day: string
          feature: string
          updated_at: string
          used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          feature: string
          updated_at?: string
          used?: number
          user_id: string
        }
        Update: {
          day?: string
          feature?: string
          updated_at?: string
          used?: number
          user_id?: string
        }
        Relationships: []
      }
      ai_question_sets: {
        Row: {
          course_code: string | null
          data: Json | null
          generated_at: string | null
          id: string
          questions: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_code?: string | null
          data?: Json | null
          generated_at?: string | null
          id?: string
          questions?: Json | null
          user_id?: string | null
        }
        Update: {
          course_code?: string | null
          data?: Json | null
          generated_at?: string | null
          id?: string
          questions?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          attempt_id: string | null
          course_code: string | null
          created_at: string
          event_name: string
          id: string
          material_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_id?: string | null
          course_code?: string | null
          created_at?: string
          event_name: string
          id?: string
          material_id?: string | null
          user_id: string
        }
        Update: {
          attempt_id?: string | null
          course_code?: string | null
          created_at?: string
          event_name?: string
          id?: string
          material_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      billing_consents: {
        Row: {
          accepted_at: string
          auto_renew: boolean
          consent_text: string
          first_amount_kobo: number
          first_renewal_on: string | null
          period_days: number
          plan: string
          recurring_amount_kobo: number | null
          ref: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          auto_renew: boolean
          consent_text: string
          first_amount_kobo: number
          first_renewal_on?: string | null
          period_days?: number
          plan: string
          recurring_amount_kobo?: number | null
          ref: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          auto_renew?: boolean
          consent_text?: string
          first_amount_kobo?: number
          first_renewal_on?: string | null
          period_days?: number
          plan?: string
          recurring_amount_kobo?: number | null
          ref?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_events: {
        Row: {
          event: string
          id: number
          outcome: string | null
          received_at: string
          ref: string | null
        }
        ComputedFields: never
        Insert: {
          event: string
          id?: number
          outcome?: string | null
          received_at?: string
          ref?: string | null
        }
        Update: {
          event?: string
          id?: number
          outcome?: string | null
          received_at?: string
          ref?: string | null
        }
        Relationships: []
      }
      billing_profiles: {
        Row: {
          auto_renew: boolean
          cancelled_at: string | null
          charge_lock_until: string | null
          created_at: string
          failed_attempts: number
          founding: boolean
          last_failure: string | null
          next_charge_at: string | null
          period_end: string | null
          period_start: string | null
          plan: string
          price_kobo: number
          provider: string
          provider_email: string | null
          provider_token_saved_at: string | null
          renewal_lead_days: number
          squad_auth_code: string | null
          squad_token: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          cancelled_at?: string | null
          charge_lock_until?: string | null
          created_at?: string
          failed_attempts?: number
          founding?: boolean
          last_failure?: string | null
          next_charge_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan: string
          price_kobo: number
          provider?: string
          provider_email?: string | null
          provider_token_saved_at?: string | null
          renewal_lead_days?: number
          squad_auth_code?: string | null
          squad_token?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          cancelled_at?: string | null
          charge_lock_until?: string | null
          created_at?: string
          failed_attempts?: number
          founding?: boolean
          last_failure?: string | null
          next_charge_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan?: string
          price_kobo?: number
          provider?: string
          provider_email?: string | null
          provider_token_saved_at?: string | null
          renewal_lead_days?: number
          squad_auth_code?: string | null
          squad_token?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          archived_at: string | null
          conversation_id: string
          course_code: string
          created_at: string | null
          id: string
          memory: string | null
          memory_upto: string | null
          state: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          conversation_id: string
          course_code: string
          created_at?: string | null
          id?: string
          memory?: string | null
          memory_upto?: string | null
          state?: NonNullable<Json>
          user_id: string
        }
        Update: {
          archived_at?: string | null
          conversation_id?: string
          course_code?: string
          created_at?: string | null
          id?: string
          memory?: string | null
          memory_upto?: string | null
          state?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      chat_flagged_uploads: {
        Row: {
          category: string
          created_at: string
          id: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          storage_path: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string | null
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string | null
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string | null
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_plan_allowances: {
        Row: {
          daily_tokens: number
          plan: string
          updated_at: string
          window_tokens: number
        }
        ComputedFields: never
        Insert: {
          daily_tokens: number
          plan: string
          updated_at?: string
          window_tokens: number
        }
        Update: {
          daily_tokens?: number
          plan?: string
          updated_at?: string
          window_tokens?: number
        }
        Relationships: []
      }
      chat_shares: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          is_revoked: boolean
          owner_id: string
          snapshot: NonNullable<Json>
          token: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          is_revoked?: boolean
          owner_id: string
          snapshot: NonNullable<Json>
          token: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          is_revoked?: boolean
          owner_id?: string
          snapshot?: NonNullable<Json>
          token?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      chat_token_usage: {
        Row: {
          day: string
          tokens: number
          turns: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          tokens?: number
          turns?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          day?: string
          tokens?: number
          turns?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_token_windows: {
        Row: {
          created_at: string
          tokens: number
          turns: number
          updated_at: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          tokens?: number
          turns?: number
          updated_at?: string
          user_id: string
          window_start: string
        }
        Update: {
          created_at?: string
          tokens?: number
          turns?: number
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      course_context: {
        Row: {
          content: string
          course_code: string
          created_at: string | null
          embedding: string | null
          id: string
          source_url: string | null
          tags: string[] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          content: string
          course_code: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          source_url?: string | null
          tags?: string[] | null
          title: string
        }
        Update: {
          content?: string
          course_code?: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          source_url?: string | null
          tags?: string[] | null
          title?: string
        }
        Relationships: []
      }
      course_materials: {
        Row: {
          course_code: string
          created_at: string | null
          extracted_content: string | null
          extraction_error: string | null
          extraction_status: string | null
          file_name: string
          file_path: string
          file_type: string
          full_text_index: string | null
          id: string
          is_peer_copy: boolean
          mime_type: string
          peer_alias: string | null
          published: boolean
          published_at: string | null
          show_owner_name: boolean
          show_owner_photo: boolean
          size_bytes: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_code: string
          created_at?: string | null
          extracted_content?: string | null
          extraction_error?: string | null
          extraction_status?: string | null
          file_name: string
          file_path: string
          file_type: string
          full_text_index?: string | null
          id?: string
          is_peer_copy?: boolean
          mime_type: string
          peer_alias?: string | null
          published?: boolean
          published_at?: string | null
          show_owner_name?: boolean
          show_owner_photo?: boolean
          size_bytes: number
          user_id?: string | null
        }
        Update: {
          course_code?: string
          created_at?: string | null
          extracted_content?: string | null
          extraction_error?: string | null
          extraction_status?: string | null
          file_name?: string
          file_path?: string
          file_type?: string
          full_text_index?: string | null
          id?: string
          is_peer_copy?: boolean
          mime_type?: string
          peer_alias?: string | null
          published?: boolean
          published_at?: string | null
          show_owner_name?: boolean
          show_owner_photo?: boolean
          size_bytes?: number
          user_id?: string | null
        }
        Relationships: []
      }
      course_topic_analysis: {
        Row: {
          analyzed_at: string | null
          course_code: string | null
          created_at: string | null
          id: string
          material_id: string | null
          topics: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          analyzed_at?: string | null
          course_code?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          topics?: Json | null
          user_id?: string | null
        }
        Update: {
          analyzed_at?: string | null
          course_code?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          topics?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      deleted_accounts: {
        Row: {
          deleted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          user_id: string
        }
        Update: {
          deleted_at?: string
          user_id?: string
        }
        Relationships: []
      }
      example_questions: {
        Row: {
          active: boolean
          course_key: string
          created_at: string
          id: number
          question: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          course_key: string
          created_at?: string
          id?: number
          question: NonNullable<Json>
        }
        Update: {
          active?: boolean
          course_key?: string
          created_at?: string
          id?: number
          question?: NonNullable<Json>
        }
        Relationships: []
      }
      flashcard_decks: {
        Row: {
          card_count: number
          course_code: string | null
          created_at: string | null
          id: string
          material_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_count?: number
          course_code?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          card_count?: number
          course_code?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      flashcard_rating_events: {
        Row: {
          course_code: string
          created_at: string
          flashcard_id: string | null
          id: string
          rating: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_code: string
          created_at?: string
          flashcard_id?: string | null
          id?: string
          rating: string
          user_id: string
        }
        Update: {
          course_code?: string
          created_at?: string
          flashcard_id?: string | null
          id?: string
          rating?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_rating_events_flashcard_id_fkey"
            columns: ["flashcard_id"]
            isOneToOne: false
            referencedRelation: "flashcards"
            referencedColumns: ["id"]
          },
        ]
      }
      flashcards: {
        Row: {
          back: string
          created_at: string | null
          deck_id: string
          difficulty: number | null
          due_at: string
          front: string
          id: string
          lapses: number
          last_reviewed_at: string | null
          reps: number
          source_excerpt: string | null
          stability: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back: string
          created_at?: string | null
          deck_id: string
          difficulty?: number | null
          due_at?: string
          front: string
          id?: string
          lapses?: number
          last_reviewed_at?: string | null
          reps?: number
          source_excerpt?: string | null
          stability?: number | null
          user_id: string
        }
        Update: {
          back?: string
          created_at?: string | null
          deck_id?: string
          difficulty?: number | null
          due_at?: string
          front?: string
          id?: string
          lapses?: number
          last_reviewed_at?: string | null
          reps?: number
          source_excerpt?: string | null
          stability?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "flashcard_decks"
            referencedColumns: ["id"]
          },
        ]
      }
      founding_seats: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          claimed_ref: string | null
          reserved_for: string | null
          reserved_ref: string | null
          reserved_until: string | null
          seat_no: number
          state: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_ref?: string | null
          reserved_for?: string | null
          reserved_ref?: string | null
          reserved_until?: string | null
          seat_no: number
          state?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_ref?: string | null
          reserved_for?: string | null
          reserved_ref?: string | null
          reserved_until?: string | null
          seat_no?: number
          state?: string
        }
        Relationships: []
      }
      gate_hits: {
        Row: {
          course_code: string | null
          created_at: string
          gate: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_code?: string | null
          created_at?: string
          gate: string
          id?: string
          user_id: string
        }
        Update: {
          course_code?: string | null
          created_at?: string
          gate?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      generated_question_log: {
        Row: {
          created_at: string | null
          id: string
          material_id: string
          question_stem: string
          topic: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          material_id: string
          question_stem: string
          topic?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          material_id?: string
          question_stem?: string
          topic?: string | null
          user_id?: string
        }
        Relationships: []
      }
      goal_plan_history: {
        Row: {
          exam_date: string | null
          id: string
          plan: NonNullable<Json>
          superseded_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exam_date?: string | null
          id?: string
          plan: NonNullable<Json>
          superseded_at?: string
          user_id: string
        }
        Update: {
          exam_date?: string | null
          id?: string
          plan?: NonNullable<Json>
          superseded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      library_shares: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          is_revoked: boolean
          material_id: string
          max_uses: number
          owner_id: string
          token: string
          use_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          is_revoked?: boolean
          material_id: string
          max_uses?: number
          owner_id: string
          token: string
          use_count?: number
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          is_revoked?: boolean
          material_id?: string
          max_uses?: number
          owner_id?: string
          token?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "library_shares_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "course_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      material_chunks: {
        Row: {
          chunk_index: number
          content: string
          course_code: string
          course_key: string | null
          created_at: string
          file_name: string | null
          id: number
          material_id: string
          page_end: number | null
          page_start: number | null
          tsv: unknown
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          content: string
          course_code: string
          course_key?: never
          created_at?: string
          file_name?: string | null
          id?: never
          material_id: string
          page_end?: number | null
          page_start?: number | null
          tsv?: never
          user_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          course_code?: string
          course_key?: never
          created_at?: string
          file_name?: string | null
          id?: never
          material_id?: string
          page_end?: number | null
          page_start?: number | null
          tsv?: never
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_chunks_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "course_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      material_questions: {
        Row: {
          answer: string | null
          body: string
          course_key: string
          id: number
          kind: string
          label: string | null
          material_id: string
          options: Json | null
          page: number | null
          section: string | null
          seq: number
          stem: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          body: string
          course_key: string
          id?: number
          kind: string
          label?: string | null
          material_id: string
          options?: Json | null
          page?: number | null
          section?: string | null
          seq: number
          stem: string
          user_id: string
        }
        Update: {
          answer?: string | null
          body?: string
          course_key?: string
          id?: number
          kind?: string
          label?: string | null
          material_id?: string
          options?: Json | null
          page?: number | null
          section?: string | null
          seq?: number
          stem?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_questions_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "course_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      material_scans: {
        Row: {
          blank_ranges: string | null
          course_key: string
          material_id: string
          pages: number | null
          question_count: number | null
          scanned_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blank_ranges?: string | null
          course_key: string
          material_id: string
          pages?: number | null
          question_count?: number | null
          scanned_at?: string
          user_id: string
        }
        Update: {
          blank_ranges?: string | null
          course_key?: string
          material_id?: string
          pages?: number | null
          question_count?: number | null
          scanned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_scans_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: true
            referencedRelation: "course_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      mock_attempt_results: {
        Row: {
          course_code: string
          created_at: string | null
          difficulty: string | null
          id: string
          item_type: string | null
          topic: string
          user_id: string
          was_correct: boolean
        }
        ComputedFields: never
        Insert: {
          course_code: string
          created_at?: string | null
          difficulty?: string | null
          id?: string
          item_type?: string | null
          topic: string
          user_id: string
          was_correct: boolean
        }
        Update: {
          course_code?: string
          created_at?: string | null
          difficulty?: string | null
          id?: string
          item_type?: string | null
          topic?: string
          user_id?: string
          was_correct?: boolean
        }
        Relationships: []
      }
      mock_attempts: {
        Row: {
          answers: Json | null
          correct: number | null
          course_code: string | null
          course_title: string | null
          data: Json | null
          id: string
          questions: Json | null
          score: number | null
          settings: Json | null
          submitted_at: string | null
          topics: Json | null
          total: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          correct?: number | null
          course_code?: string | null
          course_title?: string | null
          data?: Json | null
          id?: string
          questions?: Json | null
          score?: number | null
          settings?: Json | null
          submitted_at?: string | null
          topics?: Json | null
          total?: number | null
          user_id?: string | null
        }
        Update: {
          answers?: Json | null
          correct?: number | null
          course_code?: string | null
          course_title?: string | null
          data?: Json | null
          id?: string
          questions?: Json | null
          score?: number | null
          settings?: Json | null
          submitted_at?: string | null
          topics?: Json | null
          total?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      mock_jobs: {
        Row: {
          created_at: string | null
          error: string | null
          job_id: string
          result: Json | null
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          error?: string | null
          job_id: string
          result?: Json | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          error?: string | null
          job_id?: string
          result?: Json | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mock_shares: {
        Row: {
          attempt_id: string
          created_at: string
          expires_at: string
          id: string
          owner_id: string
          revoked_at: string | null
          snapshot: NonNullable<Json>
          token: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          created_at?: string
          expires_at?: string
          id?: string
          owner_id: string
          revoked_at?: string | null
          snapshot: NonNullable<Json>
          token: string
          visibility?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          owner_id?: string
          revoked_at?: string | null
          snapshot?: NonNullable<Json>
          token?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "mock_shares_attempt_owner_fk"
            columns: ["owner_id", "attempt_id"]
            isOneToOne: false
            referencedRelation: "mock_attempts"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      payment_dispute_events: {
        Row: {
          action: string
          actor: string
          at: string
          detail: string | null
          dispute_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          at?: string
          detail?: string | null
          dispute_id: string
          id?: number
        }
        Update: {
          action?: string
          actor?: string
          at?: string
          detail?: string | null
          dispute_id?: string
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_dispute_events_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "payment_disputes"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_disputes: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          public_note: string | null
          ref: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          tracking_no: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          public_note?: string | null
          ref?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tracking_no?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          public_note?: string | null
          ref?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          tracking_no?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_transactions: {
        Row: {
          amount_kobo: number
          applied_at: string | null
          checkout_url: string | null
          confirmed_at: string | null
          created_at: string
          currency: string
          founding_seat: number | null
          gateway_ref: string | null
          intro_price: boolean
          kind: string
          note: string | null
          period_end: string | null
          period_start: string | null
          plan: string
          provider: string
          receipt_no: string | null
          ref: string
          renewal_period: string | null
          standard_price_kobo: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          applied_at?: string | null
          checkout_url?: string | null
          confirmed_at?: string | null
          created_at?: string
          currency?: string
          founding_seat?: number | null
          gateway_ref?: string | null
          intro_price?: boolean
          kind: string
          note?: string | null
          period_end?: string | null
          period_start?: string | null
          plan: string
          provider?: string
          receipt_no?: string | null
          ref: string
          renewal_period?: string | null
          standard_price_kobo: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_kobo?: number
          applied_at?: string | null
          checkout_url?: string | null
          confirmed_at?: string | null
          created_at?: string
          currency?: string
          founding_seat?: number | null
          gateway_ref?: string | null
          intro_price?: boolean
          kind?: string
          note?: string | null
          period_end?: string | null
          period_start?: string | null
          plan?: string
          provider?: string
          receipt_no?: string | null
          ref?: string
          renewal_period?: string | null
          standard_price_kobo?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_path: string | null
          cgpa_actual: Json | null
          cgpa_inputs: Json | null
          cgpa_intro_seen: boolean | null
          cgpa_plan: Json | null
          data: Json | null
          department: string | null
          disclaimer_accepted: boolean | null
          display_name: string | null
          email: string | null
          faculty: string | null
          freeze_used_on: string | null
          freezes_available: number
          goal: Json | null
          has_completed_first_mock: boolean | null
          last_active_date: string | null
          last_qualifying_day: string | null
          level: number | null
          mastered_courses: Json | null
          setup_complete: boolean | null
          streak_days: number | null
          study_preference: Json | null
          timeline: Json | null
          tour_seen: boolean
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          cgpa_actual?: Json | null
          cgpa_inputs?: Json | null
          cgpa_intro_seen?: boolean | null
          cgpa_plan?: Json | null
          data?: Json | null
          department?: string | null
          disclaimer_accepted?: boolean | null
          display_name?: string | null
          email?: string | null
          faculty?: string | null
          freeze_used_on?: string | null
          freezes_available?: number
          goal?: Json | null
          has_completed_first_mock?: boolean | null
          last_active_date?: string | null
          last_qualifying_day?: string | null
          level?: number | null
          mastered_courses?: Json | null
          setup_complete?: boolean | null
          streak_days?: number | null
          study_preference?: Json | null
          timeline?: Json | null
          tour_seen?: boolean
          updated_at?: string | null
          user_id: string
        }
        Update: {
          avatar_path?: string | null
          cgpa_actual?: Json | null
          cgpa_inputs?: Json | null
          cgpa_intro_seen?: boolean | null
          cgpa_plan?: Json | null
          data?: Json | null
          department?: string | null
          disclaimer_accepted?: boolean | null
          display_name?: string | null
          email?: string | null
          faculty?: string | null
          freeze_used_on?: string | null
          freezes_available?: number
          goal?: Json | null
          has_completed_first_mock?: boolean | null
          last_active_date?: string | null
          last_qualifying_day?: string | null
          level?: number | null
          mastered_courses?: Json | null
          setup_complete?: boolean | null
          streak_days?: number | null
          study_preference?: Json | null
          timeline?: Json | null
          tour_seen?: boolean
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sbx_billing_consents: {
        Row: {
          accepted_at: string
          auto_renew: boolean
          consent_text: string
          first_amount_kobo: number
          first_renewal_on: string | null
          period_days: number
          plan: string
          recurring_amount_kobo: number | null
          ref: string
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          auto_renew: boolean
          consent_text: string
          first_amount_kobo: number
          first_renewal_on?: string | null
          period_days?: number
          plan: string
          recurring_amount_kobo?: number | null
          ref: string
          terms_version: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          auto_renew?: boolean
          consent_text?: string
          first_amount_kobo?: number
          first_renewal_on?: string | null
          period_days?: number
          plan?: string
          recurring_amount_kobo?: number | null
          ref?: string
          terms_version?: string
          user_id?: string
        }
        Relationships: []
      }
      sbx_billing_events: {
        Row: {
          event: string
          id: number
          outcome: string | null
          received_at: string
          ref: string | null
        }
        ComputedFields: never
        Insert: {
          event: string
          id?: number
          outcome?: string | null
          received_at?: string
          ref?: string | null
        }
        Update: {
          event?: string
          id?: number
          outcome?: string | null
          received_at?: string
          ref?: string | null
        }
        Relationships: []
      }
      sbx_billing_profiles: {
        Row: {
          auto_renew: boolean
          cancelled_at: string | null
          charge_lock_until: string | null
          created_at: string
          failed_attempts: number
          founding: boolean
          last_failure: string | null
          next_charge_at: string | null
          period_end: string | null
          period_start: string | null
          plan: string
          price_kobo: number
          provider: string
          provider_email: string | null
          provider_token_saved_at: string | null
          renewal_lead_days: number
          squad_auth_code: string | null
          squad_token: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          cancelled_at?: string | null
          charge_lock_until?: string | null
          created_at?: string
          failed_attempts?: number
          founding?: boolean
          last_failure?: string | null
          next_charge_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan: string
          price_kobo: number
          provider?: string
          provider_email?: string | null
          provider_token_saved_at?: string | null
          renewal_lead_days?: number
          squad_auth_code?: string | null
          squad_token?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          cancelled_at?: string | null
          charge_lock_until?: string | null
          created_at?: string
          failed_attempts?: number
          founding?: boolean
          last_failure?: string | null
          next_charge_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan?: string
          price_kobo?: number
          provider?: string
          provider_email?: string | null
          provider_token_saved_at?: string | null
          renewal_lead_days?: number
          squad_auth_code?: string | null
          squad_token?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sbx_founding_seats: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          claimed_ref: string | null
          reserved_for: string | null
          reserved_ref: string | null
          reserved_until: string | null
          seat_no: number
          state: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_ref?: string | null
          reserved_for?: string | null
          reserved_ref?: string | null
          reserved_until?: string | null
          seat_no: number
          state?: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_ref?: string | null
          reserved_for?: string | null
          reserved_ref?: string | null
          reserved_until?: string | null
          seat_no?: number
          state?: string
        }
        Relationships: []
      }
      sbx_payment_transactions: {
        Row: {
          amount_kobo: number
          applied_at: string | null
          checkout_url: string | null
          confirmed_at: string | null
          created_at: string
          currency: string
          founding_seat: number | null
          gateway_ref: string | null
          intro_price: boolean
          kind: string
          note: string | null
          period_end: string | null
          period_start: string | null
          plan: string
          provider: string
          receipt_no: string | null
          ref: string
          renewal_period: string | null
          standard_price_kobo: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_kobo: number
          applied_at?: string | null
          checkout_url?: string | null
          confirmed_at?: string | null
          created_at?: string
          currency?: string
          founding_seat?: number | null
          gateway_ref?: string | null
          intro_price?: boolean
          kind: string
          note?: string | null
          period_end?: string | null
          period_start?: string | null
          plan: string
          provider?: string
          receipt_no?: string | null
          ref: string
          renewal_period?: string | null
          standard_price_kobo: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_kobo?: number
          applied_at?: string | null
          checkout_url?: string | null
          confirmed_at?: string | null
          created_at?: string
          currency?: string
          founding_seat?: number | null
          gateway_ref?: string | null
          intro_price?: boolean
          kind?: string
          note?: string | null
          period_end?: string | null
          period_start?: string | null
          plan?: string
          provider?: string
          receipt_no?: string | null
          ref?: string
          renewal_period?: string | null
          standard_price_kobo?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sbx_subscriptions: {
        Row: {
          created_at: string
          paid_until: string | null
          paying_user_number: number | null
          tier: string
          trial_ends_at: string
          trial_started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          paid_until?: string | null
          paying_user_number?: number | null
          tier?: string
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          paid_until?: string | null
          paying_user_number?: number | null
          tier?: string
          trial_ends_at?: string
          trial_started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      security_grant_backup: {
        Row: {
          batch: string
          grantee: string
          id: number
          kind: string
          object: string
          privilege: string
          taken_at: string
        }
        ComputedFields: never
        Insert: {
          batch: string
          grantee: string
          id?: number
          kind: string
          object: string
          privilege: string
          taken_at?: string
        }
        Update: {
          batch?: string
          grantee?: string
          id?: number
          kind?: string
          object?: string
          privilege?: string
          taken_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          id: boolean
          maintenance_message: string
          maintenance_mode: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          maintenance_message?: string
          maintenance_mode?: boolean
          updated_at?: string
        }
        Update: {
          id?: boolean
          maintenance_message?: string
          maintenance_mode?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string | null
          id: string
          is_admin: boolean
          paid_until: string | null
          paying_user_number: number | null
          tier: string | null
          trial_ends_at: string | null
          trial_started_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_admin?: boolean
          paid_until?: string | null
          paying_user_number?: number | null
          tier?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_admin?: boolean
          paid_until?: string | null
          paying_user_number?: number | null
          tier?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      tutor_sessions: {
        Row: {
          committed_at: string | null
          created_at: string
          day: string
          reserved_until: string
          session_key: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          committed_at?: string | null
          created_at?: string
          day: string
          reserved_until: string
          session_key: string
          state?: string
          user_id: string
        }
        Update: {
          committed_at?: string | null
          created_at?: string
          day?: string
          reserved_until?: string
          session_key?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      usage_counters: {
        Row: {
          count: number | null
          created_at: string | null
          day: string
          feature: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          count?: number | null
          created_at?: string | null
          day: string
          feature: string
          id?: string
          user_id?: string | null
        }
        Update: {
          count?: number | null
          created_at?: string | null
          day?: string
          feature?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_courses: {
        Row: {
          course_code: string | null
          course_name: string | null
          created_at: string | null
          id: string
          label_override: string | null
          source: string | null
          status: string | null
          test_settings: Json | null
          title: string | null
          units: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          course_code?: string | null
          course_name?: string | null
          created_at?: string | null
          id?: string
          label_override?: string | null
          source?: string | null
          status?: string | null
          test_settings?: Json | null
          title?: string | null
          units?: number | null
          user_id?: string | null
        }
        Update: {
          course_code?: string | null
          course_name?: string | null
          created_at?: string | null
          id?: string
          label_override?: string | null
          source?: string | null
          status?: string | null
          test_settings?: Json | null
          title?: string | null
          units?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _chat_now: { Args: Record<PropertyKey, never>; Returns: string }
      _chat_window_state: {
        Args: { p_now: string; p_plan: string; p_user: string }
        Returns: {
          allowed: boolean
          day_cap: number
          day_resets_at: string
          day_used: number
          reason: string
          resets_at: string
          server_now: string
          window_cap: number
          window_start: string
          window_turns: number
          window_used: number
        }[]
      }
      admin_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      ai_daily_consume: {
        Args: { p_feature: string; p_limit: number; p_user: string }
        Returns: {
          allowed: boolean
          used: number
        }[]
      }
      ai_daily_release: {
        Args: { p_feature: string; p_user: string }
        Returns: number
      }
      billing_apply_payment: {
        Args: {
          p_auth_code?: string
          p_gateway_ref: string
          p_paid_kobo: number
          p_ref: string
          p_token?: string
        }
        Returns: Json
      }
      billing_attach_token: {
        Args: { p_auth_code?: string; p_ref: string; p_token: string }
        Returns: Json
      }
      billing_cancel: { Args: { p_user: string }; Returns: Json }
      billing_claim_due: {
        Args: { p_limit?: number }
        Returns: {
          amount_kobo: number
          attempt: number
          plan: string
          ref: string
          renewal_period: string
          token: string
          user_id: string
        }[]
      }
      billing_close_account: { Args: { p_user: string }; Returns: Json }
      billing_first_charge_at: {
        Args: { p_end: string; p_first_on: string }
        Returns: string
      }
      billing_next_charge_at: {
        Args: { p_end: string; p_first_on?: string; p_lead: number }
        Returns: string
      }
      billing_record_failure: {
        Args: { p_reason: string; p_ref: string; p_status?: string }
        Returns: Json
      }
      billing_release_seat: { Args: { p_ref: string }; Returns: undefined }
      billing_reserve_seat: {
        Args: { p_minutes?: number; p_ref: string; p_user: string }
        Returns: number
      }
      chat_day_start: { Args: { p_at?: string }; Returns: string }
      chat_token_usage_prune: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      chat_tokens_add: {
        Args: { p_day: string; p_tokens: number; p_user_id: string }
        Returns: number
      }
      chat_tokens_add_window: {
        Args: {
          p_tokens: number
          p_turns?: number
          p_user_id: string
          p_window_start: string
        }
        Returns: number
      }
      chat_turn_add: {
        Args: { p_day: string; p_user_id: string }
        Returns: number
      }
      chat_window_add: {
        Args: { p_tokens: number; p_user: string }
        Returns: number
      }
      chat_window_adjust: {
        Args: {
          p_delta: number
          p_turn_delta?: number
          p_user: string
          p_window_start: string
        }
        Returns: number
      }
      chat_window_reserve: {
        Args: { p_deposit: number; p_plan: string; p_user: string }
        Returns: {
          allowed: boolean
          day_cap: number
          day_resets_at: string
          day_used: number
          reason: string
          resets_at: string
          server_now: string
          window_cap: number
          window_start: string
          window_turns: number
          window_used: number
        }[]
      }
      chat_window_start: { Args: { p_at?: string }; Returns: string }
      chat_window_status: {
        Args: { p_plan: string; p_user: string }
        Returns: {
          allowed: boolean
          day_cap: number
          day_resets_at: string
          day_used: number
          reason: string
          resets_at: string
          server_now: string
          window_cap: number
          window_start: string
          window_turns: number
          window_used: number
        }[]
      }
      flashcard_rating_counts: {
        Args: { p_course_code: string }
        Returns: {
          rating: string
          total: number
        }[]
      }
      founding_seats_left: { Args: Record<PropertyKey, never>; Returns: number }
      get_maintenance_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          maintenance_message: string
          maintenance_mode: boolean
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      index_material_chunks: {
        Args: { p_material_id: string }
        Returns: number
      }
      match_course_context: {
        Args: {
          match_count?: number
          match_course_code: string
          query_embedding: string
        }
        Returns: {
          content: string
          similarity: number
          title: string
        }[]
      }
      record_flashcard_rating: {
        Args: { p_flashcard_id: string; p_rating: string }
        Returns: boolean
      }
      record_mock_streak: {
        Args: { answered_count: number }
        Returns: {
          event: string
          freeze_used_on: string
          freezes_available: number
          last_active_date: string
          streak_days: number
          today_wat: string
        }[]
      }
      record_study_activity: {
        Args: Record<PropertyKey, never>
        Returns: {
          event: string
          freeze_used_on: string
          freezes_available: number
          last_active_date: string
          streak_days: number
          today_wat: string
        }[]
      }
      sbx_billing_apply_payment: {
        Args: {
          p_auth_code?: string
          p_gateway_ref: string
          p_paid_kobo: number
          p_ref: string
          p_token?: string
        }
        Returns: Json
      }
      sbx_billing_attach_token: {
        Args: { p_auth_code?: string; p_ref: string; p_token: string }
        Returns: Json
      }
      sbx_billing_cancel: { Args: { p_user: string }; Returns: Json }
      sbx_billing_claim_due: {
        Args: { p_limit?: number }
        Returns: {
          amount_kobo: number
          attempt: number
          plan: string
          ref: string
          renewal_period: string
          token: string
          user_id: string
        }[]
      }
      sbx_billing_first_charge_at: {
        Args: { p_end: string; p_first_on: string }
        Returns: string
      }
      sbx_billing_next_charge_at: {
        Args: { p_end: string; p_first_on?: string; p_lead: number }
        Returns: string
      }
      sbx_billing_record_failure: {
        Args: { p_reason: string; p_ref: string; p_status?: string }
        Returns: Json
      }
      sbx_billing_release_seat: { Args: { p_ref: string }; Returns: undefined }
      sbx_billing_reserve_seat: {
        Args: { p_minutes?: number; p_ref: string; p_user: string }
        Returns: number
      }
      sbx_founding_seats_left: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      search_material_chunks: {
        Args: {
          p_course_key: string
          p_limit?: number
          p_query: string
          p_user_id: string
        }
        Returns: {
          chunk_index: number
          content: string
          file_name: string
          file_type: string
          material_id: string
          page_end: number
          page_start: number
          rank: number
        }[]
      }
      tutor_commit: {
        Args: { p_day: string; p_key: string; p_user: string }
        Returns: Json
      }
      tutor_release: { Args: { p_key: string; p_user: string }; Returns: Json }
      tutor_reserve: {
        Args: {
          p_day: string
          p_hold_seconds: number
          p_key: string
          p_limit: number
          p_user: string
        }
        Returns: Json
      }
      tutor_used: { Args: { p_day: string; p_user: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
