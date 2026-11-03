import { Routes, Route } from "react-router-dom";
import TechnicianApply from "@/pages/TechnicianApply";
import ApplicationStatus from "@/pages/ApplicationStatus";
import InterviewAttend from "@/pages/InterviewAttend";
import Home from "@/pages/Home";
import { PaymentResult, PaymentSimulation } from "@/pages/Payment";
import SharedResult from "@/pages/SharedResult";
import TechnicianDashboard from "@/pages/TechnicianDashboard";
import StaffLoginGate, { RootGate } from "@/pages/StaffLoginGate";
import { Toaster } from "@/components/ui/sonner";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<RootGate />} />
        <Route path="/hasil/:token" element={<SharedResult />} />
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
      <Toaster />
    </>
  );
}
