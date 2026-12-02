// Hand-written mirrors of backend/models/service.py and backend/models/auth.py — keep in sync.

export type TimeSlot = "pagi" | "siang" | "sore";
export type RequestStatus =
  | "awaiting_payment"
  | "pending"
  | "accepted"
  | "assigned"
  | "on_the_way"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface ServiceCategory {
  id: string;
  name: string;
  description: string;
  price_estimate: string;
  icon_key: string;
}

export interface TutorialVideo {
  available: boolean;
  title: string;
  steps: string[];
  video_url: string | null;
  content_type: string | null;
  size: number | null;
  original_filename: string | null;
  poster_url: string | null;
  updated_at: string | null;
}

export type TutorialEventName = "open" | "play" | "complete" | "booked";

export interface TutorialEvent {
  event: TutorialEventName;
  session_id: string;
  page: string;
}

export interface TutorialStats {
  days: number;
  opened: number;
  played: number;
  completed: number;
  booked: number;
  completion_rate: number;
  booking_rate: number;
  by_page: Record<string, number>;
}

export interface TutorialPoster {
  photo_id: string | null;
}

export interface AdItem {
  id: string;
  kind: "image" | "video";
  url: string;
  caption: string;
  active: boolean;
  order: number;
  content_type: string;
  size: number;
  created_at: string;
  starts_on: string | null;
  ends_on: string | null;
  schedule_status: "live" | "scheduled" | "ended" | "hidden";
  opens: number;
  unique_viewers: number;
}

export interface AdSchedule {
  starts_on: string | null;
  ends_on: string | null;
}

export interface AdView {
  session_id: string;
}

export interface AdUpdate {
  caption?: string;
  active?: boolean;
}

export interface AdReorder {
  ids: string[];
}

export interface TutorialVideoDetails {
  title: string;
  steps: string[];
}

export interface UploadSession {
  upload_id: string;
  chunk_size: number;
}

export interface FeaturedReview {
  customer_first_name: string;
  category_id: string;
  category_name: string;
  issue: string;
  technician_name: string | null;
  stars: number;
  review: string;
  created_at: string;
  reply: string | null;
}

export interface StatusEvent {
  status: RequestStatus;
  label: string;
  note: string;
  at: string;
}

export interface ServiceRequestCreate {
  customer_name: string;
  phone: string;
  email: string; // optional — "" when not given
  category_id: string;
  issue: string;
  address: string;
  preferred_date: string;
  time_slot: TimeSlot;
  notes: string;
  photo_ids: string[];
  customer_location: GeoPoint | null;
  promo_code: string;
  whatsapp_opt_in: boolean;
  terms_accepted: boolean;
}

export interface WaLogEntry {
  kind: string; // Meta kinds + automatic-message events (see WA_EVENT_LABELS)
  status: "sent" | "failed" | "skipped" | "received";
  detail: string;
  message_id: string | null;
  at: string;
}

export interface TechnicianPerformance {
  technician_id: string;
  name: string;
  specialty: string;
  active: boolean;
  assigned: number;
  completed: number;
  cancelled: number;
  completion_rate: number | null;
  avg_travel_minutes: number | null;
  on_time_rate: number | null;
  avg_rating: number | null;
  rating_count: number;
}

export interface TechnicianReview {
  stars: number;
  review: string;
  customer: string;
  created_at: string;
  reply: string | null;
}

export interface PerformanceReport {
  days: number;
  technicians: TechnicianPerformance[];
}

export interface TechnicianSuggestion {
  technician_id: string;
  name: string;
  specialty: string;
  score: number;
  skill_match: "match" | "general" | "none";
  slot_taken: number;
  slot_limit: number;
  distance_km: number | null;
  distance_from: string;
  reasons: string[];
}

export type LocationSource = "" | "gps" | "pin" | "link" | "occupant";

// ---- Customer cancellation (mirrors backend/models/service.py CustomerCancel) ----
export type CancelReason = "fixed_myself" | "schedule" | "price" | "other_service" | "wrong_order" | "other";
export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  fixed_myself: "Alat sudah normal / beres sendiri",
  schedule: "Jadwal tidak cocok",
  price: "Biaya terlalu mahal",
  other_service: "Sudah pakai jasa lain",
  wrong_order: "Salah pesan / data keliru",
  other: "Alasan lain",
};
export const CUSTOMER_CANCELLABLE = ["awaiting_payment", "pending", "accepted", "assigned"];

export interface CustomerCancel {
  reason: CancelReason;
  note: string;
  bank_name: string;
  account_number: string;
  account_name: string;
}

/** Mirrors backend CancelPreview: what happens to the visit fee if the customer cancels now. */
export interface CancelPreview {
  cancellable: boolean;
  fee_paid: number;
  outcome: "none" | "refund" | "forfeit";
  visited: boolean;
  refund_amount: number;
  admin_fee: number;
  admin_fee_percent: number;
}

