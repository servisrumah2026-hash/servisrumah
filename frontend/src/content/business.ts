// Official business contact data — single source for the footer, WhatsApp button and
// LocalBusiness structured data. Service-area business: no street address is published.
export const BUSINESS = {
  name: "ServisRumah",
  phoneDisplay: "0812-8052-324",
  phoneTel: "+628128052324",
  whatsapp: "628128052324",
  hoursLabel: "Setiap hari 08.00–17.00 WIB",
  opens: "08:00",
  closes: "17:00",
  region: "Bandung Raya",
};

export function whatsappUrl(message: string): string {
  return `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(message)}`;
}
