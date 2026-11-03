import { BadgeCheck, ChevronDown } from "lucide-react";
import { HOME_SEO } from "@/content/homeSeo";

export function HomeAbout() {
  const s = HOME_SEO;
  return (
    <>
      <section className="border-t border-slate-200 bg-white" data-testid="about-section">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:px-8 lg:py-20">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="about-eyebrow">{s.intro.eyebrow}</p>
            <h2 className="mt-3 font-heading text-3xl font-bold leading-tight tracking-tight text-slate-950" data-testid="about-title">{s.intro.title}</h2>
            {s.intro.paragraphs.map((text, index) => <p key={index} className="mt-4 text-base leading-7 text-slate-600" data-testid={`about-paragraph-${index}`}>{text}</p>)}
            <h3 className="mt-10 font-heading text-xl font-bold text-slate-900" data-testid="about-services-title">{s.services.title}</h3>
            <ul className="mt-4 space-y-3" data-testid="about-services-list">
              {s.services.items.map((item, index) => <li key={item.title} className="text-sm leading-6 text-slate-600" data-testid={`about-service-${index}`}><strong className="text-slate-900">{item.title}:</strong> {item.text}</li>)}
            </ul>
          </div>
          <div>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-950" data-testid="benefits-title">{s.benefits.title}</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2" data-testid="benefits-list">
              {s.benefits.items.map((item, index) => (
                <li key={item.title} className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[#0F52BA]/40" data-testid={`benefit-${index}`}>
                  <BadgeCheck className="size-5 text-[#059669]" />
                  <h3 className="mt-3 font-heading font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">{item.text}</p>
                </li>
              ))}
            </ul>
            <h2 className="mt-12 font-heading text-2xl font-bold tracking-tight text-slate-950" data-testid="steps-title">{s.steps.title}</h2>
            <ol className="mt-6 space-y-4" data-testid="steps-list">
              {s.steps.items.map((item, index) => (
                <li key={item.title} className="flex gap-4" data-testid={`step-${index}`}>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-sm font-bold text-white">{index + 1}</span>
                  <div><h3 className="font-heading font-bold text-slate-900">{item.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{item.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <section className="border-t border-slate-200 bg-[#F1F5F9]" data-testid="faq-section">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <h2 className="font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="faq-title">{s.faq.title}</h2>
          <div className="mt-8 space-y-3" data-testid="faq-list">
            {s.faq.items.map((item, index) => (
              <details key={item.title} className="group rounded-2xl border border-slate-200 bg-white p-5 open:shadow-sm" data-testid={`faq-item-${index}`}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading font-bold text-slate-900" data-testid={`faq-question-${index}`}>
                  {item.title}<ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-slate-600" data-testid={`faq-answer-${index}`}>{item.text}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