export interface RefundRequest {
  bank_name: string;
  account_number: string;
  account_name: string;
  amount: number;
  admin_fee: number;
  requested_at: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  source?: LocationSource;
}

export const LOCATION_SOURCE_LABELS: Record<LocationSource, string> = {
  "": "Titik GPS dibagikan",
  gps: "GPS HP pemesan",
  pin: "Pin di peta",
  link: "Link Google Maps",
  occupant: "Dibagikan penghuni rumah",
};

// ---- Booking location helpers (mirrors backend/models/location.py) ----
export interface PlaceResult {
  label: string;
  lat: number;
  lng: number;
}

export interface LocationRequestCreated {
  token: string;
}

export interface LocationRequestInfo {
  status: "waiting" | "shared" | "expired";
  address: string;
  location: GeoPoint | null;
}

// ---- Payments (mirrors backend/models/payment.py) ----
export type PaymentKind = "visit" | "balance";
export type InvoiceStatus = "pending" | "paid" | "expired";
export type PaymentMode = "xendit" | "simulasi";
export type FeeOutcome = "held" | "credited" | "forfeited" | "refunded";
export type RefundMethod = "manual" | "xendit";

export interface PaymentInvoice {
  kind: PaymentKind;
  external_id: string;
  invoice_id: string | null;
  invoice_url: string;
  amount: number;
  status: InvoiceStatus;
  mode: PaymentMode;
  method: string;
  created_at: string;
  expires_at: string | null;
  paid_at: string | null;
}

export interface EstimateItem {
  name: string;
  amount: number;
}

export interface Estimate {
  items: EstimateItem[];
  total: number;
  discount_percent: number;
  discount: number;
  promo_code: string;
  promo_discount: number;
  note: string;
  sent_by_name: string;
  sent_at: string;
  decision: "pending" | "approved" | "declined";
  decided_at: string | null;
  decline_reason: string;
}

export interface EstimateCreate {
  items: EstimateItem[];
  note: string;
}

export interface EstimateDecision {
  approve: boolean;
  reason: string;
}

export interface LoyaltyInfo {
  completed_before: number;
  percent: number;
  free_visit: boolean;
}

export type PromoKind = "percent" | "amount";

export interface AppliedPromo {
  code: string;
  kind: PromoKind;
  value: number;
}

export interface PromoCode {
  id: string;
  code: string;
  kind: PromoKind;
  value: number;
  description: string;
  starts_on: string;
  ends_on: string;
  max_uses: number | null;
  used: number;
  active: boolean;
  created_at: string;
  phone_key: string | null;
  origin: "manual" | "winback";
  customer_name: string;
  wa_sent_at: string | null;
  wa_message_id: string | null;
  wa_error: string;
}

export interface WinbackCandidate {
  phone_key: string;
  customer_name: string;
  phone: string;
  completed: number;
  last_order_at: string;
  days_idle: number;
  code: string | null;
  code_used: boolean;
  code_ends_on: string | null;
  wa_sent_at: string | null;
  wa_error: string;
}

export interface WinbackOverview {
  whatsapp_ready: boolean;
  template_name: string;
  template_language: string;
  winback_days: number;
  winback_percent: number;
  candidates: WinbackCandidate[];
}

export interface WinbackSend {
  phone_keys: string[];
}

export interface WinbackSendResult {
  phone_key: string;
  customer_name: string;
  code: string;
  sent: boolean;
  message_id: string | null;
  error: string;
}

export interface PromoReportRow {
  code: string;
  kind: PromoKind;
  value: number;
  origin: "manual" | "winback";
  orders: number;
  approved: number;
  completed: number;
  cancelled: number;
  discount_given: number;
  revenue: number;
  repair_value: number;
}

export interface PromoReport {
  month: string | null;
  rows: PromoReportRow[];
  total_orders: number;
  total_discount: number;
  total_revenue: number;
}

export interface BulkAssign {
  request_ids: string[];
  technician_id: string;
  force: boolean;
}

export interface BulkSlotIssue {
  date: string;
  time_slot: string;
  taken: number;
  adding: number;
  limit: number;
}

export interface BulkAssignResult {
  assigned: string[];
  skipped: string[];
  slot_issues: BulkSlotIssue[];
  needs_confirmation: boolean;
}

export interface PublicPromo {
  code: string;
  kind: PromoKind;
  value: number;
  description: string;
  ends_on: string;
  remaining: number | null;
}

export interface PromoCreate {
  code: string;
  kind: PromoKind;
  value: number;
  description: string;
  starts_on: string;
  ends_on: string;
  max_uses: number | null;
}

export interface PromoCheck {
  valid: boolean;
  message: string;
  promo: AppliedPromo | null;
}

export const promoLabel = (promo: { kind: PromoKind; value: number }) => (promo.kind === "percent" ? `${promo.value}%` : formatRupiah(promo.value));

export interface RefundInfo {
  amount: number;
  method: RefundMethod;
  status: "pending" | "succeeded" | "failed";
  reference: string;
  note: string;
  by_name: string;
  at: string;
  xendit_refund_id: string | null;
  failure_code: string;
}

