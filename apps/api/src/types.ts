export type AccessLevel = 'public' | 'staff' | 'manager' | 'owner' | 'admin_only';

export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'manager'
  | 'showroom_manager'
  | 'sales_staff'
  | 'marketing_team'
  | 'hr_team'
  | 'vendor_team'
  | 'customer_support';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  accessRank: number;
}

export interface RetrievedChunk {
  id: string;
  documentId: string;
  content: string;
  score: number;
  sourceFileName: string;
  documentCategory: string;
  businessArea: string;
  accessLevel: AccessLevel;
  pageNumber?: number | null;
  rowNumber?: number | null;
}

export interface RagAnswer {
  answer: string;
  key_points?: string[];
  source_documents: Array<{
    document_id: string;
    chunk_id: string;
    source_file_name: string;
    document_category: string;
    page_number?: number | null;
    row_number?: number | null;
  }>;
  confidence: number;
  assumptions: string[];
  recommended_next_action?: string;
  suggested_questions?: string[];
  lead_capture_required?: boolean;
  whatsapp_handoff_available?: boolean;
  callback_requested?: boolean;
  escalation_required?: boolean;
  needs_city_or_pincode?: boolean;
  frustration_detected?: boolean;
  customer_language?: string;
  response_language?: string;
  language_confidence?: number;
  language_fallback_reason?: string | null;
  resolved_intent?: string;
  background_activity?: BackgroundActivity;
}

export interface BackgroundActivityStep {
  id: string;
  label: string;
  status: 'completed' | 'active' | 'skipped';
  detail?: string;
}

export interface BackgroundActivity {
  mode: 'public' | 'internal';
  route: string;
  answer_source: string;
  confidence: number;
  started_at: string;
  finished_at: string;
  elapsed_ms: number;
  steps: BackgroundActivityStep[];
}
