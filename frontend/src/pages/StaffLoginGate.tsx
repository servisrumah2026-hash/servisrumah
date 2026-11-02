import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";

import Home from "@/pages/Home";
import TechnicianLogin from "@/pages/TechnicianLogin";
import { apiGet } from "@/lib/api";
import type { LoginGate } from "@/lib/servis";

function useLoginGate(path: string) {
  const host = window.location.hostname;
  return useQuery({
    queryKey: ["login-gate", host, path],
    queryFn: () => apiGet<LoginGate>(`/auth/login-gate?path=${encodeURIComponent(path)}&host=${encodeURIComponent(host)}`),
    retry: false,
    staleTime: 300000,
  });
}

/** Shows the staff login only where the super admin allows it (staff subdomain, or the secret path elsewhere);
 *  anywhere else the visitor just sees the home page. */
export default function StaffLoginGate() {
  const path = useLocation().pathname.replace(/^\/+|\/+$/g, "");
  const gate = useLoginGate(path);
  if (gate.isPending) return <main className="min-h-screen bg-[#F1F5F9]" data-testid="login-gate-loading" />;
  return gate.data?.allowed ? <TechnicianLogin team={gate.data.staff_host ? gate.data : undefined} /> : <Home />;
}

/** "/": on the staff subdomain it is the staff login; everywhere else the customer home page. */
export function RootGate() {
  const gate = useLoginGate("");
  if (gate.isPending) return <main className="min-h-screen bg-white" data-testid="root-gate-loading" />;
  return gate.data?.staff_host && gate.data.allowed ? <TechnicianLogin team={gate.data} /> : <Home />;
}
