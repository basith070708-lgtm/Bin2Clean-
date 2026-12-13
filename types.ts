export type UserRole = 'citizen' | 'admin' | 'authority';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  avatar_url: string;
  neighborhood: string;
  total_xp: number;
  created_at?: string;
}

export interface WasteCategory {
  id: number;
  name: string;
  base_xp: number;
  estimated_co2_kg_per_report: number;
  estimated_kg_diverted: number;
  color_hex: string;
  description: string;
}

export interface GarbageReport {
  id: number;
  user_id: number;
  category_id: number;
  category_name: string;
  category_color?: string;
  category_base_xp?: number;
  reporter_name?: string;
  reporter_neighborhood?: string;
  ai_predicted_category: string | null;
  ai_confidence: number | null;
  ai_classifier_mode: string;
  ai_reasoning: string;
  image_url: string;
  latitude: number;
  longitude: number;
  location_description: string;
  notes: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Resolved';
  review_notes: string;
  xp_awarded: number;
  created_at: string;
  updated_at: string;
}

export interface Dustbin {
  id: number;
  bin_code: string;
  name: string;
  zone: string;
  latitude: number;
  longitude: number;
  fill_level: number;
  status: 'Empty' | 'Half Full' | 'Full';
  sensor_mode: 'simulated' | 'iot_webhook';
  battery_pct: number;
  last_updated: string;
  distance_km?: number | null;
}

export interface IoTSensorReading {
  id: number;
  dustbin_id: number;
  bin_code: string;
  fill_level: number;
  temperature_c: number;
  battery_pct: number;
  source_mode: string;
  recorded_at: string;
}

export interface Badge {
  id: number;
  slug: string;
  name: string;
  description: string;
  required_approved_reports: number;
  icon_key: string;
  tier: string;
  unlocked_at: string | null;
  unlocked: boolean;
  current_approved_reports: number;
  progress_pct: number;
}

export interface RewardRecord {
  id: number;
  user_id: number;
  user_name?: string;
  report_id: number | null;
  points: number;
  reason: string;
  location_description?: string;
  report_status?: string;
  category_name?: string;
  created_at: string;
}

export interface LeaderboardEntry {
  user_id: number;
  name: string;
  avatar_url: string;
  neighborhood: string;
  weekly_xp: number;
  monthly_xp: number;
  all_time_xp: number;
  period_xp: number;
  approved_count: number;
  badge_count: number;
  period_rank: number;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  is_read: number;
  related_entity_id: number | null;
  created_at: string;
}

export interface CollectionTask {
  id: number;
  report_id: number | null;
  dustbin_id: number | null;
  assigned_to: number | null;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  task_status: 'Assigned' | 'In Progress' | 'Completed';
  resolution_notes: string;
  created_at: string;
  completed_at: string | null;
  report_location?: string;
  report_lat?: number;
  report_lng?: number;
  report_status?: string;
  report_image?: string;
  category_name?: string;
  bin_code?: string;
  dustbin_name?: string;
  dustbin_fill?: number;
  dustbin_lat?: number;
  dustbin_lng?: number;
  assignee_name?: string;
}

export interface ScorecardResponse {
  user: User;
  stats: {
    total_xp: number;
    total_reports: number;
    pending_reports: number;
    approved_reports: number;
    rejected_reports: number;
    resolved_reports: number;
    verified_reports: number;
    badges_unlocked: number;
    leaderboard_rank: number | null;
    total_citizens: number;
    weekly_xp: number;
    monthly_xp: number;
    monthly_xp_goal: number;
  };
  estimated_impact: {
    estimated_co2_saved_kg: number;
    estimated_waste_diverted_kg: number;
    is_estimate: boolean;
    methodology_note: string;
  };
  monthly_contributions: Array<{
    month: string;
    submitted: number;
    approved: number;
    xp_earned: number;
  }>;
  next_badge: {
    id: number;
    name: string;
    required_approved_reports: number;
  } | null;
}

export interface AnalyticsResponse {
  dailyReports: Array<{ day: string; total: number }>;
  monthlyReports: Array<{ month: string; total: number; approved: number }>;
  categoryDistribution: Array<{
    name: string;
    color_hex: string;
    base_xp: number;
    estimated_co2_kg_per_report: number;
    estimated_kg_diverted: number;
    report_count: number;
    verified_count: number;
  }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  dustbinStatus: Array<{ status: string; count: number; avg_fill: number }>;
  citizenParticipation: Array<{ neighborhood: string; citizens: number; reports: number }>;
  estimatedImpact: {
    verified_reports: number;
    estimated_co2_saved_kg: number;
    estimated_waste_diverted_kg: number;
    is_estimate: boolean;
    methodology_note: string;
  };
}
