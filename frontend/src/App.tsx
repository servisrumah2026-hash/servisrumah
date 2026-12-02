import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Home from "@/pages/Home";
import StaffLoginGate, { RootGate } from "@/pages/StaffLoginGate";
import { Toaster } from "@/components/ui/sonner";

// Non-home pages load on demand so the public homepage ships a smaller bundle.
const TechnicianApply = lazy(() => import("@/pages/TechnicianApply"));
const ApplicationStatus = lazy(() => import("@/pages/ApplicationStatus"));
const InterviewAttend = lazy(() => import("@/pages/InterviewAttend"));
const SharedResult = lazy(() => import("@/pages/SharedResult"));
const ShareLocationPage = lazy(() => import("@/pages/ShareLocation"));
const TermsPage = lazy(() => import("@/pages/Terms"));
const TechnicianDashboard = lazy(() => import("@/pages/TechnicianDashboard"));
const ServiceLanding = lazy(() => import("@/pages/ServiceLanding"));
const AreaLanding = lazy(() => import("@/pages/AreaLanding"));
const TipsIndex = lazy(() => import("@/pages/Tips").then((m) => ({ default: m.TipsIndex })));
const ArticlePage = lazy(() => import("@/pages/Tips").then((m) => ({ default: m.ArticlePage })));
const PaymentResult = lazy(() => import("@/pages/Payment").then((m) => ({ default: m.PaymentResult })));
const PaymentSimulation = lazy(() => import("@/pages/Payment").then((m) => ({ default: m.PaymentSimulation })));

function PageLoading() {
  return <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-500" data-testid="page-loading">Memuat…</div>;
}

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<RootGate />} />
          <Route path="/layanan/:slug" element={<ServiceLanding />} />
          <Route path="/area/:slug" element={<AreaLanding />} />
          <Route path="/tips" element={<TipsIndex />} />
          <Route path="/tips.html" element={<TipsIndex />} />
          <Route path="/syarat-ketentuan" element={<TermsPage />} />
          <Route path="/tips/:slug" element={<ArticlePage />} />
          <Route path="/hasil/:token" element={<SharedResult />} />
          <Route path="/bagikan-lokasi/:token" element={<ShareLocationPage />} />
          <Route path="/pembayaran" element={<PaymentResult />} />
          <Route path="/bayar-simulasi/:requestId/:kind" element={<PaymentSimulation />} />
          <Route path="/daftar-teknisi" element={<TechnicianApply />} />
          <Route path="/daftar-teknisi/status" element={<ApplicationStatus />} />
          <Route path="/daftar-teknisi/hadir" element={<InterviewAttend />} />
          <Route path="/teknisi/login" element={<StaffLoginGate />} />
          <Route path="/teknisi" element={<TechnicianDashboard />} />
          <Route path="/:loginPath" element={<StaffLoginGate />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
      <Toaster />
    </>
  );
}