export interface RefundCreate {
  method: RefundMethod;
  reference: string;
  note: string;
}

export interface LoyaltyStatus {
  eligible: boolean;
  completed: number;
  threshold: number;
  percent: number;
  free_visit: boolean;
}

export interface DailyRevenue {
  date: string;
  visit: number;
  balance: number;
  refunded: number;
}

export interface PaymentInfo {
  visit_fee: number;
  visit: PaymentInvoice | null;
  estimate: Estimate | null;
  balance_due: number | null;
  balance: PaymentInvoice | null;
  fee_outcome: FeeOutcome | null;
  attempts: number;
  loyalty: LoyaltyInfo | null;
  promo: AppliedPromo | null;
  refund: RefundInfo | null;
  refund_request: RefundRequest | null;
}

export interface PaymentConfig {
  visit_fee: number;
  mode: PaymentMode;
}

export interface PaymentSettings {
  visit_fee: number;
  loyalty_threshold: number;
  loyalty_percent: number;
  loyalty_free_visit: boolean;
  monthly_target: number;
  winback_enabled: boolean;
  winback_days: number;
  winback_percent: number;
  winback_valid_days: number;
  auto_assign_enabled: boolean;
  auto_assign_min_score: number;
}

export interface PaymentCheckout {
  invoice_url: string;
  amount: number;
  status: InvoiceStatus;
  mode: PaymentMode;
}

export interface SimulatedPayment {
  method: string;
}

export interface FinanceTransaction {
  request_id: string;
  request_code: string;
  customer_name: string;
  kind: PaymentKind;
  amount: number;
  status: InvoiceStatus;
  mode: PaymentMode;
  method: string;
  fee_outcome: FeeOutcome | null;
  created_at: string;
  paid_at: string | null;
  refundable: boolean;
  refund: RefundInfo | null;
  refund_request: RefundRequest | null;
}

export interface FinanceSummary {
  month: string;
  mode: PaymentMode;
  visit_fee: number;
  visit_fees_paid: number;
  visit_fees_credited: number;
  visit_fees_forfeited: number;
  visit_fees_held: number;
  visit_fees_refunded: number;
  refunds_pending: number;
  balances_paid: number;
  total_received: number;
  outstanding_balance: number;
  awaiting_payment_orders: number;
  monthly_target: number;
  transactions: FinanceTransaction[];
  daily: DailyRevenue[];
}

export interface OperatorAccount {
  id: string;
  name: string;
  email: string;
  role: "operator" | "superadmin" | "assessor";
  active: boolean;
  must_change_password: boolean;
  photo_url: string | null;
  locked_until: string | null;
}

/** Mirrors models/payment.py OperatorUpdate */
export interface OperatorUpdate {
  name: string;
  email: string;
  role: "operator" | "assessor";
}

export interface OperatorCreate {
  name: string;
  email: string;
  password: string;
  role: "operator" | "assessor";
}

export interface ActiveUpdate {
  active: boolean;
}

export const receiptPdfUrl = (requestId: string, kind: PaymentKind) => `/api/service-requests/${requestId}/receipt/${kind}.pdf?download=true`;
/** Completed visit whose remaining balance is still unpaid. */
export const hasUnpaidBalance = (request: { status: RequestStatus; payment: PaymentInfo | null }) =>
  request.status === "completed" && Boolean(request.payment?.balance_due) && request.payment?.balance?.status !== "paid";

export const formatRupiah = (value: number) => `Rp ${value.toLocaleString("id-ID")}`;

/** Digits shown with dot thousand separators for money inputs ("50000" → "50.000"); "" stays empty. */
export const formatThousands = (value: number | string) => {
  const digits = String(value).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
};
export const FEE_OUTCOME_LABELS: Record<FeeOutcome, string> = {
  held: "Dibayar · menunggu keputusan",
  credited: "Dipotong dari tagihan",
  forfeited: "Hangus · pengganti transport",
  refunded: "Dikembalikan · dibatalkan bengkel",
};

export interface ServiceRating {
  stars: number;
  review: string;
  created_at: string;
  reply: string | null;
  reply_by_name: string | null;
  replied_at: string | null;
}

export interface ComplaintFollowUp {
  note: string;
  by_name: string;
  at: string;
}

export interface WarrantyClaimInfo {
  request_id: string;
  request_code: string;
  description: string;
  at: string;
}

export interface WarrantyClaimCreate {
  description: string;
  preferred_date: string;
  time_slot: TimeSlot;
}

export interface CustomerReschedule {
  preferred_date: string;
  time_slot: TimeSlot;
}

export interface LiveTechnician {
  request_id: string;
  request_code: string;
  technician_id: string;
  technician_name: string;
  customer_name: string;
  address: string;
  lat: number;
  lng: number;
  updated_at: string;
  eta_seconds: number | null;
  arrival_at: string | null;
}

export interface ReturnVisitInfo {
  request_id: string;
  request_code: string;
  preferred_date: string;
  time_slot: TimeSlot;
  technician_name: string | null;
}

