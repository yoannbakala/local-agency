"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { siteConfig } from "@/config/site";

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section id="faq" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#FAF8F2" }}>
      <div className="max-w-3xl mx-auto">
        <p
          className="text-xs tracking-[0.3em] uppercase text-center mb-4"
          style={{ color: "#C6A76A" }}
        >
          Questions
        </p>
        <h2
          className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-16"
          style={{ color: "#292D20", fontWeight: 400 }}
        >
          Frequently Asked
        </h2>

        <div className="flex flex-col">
          {siteConfig.faqs.map((faq, i) => (
            <div
              key={i}
              style={{ borderBottom: "1px solid rgba(198,167,106,0.2)" }}
            >
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between py-6 text-left bg-transparent border-none cursor-pointer"
              >
                <span
                  className="text-base md:text-lg pr-8"
                  style={{ color: "#292D20", fontWeight: 400 }}
                >
                  {faq.q}
                </span>
                <ChevronDown
                  size={20}
                  style={{
                    color: "#C6A76A",
                    transform: open === i ? "rotate(180deg)" : "rotate(0)",
                    transition: "transform 0.3s",
                    flexShrink: 0,
                  }}
                />
              </button>
              <div
                style={{
                  maxHeight: open === i ? "300px" : "0",
                  overflow: "hidden",
                  transition: "max-height 0.4s ease",
                }}
              >
                <p
                  className="pb-6 text-sm leading-relaxed"
                  style={{ color: "#41452D", opacity: 0.8 }}
                >
                  {faq.a}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
