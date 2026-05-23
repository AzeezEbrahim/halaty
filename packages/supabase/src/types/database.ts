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
      ai_credit_transactions: {
        Row: {
          created_at: string
          credits_used: number
          id: string
          operation: string
          reference_id: string | null
          reference_type: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_used: number
          id?: string
          operation: string
          reference_id?: string | null
          reference_type?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          credits_used?: number
          id?: string
          operation?: string
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_credits: {
        Row: {
          created_at: string
          credits_monthly_allocation: number
          credits_remaining: number
          id: string
          period_end: string
          period_start: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_monthly_allocation: number
          credits_remaining?: number
          id?: string
          period_end: string
          period_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credits_monthly_allocation?: number
          credits_remaining?: number
          id?: string
          period_end?: string
          period_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_credits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          ip_address: unknown
          new_values: Json | null
          old_values: Json | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          ip_address?: unknown
          new_values?: Json | null
          old_values?: Json | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          ip_address?: unknown
          new_values?: Json | null
          old_values?: Json | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          payload: Json | null
          processed_at: string
        }
        Insert: {
          event_id: string
          event_type: string
          payload?: Json | null
          processed_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          payload?: Json | null
          processed_at?: string
        }
        Relationships: []
      }
      canonical_concepts: {
        Row: {
          aliases: string[] | null
          canonical_code: string | null
          canonical_name: string
          canonical_unit: string | null
          category: string | null
          code_system: string | null
          concept_type: string
          created_at: string | null
          embedding: string | null
          id: string
          metadata: Json | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          aliases?: string[] | null
          canonical_code?: string | null
          canonical_name: string
          canonical_unit?: string | null
          category?: string | null
          code_system?: string | null
          concept_type: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          metadata?: Json | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          aliases?: string[] | null
          canonical_code?: string | null
          canonical_name?: string
          canonical_unit?: string | null
          category?: string | null
          code_system?: string | null
          concept_type?: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          metadata?: Json | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "canonical_concepts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      case_studies: {
        Row: {
          created_at: string
          created_by_user_id: string
          description: string
          id: string
          idempotency_key: string | null
          profile_id: string
          profile_visibility: Json
          title: string
          updated_at: string
          voice_note_id: string | null
        }
        Insert: {
          created_at?: string
          created_by_user_id: string
          description?: string
          id?: string
          idempotency_key?: string | null
          profile_id: string
          profile_visibility?: Json
          title: string
          updated_at?: string
          voice_note_id?: string | null
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          description?: string
          id?: string
          idempotency_key?: string | null
          profile_id?: string
          profile_visibility?: Json
          title?: string
          updated_at?: string
          voice_note_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_studies_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_studies_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_studies_voice_note_id_fkey"
            columns: ["voice_note_id"]
            isOneToOne: false
            referencedRelation: "voice_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      case_study_items: {
        Row: {
          case_study_id: string
          context_notes: string
          created_at: string
          display_order: number
          document_id: string | null
          id: string
          imaging_study_id: string | null
          include_ai_summary: boolean
          include_extracted_data: boolean
          linked_imaging_item_id: string | null
          medication_id: string | null
        }
        Insert: {
          case_study_id: string
          context_notes?: string
          created_at?: string
          display_order?: number
          document_id?: string | null
          id?: string
          imaging_study_id?: string | null
          include_ai_summary?: boolean
          include_extracted_data?: boolean
          linked_imaging_item_id?: string | null
          medication_id?: string | null
        }
        Update: {
          case_study_id?: string
          context_notes?: string
          created_at?: string
          display_order?: number
          document_id?: string | null
          id?: string
          imaging_study_id?: string | null
          include_ai_summary?: boolean
          include_extracted_data?: boolean
          linked_imaging_item_id?: string | null
          medication_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "case_study_items_case_study_id_fkey"
            columns: ["case_study_id"]
            isOneToOne: false
            referencedRelation: "case_studies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_study_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_study_items_imaging_study_id_fkey"
            columns: ["imaging_study_id"]
            isOneToOne: false
            referencedRelation: "imaging_studies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_study_items_linked_imaging_item_id_fkey"
            columns: ["linked_imaging_item_id"]
            isOneToOne: false
            referencedRelation: "case_study_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "case_study_items_medication_id_fkey"
            columns: ["medication_id"]
            isOneToOne: false
            referencedRelation: "medications"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_attachments: {
        Row: {
          conversation_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size_bytes: number
          id: string
          message_id: string
          mime_type: string
          storage_bucket: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size_bytes?: number
          id?: string
          message_id: string
          mime_type?: string
          storage_bucket?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size_bytes?: number
          id?: string
          message_id?: string
          mime_type?: string
          storage_bucket?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_attachments_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachments: Json
          content: string
          context_references: Json
          conversation_id: string
          created_at: string
          id: string
          llm_provider: string | null
          role: string
          sources: Json | null
        }
        Insert: {
          attachments?: Json
          content: string
          context_references?: Json
          conversation_id: string
          created_at?: string
          id?: string
          llm_provider?: string | null
          role: string
          sources?: Json | null
        }
        Update: {
          attachments?: Json
          content?: string
          context_references?: Json
          conversation_id?: string
          created_at?: string
          id?: string
          llm_provider?: string | null
          role?: string
          sources?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          is_archived: boolean
          profile_id: string
          share_token: string | null
          shared_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_archived?: boolean
          profile_id: string
          share_token?: string | null
          shared_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_archived?: boolean
          profile_id?: string
          share_token?: string | null
          shared_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnoses: {
        Row: {
          ai_notes: string | null
          code_system: string | null
          created_at: string
          diagnosis_code: string | null
          diagnosis_date: string | null
          document_id: string
          extraction_confidence: number | null
          id: string
          mapping_method: string | null
          name: string
          needs_review: boolean | null
          profile_id: string
        }
        Insert: {
          ai_notes?: string | null
          code_system?: string | null
          created_at?: string
          diagnosis_code?: string | null
          diagnosis_date?: string | null
          document_id: string
          extraction_confidence?: number | null
          id?: string
          mapping_method?: string | null
          name: string
          needs_review?: boolean | null
          profile_id: string
        }
        Update: {
          ai_notes?: string | null
          code_system?: string | null
          created_at?: string
          diagnosis_code?: string | null
          diagnosis_date?: string | null
          document_id?: string
          extraction_confidence?: number | null
          id?: string
          mapping_method?: string | null
          name?: string
          needs_review?: boolean | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnoses_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnoses_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_embeddings: {
        Row: {
          chunk_index: number
          chunk_text: string
          created_at: string
          document_id: string | null
          embedding: string
          id: string
          metadata: Json | null
          profile_id: string
        }
        Insert: {
          chunk_index: number
          chunk_text: string
          created_at?: string
          document_id?: string | null
          embedding: string
          id?: string
          metadata?: Json | null
          profile_id: string
        }
        Update: {
          chunk_index?: number
          chunk_text?: string
          created_at?: string
          document_id?: string | null
          embedding?: string
          id?: string
          metadata?: Json | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_embeddings_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_embeddings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          ai_metadata: Json | null
          ai_suggestions: Json | null
          ai_summary: string | null
          created_at: string
          doctor_name: string | null
          document_date: string | null
          extracted_text: string | null
          file_format: Database["public"]["Enums"]["document_format"]
          file_name: string
          file_path: string
          file_size_bytes: number
          hospital_name: string | null
          id: string
          llm_provider: string | null
          notes: string
          processing_status: Database["public"]["Enums"]["processing_status"]
          profile_id: string
          tags: string[]
          thumbnail_path: string | null
          title: string
          updated_at: string
        }
        Insert: {
          ai_metadata?: Json | null
          ai_suggestions?: Json | null
          ai_summary?: string | null
          created_at?: string
          doctor_name?: string | null
          document_date?: string | null
          extracted_text?: string | null
          file_format: Database["public"]["Enums"]["document_format"]
          file_name: string
          file_path: string
          file_size_bytes: number
          hospital_name?: string | null
          id?: string
          llm_provider?: string | null
          notes?: string
          processing_status?: Database["public"]["Enums"]["processing_status"]
          profile_id: string
          tags?: string[]
          thumbnail_path?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          ai_metadata?: Json | null
          ai_suggestions?: Json | null
          ai_summary?: string | null
          created_at?: string
          doctor_name?: string | null
          document_date?: string | null
          extracted_text?: string | null
          file_format?: Database["public"]["Enums"]["document_format"]
          file_name?: string
          file_path?: string
          file_size_bytes?: number
          hospital_name?: string | null
          id?: string
          llm_provider?: string | null
          notes?: string
          processing_status?: Database["public"]["Enums"]["processing_status"]
          profile_id?: string
          tags?: string[]
          thumbnail_path?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_2fa_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          used: boolean
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          id?: string
          used?: boolean
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          used?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_2fa_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      extraction_sources: {
        Row: {
          bounding_box: Json | null
          char_interval: Json | null
          confidence: number | null
          created_at: string
          document_id: string
          entity_id: string | null
          entity_table: string | null
          entity_type: string
          id: string
          page_number: number | null
          profile_id: string
          raw_text: string | null
          source_type: string | null
        }
        Insert: {
          bounding_box?: Json | null
          char_interval?: Json | null
          confidence?: number | null
          created_at?: string
          document_id: string
          entity_id?: string | null
          entity_table?: string | null
          entity_type: string
          id?: string
          page_number?: number | null
          profile_id: string
          raw_text?: string | null
          source_type?: string | null
        }
        Update: {
          bounding_box?: Json | null
          char_interval?: Json | null
          confidence?: number | null
          created_at?: string
          document_id?: string
          entity_id?: string | null
          entity_table?: string | null
          entity_type?: string
          id?: string
          page_number?: number | null
          profile_id?: string
          raw_text?: string | null
          source_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "extraction_sources_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_sources_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      imaging_instances: {
        Row: {
          created_at: string
          dicom_metadata: Json | null
          file_path: string
          height: number | null
          id: string
          instance_number: number | null
          series_id: string
          sop_class_uid: string | null
          sop_instance_uid: string
          width: number | null
        }
        Insert: {
          created_at?: string
          dicom_metadata?: Json | null
          file_path: string
          height?: number | null
          id?: string
          instance_number?: number | null
          series_id: string
          sop_class_uid?: string | null
          sop_instance_uid: string
          width?: number | null
        }
        Update: {
          created_at?: string
          dicom_metadata?: Json | null
          file_path?: string
          height?: number | null
          id?: string
          instance_number?: number | null
          series_id?: string
          sop_class_uid?: string | null
          sop_instance_uid?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "imaging_instances_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "imaging_series"
            referencedColumns: ["id"]
          },
        ]
      }
      imaging_series: {
        Row: {
          created_at: string
          id: string
          image_count: number
          modality: Database["public"]["Enums"]["imaging_modality"]
          series_description: string | null
          series_instance_uid: string
          series_number: number | null
          study_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          image_count?: number
          modality: Database["public"]["Enums"]["imaging_modality"]
          series_description?: string | null
          series_instance_uid: string
          series_number?: number | null
          study_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_count?: number
          modality?: Database["public"]["Enums"]["imaging_modality"]
          series_description?: string | null
          series_instance_uid?: string
          series_number?: number | null
          study_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imaging_series_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "imaging_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      imaging_studies: {
        Row: {
          ai_summary: string | null
          body_part: string | null
          created_at: string
          folder_path: string
          id: string
          image_count: number
          modality: Database["public"]["Enums"]["imaging_modality"]
          processing_status: Database["public"]["Enums"]["processing_status"]
          profile_id: string
          series_count: number
          study_date: string | null
          study_instance_uid: string
          title: string
          updated_at: string
        }
        Insert: {
          ai_summary?: string | null
          body_part?: string | null
          created_at?: string
          folder_path: string
          id?: string
          image_count?: number
          modality: Database["public"]["Enums"]["imaging_modality"]
          processing_status?: Database["public"]["Enums"]["processing_status"]
          profile_id: string
          series_count?: number
          study_date?: string | null
          study_instance_uid: string
          title: string
          updated_at?: string
        }
        Update: {
          ai_summary?: string | null
          body_part?: string | null
          created_at?: string
          folder_path?: string
          id?: string
          image_count?: number
          modality?: Database["public"]["Enums"]["imaging_modality"]
          processing_status?: Database["public"]["Enums"]["processing_status"]
          profile_id?: string
          series_count?: number
          study_date?: string | null
          study_instance_uid?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "imaging_studies_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_results: {
        Row: {
          ai_notes: string | null
          canonical_name: string | null
          canonical_unit: string | null
          category: string | null
          created_at: string
          db_reference_max: number | null
          db_reference_min: number | null
          document_id: string
          extraction_confidence: number | null
          id: string
          is_abnormal: boolean
          is_critical: boolean
          mapping_method: string | null
          needs_review: boolean | null
          normalized_value: number | null
          notes: string | null
          original_reference_max: number | null
          original_reference_min: number | null
          profile_id: string
          raw_value_text: string | null
          reference_max: number | null
          reference_min: number | null
          sort_order: number
          test_code: string | null
          test_date: string | null
          test_name: string
          unit: string
          updated_at: string
          value: number
          verified_by_user: boolean
        }
        Insert: {
          ai_notes?: string | null
          canonical_name?: string | null
          canonical_unit?: string | null
          category?: string | null
          created_at?: string
          db_reference_max?: number | null
          db_reference_min?: number | null
          document_id: string
          extraction_confidence?: number | null
          id?: string
          is_abnormal?: boolean
          is_critical?: boolean
          mapping_method?: string | null
          needs_review?: boolean | null
          normalized_value?: number | null
          notes?: string | null
          original_reference_max?: number | null
          original_reference_min?: number | null
          profile_id: string
          raw_value_text?: string | null
          reference_max?: number | null
          reference_min?: number | null
          sort_order?: number
          test_code?: string | null
          test_date?: string | null
          test_name: string
          unit: string
          updated_at?: string
          value: number
          verified_by_user?: boolean
        }
        Update: {
          ai_notes?: string | null
          canonical_name?: string | null
          canonical_unit?: string | null
          category?: string | null
          created_at?: string
          db_reference_max?: number | null
          db_reference_min?: number | null
          document_id?: string
          extraction_confidence?: number | null
          id?: string
          is_abnormal?: boolean
          is_critical?: boolean
          mapping_method?: string | null
          needs_review?: boolean | null
          normalized_value?: number | null
          notes?: string | null
          original_reference_max?: number | null
          original_reference_min?: number | null
          profile_id?: string
          raw_value_text?: string | null
          reference_max?: number | null
          reference_min?: number | null
          sort_order?: number
          test_code?: string | null
          test_date?: string | null
          test_name?: string
          unit?: string
          updated_at?: string
          value?: number
          verified_by_user?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      login_allowlist: {
        Row: {
          created_at: string
          email: string
        }
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      medications: {
        Row: {
          ai_notes: string | null
          ai_suggested: boolean | null
          created_at: string
          dosage_amount: number | null
          dosage_unit: string | null
          end_date: string | null
          frequency_count: number | null
          frequency_unit: string | null
          id: string
          instructions: string
          is_active: boolean
          medication_code: string | null
          name: string
          photo_path: string | null
          prescribed_by: string | null
          prescribed_for: string | null
          prescription_document_id: string | null
          profile_id: string
          related_imaging_id: string | null
          source_document_id: string | null
          start_date: string | null
          updated_at: string
          user_confirmed: boolean | null
        }
        Insert: {
          ai_notes?: string | null
          ai_suggested?: boolean | null
          created_at?: string
          dosage_amount?: number | null
          dosage_unit?: string | null
          end_date?: string | null
          frequency_count?: number | null
          frequency_unit?: string | null
          id?: string
          instructions?: string
          is_active?: boolean
          medication_code?: string | null
          name: string
          photo_path?: string | null
          prescribed_by?: string | null
          prescribed_for?: string | null
          prescription_document_id?: string | null
          profile_id: string
          related_imaging_id?: string | null
          source_document_id?: string | null
          start_date?: string | null
          updated_at?: string
          user_confirmed?: boolean | null
        }
        Update: {
          ai_notes?: string | null
          ai_suggested?: boolean | null
          created_at?: string
          dosage_amount?: number | null
          dosage_unit?: string | null
          end_date?: string | null
          frequency_count?: number | null
          frequency_unit?: string | null
          id?: string
          instructions?: string
          is_active?: boolean
          medication_code?: string | null
          name?: string
          photo_path?: string | null
          prescribed_by?: string | null
          prescribed_for?: string | null
          prescription_document_id?: string | null
          profile_id?: string
          related_imaging_id?: string | null
          source_document_id?: string | null
          start_date?: string | null
          updated_at?: string
          user_confirmed?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "medications_prescription_document_id_fkey"
            columns: ["prescription_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medications_related_imaging_id_fkey"
            columns: ["related_imaging_id"]
            isOneToOne: false
            referencedRelation: "imaging_studies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medications_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          dismissed_at: string | null
          id: string
          message: string
          priority: Database["public"]["Enums"]["notification_priority"]
          read_at: string | null
          reference_id: string | null
          reference_type: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          message: string
          priority?: Database["public"]["Enums"]["notification_priority"]
          read_at?: string | null
          reference_id?: string | null
          reference_type?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          message?: string
          priority?: Database["public"]["Enums"]["notification_priority"]
          read_at?: string | null
          reference_id?: string | null
          reference_type?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      processing_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          document_id: string | null
          error: string | null
          id: string
          imaging_study_id: string | null
          job_type: string
          pgboss_job_id: string | null
          progress_percent: number
          result: Json | null
          started_at: string | null
          status: Database["public"]["Enums"]["processing_status"]
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          document_id?: string | null
          error?: string | null
          id?: string
          imaging_study_id?: string | null
          job_type: string
          pgboss_job_id?: string | null
          progress_percent?: number
          result?: Json | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["processing_status"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          document_id?: string | null
          error?: string | null
          id?: string
          imaging_study_id?: string | null
          job_type?: string
          pgboss_job_id?: string | null
          progress_percent?: number
          result?: Json | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["processing_status"]
        }
        Relationships: [
          {
            foreignKeyName: "processing_jobs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processing_jobs_imaging_study_id_fkey"
            columns: ["imaging_study_id"]
            isOneToOne: false
            referencedRelation: "imaging_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          allergies: string[]
          avatar_color: string | null
          avatar_url: string | null
          blood_type: string | null
          chronic_conditions: string[]
          created_at: string
          date_of_birth: string | null
          display_order: number
          family_chronic_diseases: string[]
          first_name: string
          gender: Database["public"]["Enums"]["gender"] | null
          height_cm: number | null
          id: string
          important_notes: string
          is_nicotine_user: boolean
          is_smoker: boolean
          last_name: string
          profile_type: Database["public"]["Enums"]["profile_type"]
          relationship: Database["public"]["Enums"]["relationship"]
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        Insert: {
          allergies?: string[]
          avatar_color?: string | null
          avatar_url?: string | null
          blood_type?: string | null
          chronic_conditions?: string[]
          created_at?: string
          date_of_birth?: string | null
          display_order?: number
          family_chronic_diseases?: string[]
          first_name: string
          gender?: Database["public"]["Enums"]["gender"] | null
          height_cm?: number | null
          id?: string
          important_notes?: string
          is_nicotine_user?: boolean
          is_smoker?: boolean
          last_name?: string
          profile_type: Database["public"]["Enums"]["profile_type"]
          relationship: Database["public"]["Enums"]["relationship"]
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          allergies?: string[]
          avatar_color?: string | null
          avatar_url?: string | null
          blood_type?: string | null
          chronic_conditions?: string[]
          created_at?: string
          date_of_birth?: string | null
          display_order?: number
          family_chronic_diseases?: string[]
          first_name?: string
          gender?: Database["public"]["Enums"]["gender"] | null
          height_cm?: number | null
          id?: string
          important_notes?: string
          is_nicotine_user?: boolean
          is_smoker?: boolean
          last_name?: string
          profile_type?: Database["public"]["Enums"]["profile_type"]
          relationship?: Database["public"]["Enums"]["relationship"]
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      share_access_logs: {
        Row: {
          accessed_at: string
          city: string | null
          country_code: string | null
          id: string
          ip_address: unknown
          latitude: number | null
          longitude: number | null
          share_id: string
          user_agent: string | null
        }
        Insert: {
          accessed_at?: string
          city?: string | null
          country_code?: string | null
          id?: string
          ip_address?: unknown
          latitude?: number | null
          longitude?: number | null
          share_id: string
          user_agent?: string | null
        }
        Update: {
          accessed_at?: string
          city?: string | null
          country_code?: string | null
          id?: string
          ip_address?: unknown
          latitude?: number | null
          longitude?: number | null
          share_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "share_access_logs_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "shares"
            referencedColumns: ["id"]
          },
        ]
      }
      share_export_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error: string | null
          expires_at: string
          file_path: string | null
          file_size_bytes: number | null
          filename: string | null
          id: string
          progress_percent: number
          share_id: string
          started_at: string | null
          status: Database["public"]["Enums"]["processing_status"]
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string
          file_path?: string | null
          file_size_bytes?: number | null
          filename?: string | null
          id?: string
          progress_percent?: number
          share_id: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["processing_status"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error?: string | null
          expires_at?: string
          file_path?: string | null
          file_size_bytes?: number | null
          filename?: string | null
          id?: string
          progress_percent?: number
          share_id?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["processing_status"]
        }
        Relationships: [
          {
            foreignKeyName: "share_export_jobs_share_id_fkey"
            columns: ["share_id"]
            isOneToOne: false
            referencedRelation: "shares"
            referencedColumns: ["id"]
          },
        ]
      }
      shares: {
        Row: {
          case_study_id: string
          created_at: string
          expires_at: string | null
          id: string
          password_hash: string | null
          requires_password: boolean
          room_enabled: boolean
          room_name: string | null
          room_settings: Json
          share_token: string
          shared_via: string | null
          short_code: string
          status: Database["public"]["Enums"]["share_status"]
          updated_at: string
        }
        Insert: {
          case_study_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          password_hash?: string | null
          requires_password?: boolean
          room_enabled?: boolean
          room_name?: string | null
          room_settings?: Json
          share_token: string
          shared_via?: string | null
          short_code: string
          status?: Database["public"]["Enums"]["share_status"]
          updated_at?: string
        }
        Update: {
          case_study_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          password_hash?: string | null
          requires_password?: boolean
          room_enabled?: boolean
          room_name?: string | null
          room_settings?: Json
          share_token?: string
          shared_via?: string | null
          short_code?: string
          status?: Database["public"]["Enums"]["share_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shares_case_study_id_fkey"
            columns: ["case_study_id"]
            isOneToOne: false
            referencedRelation: "case_studies"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_usage: {
        Row: {
          avatars_bytes: number
          documents_bytes: number
          documents_count: number
          id: string
          imaging_bytes: number
          imaging_studies_count: number
          medications_bytes: number
          thumbnails_bytes: number
          total_bytes: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatars_bytes?: number
          documents_bytes?: number
          documents_count?: number
          id?: string
          imaging_bytes?: number
          imaging_studies_count?: number
          medications_bytes?: number
          thumbnails_bytes?: number
          total_bytes?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatars_bytes?: number
          documents_bytes?: number
          documents_count?: number
          id?: string
          imaging_bytes?: number
          imaging_studies_count?: number
          medications_bytes?: number
          thumbnails_bytes?: number
          total_bytes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_customer_id: string | null
          billing_member_id: string | null
          billing_provider_id: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          downgraded_at: string | null
          id: string
          max_case_studies: number
          max_case_study_records: number
          max_dicom_studies: number
          max_documents: number
          max_medications: number
          max_ocr_pages_monthly: number
          max_profiles: number
          max_shares: number
          max_storage_bytes: number
          max_voice_note_duration_seconds: number
          max_voice_notes: number
          status: Database["public"]["Enums"]["subscription_status"]
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at: string
          user_id: string
        }
        Insert: {
          billing_customer_id?: string | null
          billing_member_id?: string | null
          billing_provider_id?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          downgraded_at?: string | null
          id?: string
          max_case_studies: number
          max_case_study_records?: number
          max_dicom_studies?: number
          max_documents?: number
          max_medications?: number
          max_ocr_pages_monthly?: number
          max_profiles: number
          max_shares: number
          max_storage_bytes: number
          max_voice_note_duration_seconds?: number
          max_voice_notes?: number
          status?: Database["public"]["Enums"]["subscription_status"]
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_customer_id?: string | null
          billing_member_id?: string | null
          billing_provider_id?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          downgraded_at?: string | null
          id?: string
          max_case_studies?: number
          max_case_study_records?: number
          max_dicom_studies?: number
          max_documents?: number
          max_medications?: number
          max_ocr_pages_monthly?: number
          max_profiles?: number
          max_shares?: number
          max_storage_bytes?: number
          max_voice_note_duration_seconds?: number
          max_voice_notes?: number
          status?: Database["public"]["Enums"]["subscription_status"]
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      terminology_cache: {
        Row: {
          canonical_code: string | null
          canonical_name: string | null
          category: string
          confidence: number | null
          created_at: string
          id: string
          original_term: string
        }
        Insert: {
          canonical_code?: string | null
          canonical_name?: string | null
          category: string
          confidence?: number | null
          created_at?: string
          id?: string
          original_term: string
        }
        Update: {
          canonical_code?: string | null
          canonical_name?: string | null
          category?: string
          confidence?: number | null
          created_at?: string
          id?: string
          original_term?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          active_profile_id: string | null
          created_at: string
          email: string
          email_2fa_enabled: boolean
          external_auth_id: string
          id: string
          onboarding_completed_at: string | null
          phone: string | null
          status: Database["public"]["Enums"]["user_status"]
          two_factor_pending: boolean
          updated_at: string
        }
        Insert: {
          active_profile_id?: string | null
          created_at?: string
          email: string
          email_2fa_enabled?: boolean
          external_auth_id: string
          id?: string
          onboarding_completed_at?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["user_status"]
          two_factor_pending?: boolean
          updated_at?: string
        }
        Update: {
          active_profile_id?: string | null
          created_at?: string
          email?: string
          email_2fa_enabled?: boolean
          external_auth_id?: string
          id?: string
          onboarding_completed_at?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["user_status"]
          two_factor_pending?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_active_profile_fk"
            columns: ["active_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vital_signs: {
        Row: {
          ai_notes: string | null
          created_at: string
          document_id: string | null
          id: string
          measurement_date: string | null
          measurement_method: string | null
          notes: string
          profile_id: string
          unit: string
          updated_at: string
          value_primary: number
          value_secondary: number | null
          vital_type: string
        }
        Insert: {
          ai_notes?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          measurement_date?: string | null
          measurement_method?: string | null
          notes?: string
          profile_id: string
          unit: string
          updated_at?: string
          value_primary: number
          value_secondary?: number | null
          vital_type: string
        }
        Update: {
          ai_notes?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          measurement_date?: string | null
          measurement_method?: string | null
          notes?: string
          profile_id?: string
          unit?: string
          updated_at?: string
          value_primary?: number
          value_secondary?: number | null
          vital_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "vital_signs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vital_signs_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_notes: {
        Row: {
          created_at: string
          created_by_user_id: string
          duration_seconds: number | null
          file_path: string
          file_size_bytes: number | null
          id: string
          mime_type: string | null
          profile_id: string
          title: string
          transcript: string | null
          transcription_status: Database["public"]["Enums"]["processing_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by_user_id: string
          duration_seconds?: number | null
          file_path: string
          file_size_bytes?: number | null
          id?: string
          mime_type?: string | null
          profile_id: string
          title: string
          transcript?: string | null
          transcription_status?: Database["public"]["Enums"]["processing_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_user_id?: string
          duration_seconds?: number | null
          file_path?: string
          file_size_bytes?: number | null
          id?: string
          mime_type?: string | null
          profile_id?: string
          title?: string
          transcript?: string | null
          transcription_status?: Database["public"]["Enums"]["processing_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_notes_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_notes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
          locale: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          locale?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          locale?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_upgrade_subscription_tier: {
        Args: {
          p_new_tier: Database["public"]["Enums"]["subscription_tier"]
          p_subscription_id: string
        }
        Returns: undefined
      }
      auth_is_user: { Args: { user_uuid: string }; Returns: boolean }
      auth_owns_profile: { Args: { profile_uuid: string }; Returns: boolean }
      calculate_user_storage: {
        Args: { user_uuid: string }
        Returns: {
          bucket_name: string
          bytes_used: number
          file_count: number
        }[]
      }
      check_profile_limit: { Args: { user_uuid: string }; Returns: boolean }
      check_storage_limit: {
        Args: { additional_bytes?: number; user_uuid: string }
        Returns: boolean
      }
      cleanup_expired_2fa_codes: { Args: never; Returns: undefined }
      deduct_ai_credits: {
        Args: {
          credits_amount: number
          operation_type: string
          ref_id?: string
          ref_type?: string
          user_uuid: string
        }
        Returns: boolean
      }
      generate_share_token: { Args: { length?: number }; Returns: string }
      generate_short_code: { Args: { length?: number }; Returns: string }
      get_current_user_id: { Args: never; Returns: string }
      get_tier_limits: {
        Args: { tier_name: Database["public"]["Enums"]["subscription_tier"] }
        Returns: {
          ai_credits_monthly: number
          max_case_studies: number
          max_case_study_records: number
          max_dicom_studies: number
          max_documents: number
          max_medications: number
          max_ocr_pages_monthly: number
          max_profiles: number
          max_shares: number
          max_storage_bytes: number
          max_voice_note_duration_seconds: number
          max_voice_notes: number
        }[]
      }
      match_canonical_concepts: {
        Args: {
          match_count?: number
          p_concept_type: string
          p_user_id?: string
          query_embedding: string
          threshold?: number
        }
        Returns: {
          aliases: string[]
          canonical_code: string
          canonical_name: string
          canonical_unit: string
          category: string
          code_system: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      match_document_embeddings: {
        Args: {
          match_count?: number
          p_profile_id: string
          query_embedding: string
          threshold?: number
        }
        Returns: {
          chunk_text: string
          document_id: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      pipeline_job_stats: { Args: never; Returns: Json }
      pipeline_lab_stats: { Args: never; Returns: Json }
      pipeline_mapping_stats: { Args: never; Returns: Json }
      refund_ai_credits: {
        Args: {
          credits_amount: number
          operation_type: string
          ref_id?: string
          ref_type?: string
          user_uuid: string
        }
        Returns: boolean
      }
      save_extraction_results: {
        Args: {
          p_document_id: string
          p_extraction_data: Json
          p_llm_provider: string
          p_profile_id: string
        }
        Returns: Json
      }
      update_user_storage_usage: {
        Args: { user_uuid: string }
        Returns: undefined
      }
    }
    Enums: {
      document_format:
        | "pdf"
        | "jpg"
        | "png"
        | "jpeg"
        | "webp"
        | "heic"
        | "heif"
        | "tiff"
        | "tif"
        | "gif"
        | "bmp"
      gender: "male" | "female"
      imaging_modality: "CT" | "MRI" | "XRAY" | "US" | "PET" | "MAMMO" | "OTHER"
      notification_priority: "low" | "normal" | "high"
      notification_type: "system" | "upload" | "share" | "subscription" | "ai"
      processing_status: "pending" | "processing" | "completed" | "failed"
      profile_type: "owner" | "family_member"
      record_type: "document" | "imaging"
      relationship: "self" | "spouse" | "child" | "parent" | "sibling" | "other"
      share_status: "active" | "expired" | "revoked"
      subscription_status: "active" | "cancelled" | "past_due" | "trialing"
      subscription_tier: "free" | "basic" | "family"
      user_status: "active" | "suspended" | "deleted"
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
      document_format: [
        "pdf",
        "jpg",
        "png",
        "jpeg",
        "webp",
        "heic",
        "heif",
        "tiff",
        "tif",
        "gif",
        "bmp",
      ],
      gender: ["male", "female"],
      imaging_modality: ["CT", "MRI", "XRAY", "US", "PET", "MAMMO", "OTHER"],
      notification_priority: ["low", "normal", "high"],
      notification_type: ["system", "upload", "share", "subscription", "ai"],
      processing_status: ["pending", "processing", "completed", "failed"],
      profile_type: ["owner", "family_member"],
      record_type: ["document", "imaging"],
      relationship: ["self", "spouse", "child", "parent", "sibling", "other"],
      share_status: ["active", "expired", "revoked"],
      subscription_status: ["active", "cancelled", "past_due", "trialing"],
      subscription_tier: ["free", "basic", "family"],
      user_status: ["active", "suspended", "deleted"],
    },
  },
} as const