export interface ReturnVisitCreate {
  preferred_date: string;
  time_slot: TimeSlot;
  technician_id: string | null;
  note: string;
}

export interface FollowUpCreate {
  note: string;
}

export interface RatingCreate {
  stars: number;
  review: string;
}

export interface ServiceRequest extends ServiceRequestCreate {
  id: string;
  request_code: string;
  category_name: string;
  status: RequestStatus;
  technician_id: string | null;
  technician_name: string | null;
  status_history: StatusEvent[];
  after_photo_ids: string[];
  rating: ServiceRating | null;
  share_token: string | null;
  complaint_followup: ComplaintFollowUp | null;
  is_free: boolean;
  is_warranty: boolean;
  parent_request_id: string | null;
  warranty_until: string | null;
  warranty_claim: WarrantyClaimInfo | null;
  customer_rescheduled_at: string | null;
  terms_version: string;
  terms_accepted_at: string | null;
  cancelled_by: "" | "customer" | "staff";
  cancel_reason: string;
  signature_photo_id: string | null;
  signature_skip_reason: string;
  return_visit: ReturnVisitInfo | null;
  presence_confirmed_at: string | null;
  work_note: string;
  live_eta: LiveEta | null;
  wa_log: WaLogEntry[];
  auto_assigned_score: number | null;
  needs_reassign: string | null;
  email_log: EmailLogEntry[];
  payment: PaymentInfo | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceNotification {
  id: string;
  request_id: string;
  request_code: string;
  status: RequestStatus;
  title: string;
  message: string;
  kind: "status" | "reminder" | "info" | "receipt" | "payment_reminder" | "promo";
  payment_kind: PaymentKind | null;
  promo_code: string | null;
  read: boolean;
  created_at: string;
}

export interface LiveEta {
  lat: number;
  lng: number;
  updated_at: string;
  eta_seconds: number | null;
  distance_meters: number | null;
  arrival_at: string | null;
  eta_computed_at: string | null;
}

export interface LocationUpdate {
  lat: number;
  lng: number;
  accuracy: number | null;
}

export interface StatusUpdate {
  status: RequestStatus;
  note?: string;
  work_note?: string;
  signature_photo_id?: string | null;
  signature_skip_reason?: string;
}

export interface TechnicianDayRecap {
  technician_id: string;
  technician_name: string;
  active: boolean;
  total: number;
  completed: number;
  pending: number;
  presence_confirmed: number;
  complaints: number;
  complaints_open: number;
}

export interface DailyRecap {
  date: string;
  today: string;
  total: number;
  completed: number;
  pending: number;
  unassigned: number;
  complaints: number;
  complaints_open: number;
  technicians: TechnicianDayRecap[];
}

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(iso));

export interface MarkAllReadResult {
  updated: number;
}

export interface PhotoUpload {
  id: string;
  url: string;
  content_type: string;
  size: number;
}

export interface Technician {
  id: string;
  name: string;
  phone: string;
  specialty: string;
  active: boolean;
  max_per_slot: number;
}

export interface DashboardSummary {
  pending: number;
  active: number;
  completed: number;
  cancelled: number;
  total: number;
}

export interface AfterPhotosUpdate {
  photo_ids: string[];
}

export interface CalendarDay {
  date: string;
  today: string;
  requests: ServiceRequest[];
}

export interface RescheduleRequest {
  preferred_date: string;
  time_slot: TimeSlot;
  technician_id: string | null;
}

export interface TechnicianRatingSummary {
  technician_id: string;
  technician_name: string;
  average: number | null;
  count: number;
  low_count: number;
}

export interface RatingsOverview {
  average: number | null;
  count: number;
  low_count: number;
  low_open_count: number;
  technicians: TechnicianRatingSummary[];
}

export interface ShareLink {
  share_token: string;
}

export interface SharedResult {
  request_code: string;
  category_name: string;
  issue: string;
  customer_first_name: string;
  technician_name: string | null;
  completed_at: string | null;
  before_photo_ids: string[];
  after_photo_ids: string[];
  rating: ServiceRating | null;
}

export const shareUrl = (token: string) => `${window.location.origin}/hasil/${token}`;

export const MAX_AFTER_PHOTOS = 5;
export const AFTER_PHOTO_STATUSES: RequestStatus[] = ["in_progress", "completed"];

export type Role = "superadmin" | "operator" | "technician" | "assessor";
export const isAdminRole = (role: Role | undefined) => role === "operator" || role === "superadmin";

export interface TechnicianUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  technician_id: string | null;
  must_change_password: boolean;
  photo_url: string | null;
  needs_welcome: boolean;
}

export interface ChangePassword {
  current_password: string;
  new_password: string;
}

export interface DeactivateAccount {
  release_active_visits: boolean;
}

export interface DeactivateResult {
  account: TechnicianAccount;
  released_visits: number;
  reassigned_visits: number;
}

