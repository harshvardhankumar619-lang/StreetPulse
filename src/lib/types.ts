export type ReportStatus = 'submitted' | 'under_review' | 'in_progress' | 'resolved' | 'rejected';

export type UserRole = 'citizen' | 'admin';

/**
 * Core report shape — mirrors the `reports` table.
 * New fields (category_slug, subcategory) are nullable so that
 * existing rows that pre-date the migration still load without errors.
 */
export interface Report {
  id: string;
  reference_number: string;
  user_id: string;
  photo_url: string | null;
  latitude: number | null;
  longitude: number | null;
  location_description: string | null;
  /** New: top-level category slug (e.g. 'roads', 'garbage'). Nullable for legacy rows. */
  category_slug: string | null;
  /** New: subcategory slug within the category. Nullable for legacy rows. */
  subcategory: string | null;
  /**
   * Legacy field — kept for backward compatibility.
   * New submissions write to category_slug/subcategory instead.
   */
  fault_category: string;
  description: string | null;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
}

export interface ReportStatusHistory {
  id: string;
  report_id: string;
  status: string;
  previous_status: string | null;
  note: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string | null;
  created_at: string;
}

export interface AdminReportListResult {
  reports: Report[];
  total: number;
}

/**
 * Legacy constant — preserved for the admin portal and existing UI references.
 * New code should use ISSUE_CATEGORIES from src/lib/categories.ts.
 */
export const FAULT_CATEGORIES = [
  'Streetlight not working',
  'Flickering light',
  'Damaged streetlight',
  'Light on during daylight',
  'Other',
] as const;
