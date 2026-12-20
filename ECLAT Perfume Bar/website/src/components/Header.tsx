"use client";
import { useState, useEffect } from "react";
import { siteConfig } from "@/config/site";
import { Menu, X } from "lucide-react";

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-500"
      style={{
        background: scrolled ? "rgba(245,240,230,0.97)" : "transparent",
        backdropFilter: scrolled ? "blur(12px)" : "none",
        borderBottom: scrolled ? "1px solid rgba(198,167,106,0.15)" : "1px solid transparent",
      }}
    >
      <div className="max-w-7xl mx-auto px-6 md:px-10 flex items-center justify-between h-20">
        <a
          href="#home"
          className="text-2xl tracking-[0.25em] font-[family-name:var(--font-serif)] no-underline"
          style={{ color: "#292D20" }}
        >
          ÉCLAT
        </a>

        <nav className="hidden lg:flex items-center gap-8">
          {siteConfig.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-xs tracking-[0.15em] uppercase no-underline transition-colors duration-300 hover:opacity-70"
              style={{ color: "#41452D" }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden lg:block">
          <a href="#booking" className="btn-primary" style={{
            display: "inline-flex", alignItems: "center", gap: "0.5rem",
            padding: "0.75rem 1.75rem", background: "#C6A76A", color: "#FAF8F2",
            fontSize: "0.6875rem", letterSpacing: "0.15em", textTransform: "uppercase" as const,
            textDecoration: "none", fontWeight: 500, transition: "all 0.3s",
          }}>
            Book Your Experience
          </a>
        </div>

        <button
          className="lg:hidden bg-transparent border-none cursor-pointer p-2"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
        >
          {menuOpen ? <X size={24} color="#292D20" /> : <Menu size={24} color="#292D20" />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          className="lg:hidden fixed inset-0 top-20 flex flex-col items-center pt-16 gap-8"
          style={{ background: "rgba(245,240,230,0.98)", backdropFilter: "blur(20px)" }}
        >
          {siteConfig.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className="text-sm tracking-[0.2em] uppercase no-underline"
              style={{ color: "#41452D" }}
            >
              {item.label}
            </a>
          ))}
          <a
            href="#booking"
            onClick={() => setMenuOpen(false)}
            style={{
              marginTop: "1rem", display: "inline-flex", padding: "1rem 2.5rem",
              background: "#C6A76A", color: "#FAF8F2", fontSize: "0.75rem",
              letterSpacing: "0.15em", textTransform: "uppercase" as const,
              textDecoration: "none", fontWeight: 500,
            }}
          >
            Book Your Experience
          </a>
        </div>
      )}
    </header>
  );
}