export interface RouteDay {
  date: string;
  today: string;
  technician_id: string;
  technician_name: string;
  stops: ServiceRequest[];
  optimized: boolean;
  maps_enabled: boolean;
  distance_meters: number | null;
  duration_seconds: number | null;
  legs: RouteLeg[];
}

export interface RouteLeg {
  request_id: string;
  distance_meters: number | null;
  duration_seconds: number | null;
}

export interface QuickComplete {
  photo_ids: string[];
  work_note: string;
  signature_photo_id: string | null;
  signature_skip_reason: string;
}

export type AccountAction = "created" | "reset_password" | "deactivated" | "activated" | "password_changed" | "capacity_changed" | "unlocked" | "email_changed" | "profile_changed" | "deleted";

export interface AccountEvent {
  id: string;
  technician_id: string;
  technician_name: string;
  action: AccountAction;
  actor_name: string;
  detail: string;
  at: string;
}

export const ACCOUNT_ACTION_LABELS: Record<AccountAction, string> = {
  created: "Akun dibuat",
  reset_password: "Kata sandi direset",
  deactivated: "Dinonaktifkan",
  activated: "Diaktifkan kembali",
  password_changed: "Kata sandi diganti",
  capacity_changed: "Batas kunjungan diubah",
  unlocked: "Kunci login dibuka",
  email_changed: "Email login diubah",
  profile_changed: "Data teknisi diubah",
  deleted: "Akun dihapus",
};

export const formatKm = (meters: number) => `${(meters / 1000).toFixed(1).replace(".", ",")} km`;

export interface RouteOrderUpdate {
  date: string;
  technician_id: string | null;
  request_ids: string[];
}

export interface RouteOptimize {
  date: string;
  technician_id: string | null;
}

/** Where the technician drives to: the customer's shared GPS pin, else the typed address. */
export const visitPlace = (request: { address: string; customer_location: GeoPoint | null }) =>
  request.customer_location ? `${request.customer_location.lat},${request.customer_location.lng}` : request.address;
/** Google Maps turn-by-turn from the technician's current position to the customer. */
export const mapsRouteToUrl = (destination: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
export const googleMapEmbedUrl = (lat: number, lng: number) => `https://maps.google.com/maps?q=${lat},${lng}&z=17&output=embed`;

export const mapsSearchUrl = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export function mapsDirectionsUrl(addresses: string[]) {
  const [origin, ...rest] = addresses;
  const destination = rest.length ? rest[rest.length - 1] : origin;
  const waypoints = rest.slice(0, -1).join("|");
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ""}&travelmode=driving`;
}

export interface TechnicianAccount {
  technician_id: string;
  name: string;
  phone: string;
  specialty: string;
  user_id: string | null;
  email: string | null;
  active: boolean;
  max_per_slot: number;
  photo_url: string | null;
  locked_until: string | null;
}

export interface BusinessProfile {
  name: string;
  address: string;
  phone: string;
  logo_photo_id: string | null;
  whatsapp: string;
  days_label: string;
  opens: string;
  closes: string;
  region: string;
  maps_url: string;
  google_review_url: string;
}

export interface SlotLoad {
  taken: number;
  limit: number;
  full: boolean;
}

/** Mirrors models/auth.py TechnicianProfileUpdate */
export interface TechnicianProfileUpdate {
  name: string;
  phone: string;
  specialty: string;
}

/** Mirrors models/auth.py BulkDelete */
export interface BulkDelete {
  technician_ids: string[];
}

/** Mirrors models/auth.py DeleteResult */
export interface DeleteResult {
  technician_id: string;
  name: string;
  released_visits: number;
  reassigned_visits: number;
}

export interface CapacityUpdate {
  max_per_slot: number;
}

export interface SlotAvailability {
  date: string;
  technician_name: string | null;
  max_per_slot: number | null;
  slots: Record<TimeSlot, boolean>;
}

export interface MapStop {
  request_id: string;
  request_code: string;
  customer_name: string;
  address: string;
  status: RequestStatus;
  time_slot: TimeSlot;
  technician_id: string | null;
  technician_name: string | null;
  order: number | null;
  lat: number | null;
  lng: number | null;
}

export interface MapStops {
  date: string;
  geocoding_enabled: boolean;
  geocoding_message: string;
  stops: MapStop[];
}

export const proofPdfUrl = (requestId: string, download: boolean) =>
  `/api/service-requests/${requestId}/proof.pdf${download ? "?download=true" : ""}`;

export interface AccountCreate {
  name: string;
  phone: string;
  specialty: string;
  email: string;
  password: string;
}

export interface TemporaryPassword {
  email: string;
  temporary_password: string;
}

export const STATUS_LABELS: Record<RequestStatus, string> = {
  awaiting_payment: "Menunggu pembayaran",
  pending: "Menunggu konfirmasi",
  accepted: "Dikonfirmasi",
  assigned: "Teknisi ditugaskan",
  on_the_way: "Teknisi dalam perjalanan",
  in_progress: "Sedang dikerjakan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const STATUS_STYLES: Record<RequestStatus, string> = {
  awaiting_payment: "border-[#FDBA74] bg-[#FFEDD5] text-[#9A3412]",
  pending: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
  accepted: "border-[#BFDBFE] bg-[#EFF6FF] text-[#0F52BA]",
  assigned: "border-[#BAE6FD] bg-[#E0F2FE] text-[#075985]",
  on_the_way: "border-[#99F6E4] bg-[#CCFBF1] text-[#115E59]",
  in_progress: "border-[#C7D2FE] bg-[#E0E7FF] text-[#3730A3]",
  completed: "border-[#A7F3D0] bg-[#D1FAE5] text-[#065F46]",
  cancelled: "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]",
};

export const STATUS_FLOW: RequestStatus[] = [
  "pending",
  "accepted",
  "assigned",
  "on_the_way",
  "in_progress",
  "completed",
];

export const CLOSED_STATUSES: RequestStatus[] = ["completed", "cancelled"];

export const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  pagi: "Pagi · 08.00–11.00",
  siang: "Siang · 11.00–14.00",
  sore: "Sore · 14.00–17.00",
};

export const CATEGORY_FALLBACKS: ServiceCategory[] = [
  { id: "ac", name: "AC", description: "Tidak dingin, bocor, atau perlu cuci AC", price_estimate: "Mulai dari Rp 75.000", icon_key: "wind" },
  { id: "kulkas", name: "Kulkas", description: "Kurang dingin, bunga es, atau kompresor bising", price_estimate: "Mulai dari Rp 100.000", icon_key: "refrigerator" },
  { id: "mesin_cuci", name: "Mesin Cuci", description: "Tidak berputar, bocor, atau modul error", price_estimate: "Mulai dari Rp 90.000", icon_key: "washing-machine" },
  { id: "kompor", name: "Kompor", description: "Api kecil, pemantik mati, atau bocor gas", price_estimate: "Mulai dari Rp 80.000", icon_key: "flame" },
  { id: "lainnya", name: "Lainnya", description: "Microwave, dispenser, pompa air, dan lainnya", price_estimate: "Konsultasi awal gratis", icon_key: "package" },
];

export const ISSUE_OPTIONS: Record<string, string[]> = {
  ac: ["Tidak dingin", "Bocor air", "Suara bising", "Cuci AC / maintenance", "Mati total"],
  kulkas: ["Kurang dingin", "Bocor / bunga es", "Lampu mati", "Kompresor bising", "Freon habis"],
  mesin_cuci: ["Tidak mau berputar", "Air tidak mengalir", "Bocor", "Suara bergetar kencang", "Modul error"],
  kompor: ["Api merah / kecil", "Pemantik mati", "Bocor gas", "Tersumbat", "Service berkala"],
  lainnya: ["Microwave / oven", "Dispenser air", "Water heater", "Pompa air", "TV / smart device"],
};

export const photoUrl = (id: string) => `/api/photos/${id}`;

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${value}T00:00:00`),
  );
}

