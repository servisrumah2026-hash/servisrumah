import { MessageCircle } from "lucide-react";
import { whatsappUrl } from "@/content/business";
import { useBusiness } from "@/lib/useBusiness";

/** Floating "Chat WhatsApp" button with a page-specific prefilled message. */
export function WhatsAppFloat({ message }: { message: string }) {
  const business = useBusiness();
  return (
    <a
      href={whatsappUrl(message, business.whatsapp)}
      target="_blank"
      rel="noopener noreferrer"
      className="group fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#25D366] py-3 pl-3 pr-4 text-sm font-bold text-white shadow-[0_14px_40px_-12px_rgba(37,211,102,0.8)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_-10px_rgba(37,211,102,0.9)] sm:bottom-7 sm:right-7"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Chat WhatsApp ServisRumah"
      data-testid="whatsapp-float-button"
    >
      <span className="relative flex size-8 items-center justify-center rounded-full bg-white/20">
        <span className="absolute inset-0 animate-ping rounded-full bg-white/30 [animation-duration:2.4s]" />
        <MessageCircle className="relative size-5" />
      </span>
      <span>Tanya via WhatsApp</span>
    </a>
  );
}
