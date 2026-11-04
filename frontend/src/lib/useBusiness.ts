import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { BUSINESS, type PublicBusiness } from "@/content/business";
import { apiGet } from "@/lib/api";

export const BUSINESS_QUERY_KEY = ["business"] as const;

/** Live business contact data (super admin → Data Usaha); falls back to the built-in defaults. */
export function useBusiness(): PublicBusiness {
  const query = useQuery({
    queryKey: BUSINESS_QUERY_KEY,
    queryFn: () => apiGet<PublicBusiness>("/business"),
    staleTime: 5 * 60 * 1000,
  });
  return query.data ?? BUSINESS;
}

/** Keeps the LocalBusiness JSON-LD in <head> (pre-rendered with defaults) in sync with the live data. */
export function BusinessLdSync() {
  const business = useBusiness();
  useEffect(() => {
    const script = document.getElementById("business-ld");
    if (!script) return;
    // Lazy: the area/service lists live in the landing content chunk; keep them out of the home bundle.
    void import("@/content/landing").then(({ businessLd }) => { script.textContent = businessLd(business); });
  }, [business]);
  return null;
}
