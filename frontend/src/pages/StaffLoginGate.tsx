import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";

import Home from "@/pages/Home";
import TechnicianLogin from "@/pages/TechnicianLogin";
import { apiGet } from "@/lib/api";
import type { LoginGate } from "@/lib/servis";

/** Shows the staff login only at the address the super admin chose; anywhere else the visitor just sees the home page. */
export default function StaffLoginGate() {
  const path = useLocation().pathname.replace(/^\/+|\/+$/g, "");
  const gate = useQuery({ queryKey: ["login-gate", path], queryFn: () => apiGet<LoginGate>(`/auth/login-gate?path=${encodeURIComponent(path)}`), retry: false });
  if (gate.isPending) return <main className="min-h-screen bg-[#F1F5F9]" data-testid="login-gate-loading" />;
  return gate.data?.allowed ? <TechnicianLogin /> : <Home />;
}
