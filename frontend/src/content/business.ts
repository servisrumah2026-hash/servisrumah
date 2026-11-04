// Business contact data shape served by GET /api/business (mirror of backend models/business.py PublicBusiness).
// BUSINESS holds the defaults: used at build time for the pre-rendered SEO HTML and as the fallback until the
// live values (edited by the super admin in "Data Usaha") arrive — see src/lib/useBusiness.ts.
export interface PublicBusiness {
  name: string;
  address: string;
  phone: string;
  whatsapp: string;
  days_label: string;
  opens: string;
  closes: string;
  hours_label: string;
  region: string;
  maps_url: string;
}

export const BUSINESS: PublicBusiness = {
  name: "ServisRumah",
  address: "",
  phone: "0812-8052-324",
  whatsapp: "628128052324",
  days_label: "Setiap hari",
  opens: "08:00",
  closes: "17:00",
  hours_label: "Setiap hari 08.00–17.00 WIB",
  region: "Bandung Raya",
  maps_url: "",
};

/** "0812-8052-324" → "+628128052324" for tel: links and structured data. */
export function phoneTel(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `+${digits.startsWith("0") ? `62${digits.slice(1)}` : digits}`;
}

export function whatsappUrl(message: string, whatsapp: string = BUSINESS.whatsapp): string {
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;
}
