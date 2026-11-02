import { Routes, Route } from "react-router-dom";
import Home from "@/pages/Home";
import SharedResult from "@/pages/SharedResult";
import TechnicianDashboard from "@/pages/TechnicianDashboard";
import TechnicianLogin from "@/pages/TechnicianLogin";
import { Toaster } from "@/components/ui/sonner";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/hasil/:token" element={<SharedResult />} />
        <Route path="/teknisi/login" element={<TechnicianLogin />} />
        <Route path="/teknisi" element={<TechnicianDashboard />} />
        <Route path="*" element={<Home />} />
      </Routes>
      <Toaster />
    </>
  );
}