/** The business runs in Bandung: always show clock times in WIB, whatever the viewer's device zone. */
export const APP_TIME_ZONE = "Asia/Jakarta";

/** "Rab, 2 Des 2026 · 10.57 WIB" — when an order came in, unambiguous for operators. */
export function formatReceived(value: string) {
  const date = new Date(value);
  const day = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE }).format(date);
  const time = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE }).format(date);
  return `${day} · ${time} WIB`;
}

/** "baru saja", "12 mnt lalu", "3 jam lalu", "2 hari lalu". */
export function timeAgo(value: string, now: number = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} mnt lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(value));
}

// Customers have no account: the device remembers which requests it created.
const MY_REQUESTS_KEY = "servisrumah.my-request-ids";

export function getMyRequestIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(MY_REQUESTS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export function addMyRequestId(id: string): string[] {
  const next = [id, ...getMyRequestIds().filter((value) => value !== id)].slice(0, 50);
  try {
    window.localStorage.setItem(MY_REQUESTS_KEY, JSON.stringify(next));
  } catch {
    // Storage may be unavailable (private mode); tracking then lasts for this visit only.
  }
  return next;
}

export interface LeaderboardEntry {
  rank: number;
  technician_id: string;
  name: string;
  specialty: string;
  completed: number;
  closed: number;
  completion_rate: number | null;
  on_time_rate: number | null;
  avg_rating: number | null;
  score: number | null;
  eligible: boolean;
  is_champion: boolean;
}

export interface Leaderboard {
  month: string;
  current_month: string;
  min_jobs: number;
  champion_id: string | null;
  entries: LeaderboardEntry[];
}

export interface LeaveCreate {
  technician_id?: string | null;
  start_date: string;
  end_date: string;
  reason: string;
}

export interface TechnicianLeave {
  id: string;
  technician_id: string;
  technician_name: string;
  start_date: string;
  end_date: string;
  reason: string;
  created_by_name: string;
  created_at: string;
}

export interface LeaveResult {
  leave: TechnicianLeave;
  moved: number;
  flagged: number;
}

export interface AccountCreated {
  account: TechnicianAccount;
  login_url: string;
  initial_password: string;
  whatsapp: string; // "sent" | "skipped" | failure reason
}

export interface PhotoUpdate {
  photo_id: string | null;
}

export interface StaffAccess {
  login_path: string | null;
  default_password: string;
  staff_host: string | null;
}

export interface StaffAccessView extends StaffAccess {
  login_url: string;
  staff_host_live_at: string | null;
}

export interface LoginGate {
  allowed: boolean;
  staff_host: boolean;
  brand_name: string;
  logo_url: string | null;
}

export interface TechnicianProfile {
  name: string;
  specialty: string;
  photo_url: string | null;
  avg_rating: number | null;
  rating_count: number;
  reviews: TechnicianReview[];
}

export interface RatingReply {
  reply: string;
}

export interface StaffAlert {
  id: string;
  kind: "account_locked";
  title: string;
  message: string;
  user_id: string | null;
  technician_id: string | null;
  role: string | null;
  read: boolean;
  still_locked: boolean;
  created_at: string;
}

export interface StaffAlertList {
  alerts: StaffAlert[];
  unread: number;
  unreplied_reviews: number;
}

export type EmailKind = "receipt_visit" | "receipt_balance" | "proof" | "order_confirmation" | "balance_reminder" | "visit_reminder";

export interface EmailLogEntry {
  kind: EmailKind;
  to: string;
  status: "sent" | "failed" | "skipped";
  detail: string;
  provider_id: string;
  at: string;
}

export interface EmailResend {
  kind: EmailKind;
}

export type ReplyTone = "positive" | "neutral" | "negative";

export interface ReplyTemplate {
  label: string;
  text: string;
  tone: ReplyTone;
}

export interface ReplyTemplateSet {
  templates: ReplyTemplate[];
}

export interface OwnerReportSettings {
  email: string;
  enabled: boolean;
}

export interface OwnerReportView extends OwnerReportSettings {
  last_sent_at: string | null;
  last_status: string;
  last_detail: string;
}

export interface UnconfirmedVisit {
  id: string;
  request_code: string;
  customer_name: string;
  phone: string;
  technician_id: string | null;
  technician_name: string | null;
  time_slot: TimeSlot;
  status: RequestStatus;
  email_reminded: boolean;
  whatsapp_reminded: boolean;
}

export interface UnconfirmedVisits {
  date: string;
  total_visits: number;
  visits: UnconfirmedVisit[];
}

/** Mirrors backend routers/push.py */
export interface PushConfig {
  public_key: string;
  devices: number;
}

export interface PushTestResult {
  sent: number;
}

/** Mirrors models/auth.py ForgotPasswordResult */
export interface ForgotPasswordResult {
  message: string;
}

/** Mirrors models/auth.py EmailUpdate */
export interface EmailUpdate {
  email: string;
}

/** Mirrors models/application.py */
export type Education = "SD" | "SMP" | "SMA/SMK" | "D1/D2/D3" | "S1 atau lebih" | "Lainnya";
export const EDUCATION_OPTIONS: Education[] = ["SD", "SMP", "SMA/SMK", "D1/D2/D3", "S1 atau lebih", "Lainnya"];
export type ApplicantFileKind = "selfie" | "ktp" | "ijazah" | "sertifikat" | "lainnya";
export const APPLICANT_FILE_LABELS: Record<ApplicantFileKind, string> = { selfie: "Foto diri", ktp: "Foto KTP", ijazah: "Ijazah", sertifikat: "Sertifikat pelatihan", lainnya: "Dokumen lain" };
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface ApplicantFile {
  id: string;
  kind: ApplicantFileKind;
  filename: string;
  content_type: string;
  size: number;
}

export interface ApplicationCreate {
  name: string;
  phone: string;
  email: string;
  city: string;
  specialties: string[];
  experience_years: number;
  experience_story: string;
  education: Education;
  trainings: string;
  selfie_file_id: string;
  ktp_file_id: string;
  document_file_ids: string[];
  consent: boolean;
}

export interface TechnicianApplication {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  specialties: string[];
  experience_years: number;
  experience_story: string;
  education: Education;
  trainings: string;
  files: ApplicantFile[];
  status: ApplicationStatus;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by_name: string | null;
  review_note: string;
  technician_id: string | null;
  notify_status: string;
  interview: Interview | null;
  interview_reminded_for: string | null;
  interview_confirmed_for: string | null;
  reschedule_request: InterviewRescheduleRequest | null;
  attendance: Attendance | null;
  assessment: Assessment | null;
}

export interface RescheduleProposal {
  date: string;
  time: string;
  reason: string;
}

/** Mirrors models/application.py RescheduleRequest (renamed here: RescheduleRequest is the service-visit one). */
export interface InterviewRescheduleRequest extends RescheduleProposal {
  for_date: string;
  at: string;
}

export interface RescheduleAsk extends RescheduleProposal {
  token: string;
}

export interface AttendanceMark {
  present: boolean;
}

export interface Attendance extends AttendanceMark {
  by_name: string;
  at: string;
}

export type InterviewKind = "wawancara" | "uji_praktik" | "wawancara_dan_uji";
export const INTERVIEW_LABELS: Record<InterviewKind, string> = { wawancara: "Wawancara", uji_praktik: "Uji praktik", wawancara_dan_uji: "Wawancara & uji praktik" };

export interface InterviewSchedule {
  kind: InterviewKind;
  date: string;
  time: string;
  location: string;
  note: string;
}

export interface Interview extends InterviewSchedule {
  scheduled_by_name: string;
  scheduled_at: string;
}

export interface AssessmentScores {
  keahlian: number;
  pengalaman: number;
  komunikasi: number;
  sikap: number;
  dokumen: number;
}
export const SCORE_CRITERIA: Record<keyof AssessmentScores, string> = { keahlian: "Keahlian teknis", pengalaman: "Pengalaman", komunikasi: "Komunikasi", sikap: "Sikap & kerapian", dokumen: "Kelengkapan dokumen" };

export interface AssessmentInput {
  scores: AssessmentScores;
  note: string;
}

export interface Assessment extends AssessmentInput {
  total: number;
  by_name: string;
  at: string;
}

export interface StatusLookup {
  code: string;
  email: string;
}

export interface ApplicationStatusView {
  code: string;
  name: string;
  status: ApplicationStatus;
  stage: "review" | "interview" | "decision" | "approved" | "rejected";
  stage_label: string;
  created_at: string;
  interview: InterviewSchedule | null;
  attendance_confirmed: boolean;
  reschedule_requested: boolean;
  rejection_note: string;
}

export interface AttendRequest {
  token: string;
}

export interface AttendResult {
  name: string;
  code: string;
  interview: InterviewSchedule;
}

export interface ApplicationSubmitted {
  code: string;
  message: string;
}

export interface ApplicationDecision {
  note: string;
}

/** Super admin bulk removal of sample orders (mirror of RequestBulkDelete / RequestBulkDeleteResult). */
export interface RequestBulkDelete {
  ids: string[];
}

export interface RequestBulkDeleteResult {
  deleted: number;
  photos_deleted: number;
}

/** WhatsApp automation (mirror of backend models/wa.py). */
export type WaPhoneFormat = "62" | "+62" | "0";
export interface WaGatewayConfig {
  enabled: boolean;
  provider_name: string;
  send_url: string;
  auth_header: string;
  auth_scheme: string;
  phone_field: string;
  message_field: string;
  phone_format: WaPhoneFormat;
  body_format: "json" | "form";
  extra_fields: string;
}
export interface WaGatewayStatus extends WaGatewayConfig {
  token_set: boolean;
  ready: boolean;
  meta_fallback: boolean;
}
export interface WaTest {
  phone: string;
  text: string;
}
export interface WaTestResult {
  ok: boolean;
  detail: string;
}
export interface WaTemplate {
  event: string;
  label: string;
  audience: "customer" | "technician" | "staff";
  when: string;
  enabled: boolean;
  text: string;
  default_text: string;
  placeholders: string[];
}
export interface WaTemplateUpdate {
  enabled: boolean;
  text: string;
}
export interface WaOutboxEntry {
  event: string;
  label: string;
  to: string;
  status: "sent" | "failed" | "skipped";
  detail: string;
  request_code: string;
  at: string;
  audience: "customer" | "technician" | "staff";
  customer_name: string;
  customer_phone: string;
  technician_name: string;
}

export interface WaCcContactInput {
  name: string;
  phone: string;
  note: string;
  active: boolean;
}
export interface WaCcContact extends WaCcContactInput {
  id: string;
  created_at: string;
}

export interface WaQuickMessage {
  label: string;
  text: string;
}
export interface WaQuickMessageSet {
  items: WaQuickMessage[];
}
export interface ManualWaMessage {
  text: string;
}
export interface ManualWaResult {
  ok: boolean;
  detail: string;
}

export const WA_EVENT_LABELS: Record<string, string> = {
  manual: "Pesan manual",
  on_the_way: "Teknisi berangkat", completed: "Servis selesai", estimate: "Rincian biaya", reply: "Balasan pelanggan",
  visit_reminder: "Pengingat H-1", presence: "Balasan HADIR", welcome: "Selamat datang", order_received: "Pesanan diterima",
  payment_visit: "Bayar kunjungan sukses", payment_balance: "Pelunasan sukses", technician_assigned: "Teknisi ditugaskan",
  balance_reminder: "Pengingat tagihan", tech_new_job: "Teknisi: pekerjaan baru", tech_schedule_changed: "Teknisi: jadwal berubah",
  tech_depart_reminder: "Teknisi: waktunya berangkat",
  cancelled: "Pesanan dibatalkan pelanggan", tech_job_cancelled: "Teknisi: pesanan dibatalkan",
};
