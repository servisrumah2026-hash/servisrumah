import { useEffect } from "react";

interface PageMeta {
  title: string;
  description: string;
  canonical: string;
}

function setMeta(selector: string, attr: "content" | "href", value: string, create: () => HTMLElement) {
  let element = document.head.querySelector<HTMLElement>(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  element.setAttribute(attr, value);
}

/** Sets title, description, canonical and OG tags. Every indexable page calls this, so no restore is needed. */
export function usePageMeta({ title, description, canonical }: PageMeta) {
  useEffect(() => {
    document.title = title;
    const meta = (name: string, property = false) => () => {
      const element = document.createElement("meta");
      element.setAttribute(property ? "property" : "name", name);
      return element;
    };
    setMeta('meta[name="description"]', "content", description, meta("description"));
    setMeta('meta[property="og:title"]', "content", title, meta("og:title", true));
    setMeta('meta[property="og:description"]', "content", description, meta("og:description", true));
    setMeta('meta[property="og:url"]', "content", canonical, meta("og:url", true));
    setMeta('link[rel="canonical"]', "href", canonical, () => {
      const link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      return link;
    });
  }, [title, description, canonical]);
}

export const HOME_META: PageMeta = {
  title: "ServisRumah — Servis AC, Kulkas, Mesin Cuci & Kompor Panggilan ke Rumah",
  description: "Servis AC, kulkas, mesin cuci, dan kompor langsung ke rumah di Bandung Raya. Pesan teknisi terpercaya online, pantau kedatangan teknisi, bayar aman, dan dapat garansi servis.",
  canonical: "https://www.servisrumah.com/",
};
