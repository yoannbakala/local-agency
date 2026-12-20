"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { siteConfig } from "@/config/site";
import {
  ArrowRight, ChevronRight, ChevronLeft, Mail, Phone, MapPin,
  Heart, Sparkles, Gift, Building2, PartyPopper, Users, Star,
  Snowflake, GraduationCap, Gem, Menu, X,
} from "lucide-react";

const serviceIcons = [Heart, Sparkles, Gift, PartyPopper, Building2, Users, Star, Snowflake, GraduationCap, Gem];

const panels = [
  { id: "hero", label: "Home" },
  { id: "experience", label: "Experience" },
  { id: "services", label: "Events" },
  { id: "packages", label: "Packages" },
  { id: "gallery", label: "Gallery" },
  { id: "booking", label: "Book" },
  { id: "contact", label: "Contact" },
];

export default function V2Page() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activePanel, setActivePanel] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      if (isMobile) {
        const idx = Math.round(el.scrollTop / window.innerHeight);
        setActivePanel(Math.min(idx, panels.length - 1));
      } else {
        const idx = Math.round(el.scrollLeft / window.innerWidth);
        setActivePanel(Math.min(idx, panels.length - 1));
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [isMobile]);

  const goTo = useCallback((idx: number) => {
    scrollRef.current?.scrollTo({
      left: isMobile ? 0 : idx * window.innerWidth,
      top: isMobile ? idx * window.innerHeight : 0,
      behavior: "smooth",
    });
    setMenuOpen(false);
  }, [isMobile]);

  const next = () => goTo(Math.min(activePanel + 1, panels.length - 1));
  const prev = () => goTo(Math.max(activePanel - 1, 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next();
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      {/* Fixed nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-5"
        style={{ background: "linear-gradient(to bottom, rgba(10,10,10,0.9), transparent)" }}>
        <span className="text-2xl tracking-[0.3em] font-[family-name:var(--font-v2-serif)]"
          style={{ color: "#C9A84C" }}>
          ÉCLAT
        </span>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-8">
          {panels.map((p, i) => (
            <button key={p.id} onClick={() => goTo(i)}
              className="text-[11px] tracking-[0.15em] uppercase border-none bg-transparent cursor-pointer transition-colors duration-300"
              style={{ color: activePanel === i ? "#C9A84C" : "rgba(242,236,224,0.5)", fontFamily: "var(--font-v2-sans)" }}>
              {p.label}
            </button>
          ))}
        </div>

        {/* Mobile hamburger */}
        <button className="md:hidden bg-transparent border-none cursor-pointer"
          style={{ color: "#C9A84C" }}
          onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </nav>

      {/* Mobile menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6"
            style={{ background: "rgba(10,10,10,0.95)" }}>
            {panels.map((p, i) => (
              <button key={p.id} onClick={() => goTo(i)}
                className="text-lg tracking-[0.2em] uppercase border-none bg-transparent cursor-pointer"
                style={{ color: activePanel === i ? "#C9A84C" : "#F2ECE0", fontFamily: "var(--font-v2-serif)" }}>
                {p.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Panel dots — right side on desktop, bottom on mobile */}
      <div className="fixed z-40 hidden md:flex flex-col gap-3"
        style={{ right: "24px", top: "50%", transform: "translateY(-50%)" }}>
        {panels.map((_, i) => (
          <button key={i} className={`v2-nav-dot ${activePanel === i ? "active" : ""}`}
            onClick={() => goTo(i)} aria-label={`Go to ${panels[i].label}`} />
        ))}
      </div>

      {/* Arrow nav — desktop only */}
      {activePanel > 0 && (
        <button onClick={prev}
          className="fixed left-6 top-1/2 -translate-y-1/2 z-40 hidden md:flex items-center justify-center w-12 h-12 rounded-full border bg-transparent cursor-pointer transition-all duration-300 hover:scale-110"
          style={{ borderColor: "rgba(201,168,76,0.3)", color: "#C9A84C" }}>
          <ChevronLeft size={20} />
        </button>
      )}
      {activePanel < panels.length - 1 && (
        <button onClick={next}
          className="fixed right-16 top-1/2 -translate-y-1/2 z-40 hidden md:flex items-center justify-center w-12 h-12 rounded-full border bg-transparent cursor-pointer transition-all duration-300 hover:scale-110"
          style={{ borderColor: "rgba(201,168,76,0.3)", color: "#C9A84C" }}>
          <ChevronRight size={20} />
        </button>
      )}

      {/* Horizontal scroll container */}
      <div ref={scrollRef} className="v2-scroll-container">

        {/* Panel 1: Hero */}
        <section className="v2-panel flex items-center justify-center">
          <Image src="/images/v2/hero-cart.png" alt="ÉCLAT luxury perfume bar" fill
            className="object-cover" style={{ opacity: 0.4 }} priority sizes="100vw" />
          <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, rgba(10,10,10,0.7), rgba(42,34,24,0.5))" }} />
          <div className="relative z-10 text-center px-6 max-w-3xl">
            <motion.p initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="text-[11px] tracking-[0.4em] uppercase mb-6"
              style={{ color: "#C9A84C" }}>
              Luxury Mobile Perfume Bar — Chicagoland
            </motion.p>
            <motion.h1 initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
              className="text-5xl md:text-7xl lg:text-8xl font-[family-name:var(--font-v2-serif)] mb-6 leading-[1.05]"
              style={{ fontWeight: 400 }}>
              Scent is the <em className="italic" style={{ color: "#C9A84C" }}>language</em> of memory.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
              className="text-sm md:text-base leading-relaxed mb-10 max-w-xl mx-auto"
              style={{ color: "rgba(242,236,224,0.65)" }}>
              An interactive luxury fragrance experience, brought directly to your celebration.
              Discover. Create. Remember.
            </motion.p>
            <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ delay: 0.8 }}
              className="flex gap-4 justify-center flex-wrap">
              <button onClick={() => goTo(5)}
                className="text-xs tracking-[0.15em] uppercase px-8 py-4 border-none cursor-pointer transition-all duration-300 hover:scale-105"
                style={{ background: "#C9A84C", color: "#0A0A0A", fontFamily: "var(--font-v2-sans)", fontWeight: 600 }}>
                Book Your Experience
              </button>
              <button onClick={next}
                className="text-xs tracking-[0.15em] uppercase px-8 py-4 bg-transparent cursor-pointer transition-all duration-300 hover:scale-105 flex items-center gap-2"
                style={{ border: "1px solid rgba(201,168,76,0.4)", color: "#C9A84C", fontFamily: "var(--font-v2-sans)" }}>
                Explore <ChevronRight size={14} />
              </button>
            </motion.div>
          </div>

          {/* Bottom gradient fade */}
          <div className="absolute bottom-0 left-0 right-0 h-32"
            style={{ background: "linear-gradient(to top, #0A0A0A, transparent)" }} />
        </section>

        {/* Panel 2: The Experience */}
        <section className="v2-panel flex">
          {/* Left half — image */}
          <div className="hidden md:block relative w-1/2 h-full">
            <Image src="/images/v2/experience.png" alt="Perfume consultation" fill
              className="object-cover" style={{ opacity: 0.7 }} sizes="50vw" />
            <div className="absolute inset-0" style={{ background: "linear-gradient(to right, transparent, #0A0A0A)" }} />
          </div>
          {/* Right half — content */}
          <div className="w-full md:w-1/2 flex flex-col justify-center px-8 md:px-16 lg:px-20">
            <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} transition={{ delay: 0.2 }}
              className="text-[10px] tracking-[0.4em] uppercase mb-4"
              style={{ color: "#C9A84C" }}>
              The ÉCLAT Experience
            </motion.p>
            <motion.h2 initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}
              className="text-3xl md:text-5xl font-[family-name:var(--font-v2-serif)] mb-10 leading-tight"
              style={{ fontWeight: 400 }}>
              Three moments. One unforgettable memory.
            </motion.h2>

            {[
              { num: "01", title: "Discover", desc: "Explore a curated collection of luxury fragrances, guided by our scent consultants." },
              { num: "02", title: "Create", desc: "Experiment with scent combinations. Personalize your fragrance experience." },
              { num: "03", title: "Take Home", desc: "Leave with a keepsake fragrance — a scent tied to a moment worth remembering." },
            ].map((step, i) => (
              <motion.div key={step.num} initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + i * 0.15 }}
                className="flex gap-6 mb-8 pb-8"
                style={{ borderBottom: "1px solid rgba(201,168,76,0.12)" }}>
                <span className="text-3xl font-[family-name:var(--font-v2-serif)] shrink-0"
                  style={{ color: "#C9A84C", fontWeight: 300 }}>
                  {step.num}
                </span>
                <div>
                  <h3 className="text-lg font-[family-name:var(--font-v2-serif)] mb-2" style={{ fontWeight: 500 }}>
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: "rgba(242,236,224,0.55)" }}>
                    {step.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Panel 3: Services / Events */}
        <section className="v2-panel flex flex-col justify-center px-8 md:px-16">
          <div className="max-w-6xl mx-auto w-full">
            <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              className="text-[10px] tracking-[0.4em] uppercase mb-4"
              style={{ color: "#C9A84C" }}>
              For Every Occasion
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              className="text-3xl md:text-5xl font-[family-name:var(--font-v2-serif)] mb-12"
              style={{ fontWeight: 400 }}>
              Events we elevate.
            </motion.h2>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {siteConfig.services.map((service, i) => {
                const Icon = serviceIcons[i];
                return (
                  <motion.div key={service.name}
                    initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="group relative aspect-[4/5] overflow-hidden cursor-pointer">
                    <Image src={service.image} alt={service.name} fill
                      className="object-cover transition-transform duration-700 group-hover:scale-110"
                      style={{ opacity: 0.35 }} sizes="(max-width: 768px) 50vw, 20vw" />
                    <div className="absolute inset-0 transition-all duration-500"
                      style={{ background: "linear-gradient(to top, rgba(10,10,10,0.9), rgba(10,10,10,0.3))" }} />
                    <div className="absolute inset-0 flex flex-col items-center justify-end pb-6 z-10">
                      <Icon size={20} className="mb-3 transition-transform duration-500 group-hover:-translate-y-1"
                        style={{ color: "#C9A84C" }} />
                      <span className="text-[10px] tracking-[0.15em] uppercase text-center px-2"
                        style={{ color: "#F2ECE0" }}>
                        {service.name}
                      </span>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left"
                      style={{ background: "#C9A84C" }} />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Panel 4: Packages */}
        <section className="v2-panel flex items-center justify-center px-6 md:px-16">
          <div className="max-w-6xl w-full">
            <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              className="text-[10px] tracking-[0.4em] uppercase mb-4 text-center"
              style={{ color: "#C9A84C" }}>
              Curated Packages
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              className="text-3xl md:text-5xl font-[family-name:var(--font-v2-serif)] mb-14 text-center"
              style={{ fontWeight: 400 }}>
              Choose your experience.
            </motion.h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {siteConfig.packages.map((pkg, i) => (
                <motion.div key={pkg.name}
                  initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.15 }}
                  className="p-8 flex flex-col transition-all duration-500 hover:-translate-y-1"
                  style={{
                    background: pkg.featured ? "linear-gradient(145deg, #1A1A1A, #2A2218)" : "#1A1A1A",
                    border: pkg.featured ? "1px solid rgba(201,168,76,0.3)" : "1px solid rgba(242,236,224,0.08)",
                  }}>
                  {pkg.featured && (
                    <span className="text-[9px] tracking-[0.25em] uppercase mb-4 inline-block self-start px-3 py-1"
                      style={{ background: "rgba(201,168,76,0.15)", color: "#C9A84C" }}>
                      Most Popular
                    </span>
                  )}
                  <h3 className="text-xl font-[family-name:var(--font-v2-serif)] mb-2" style={{ fontWeight: 500 }}>
                    {pkg.name}
                  </h3>
                  <p className="text-xs mb-6" style={{ color: "rgba(242,236,224,0.4)" }}>
                    {pkg.tagline}
                  </p>
                  <ul className="flex-1 mb-8">
                    {pkg.features.map((f) => (
                      <li key={f} className="flex items-start gap-3 py-2.5 text-sm"
                        style={{ color: "rgba(242,236,224,0.7)", borderBottom: "1px solid rgba(242,236,224,0.05)" }}>
                        <span style={{ color: "#C9A84C", fontSize: "8px", marginTop: "5px" }}>◆</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <button onClick={() => goTo(5)}
                    className="text-xs tracking-[0.12em] uppercase py-3 border-none cursor-pointer transition-all duration-300 hover:scale-[1.02]"
                    style={{
                      background: pkg.featured ? "#C9A84C" : "transparent",
                      color: pkg.featured ? "#0A0A0A" : "#C9A84C",
                      border: pkg.featured ? "none" : "1px solid rgba(201,168,76,0.3)",
                      fontFamily: "var(--font-v2-sans)", fontWeight: 600,
                    }}>
                    Request Quote
                  </button>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Panel 5: Gallery */}
        <section className="v2-panel flex items-center">
          <div className="w-full h-full flex flex-col justify-center px-8 md:px-16">
            <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              className="text-[10px] tracking-[0.4em] uppercase mb-4"
              style={{ color: "#C9A84C" }}>
              Captured Moments
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              className="text-3xl md:text-5xl font-[family-name:var(--font-v2-serif)] mb-10"
              style={{ fontWeight: 400 }}>
              Every event, a story.
            </motion.h2>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-6xl">
              {[
                { src: "/images/v2/hero-cart.png", span: "col-span-2 row-span-2" },
                { src: "/images/v2/experience.png", span: "" },
                { src: "/images/v2/bottles.png", span: "" },
                { src: "/images/v2/venue.png", span: "col-span-2" },
              ].map((img, i) => (
                <motion.div key={i} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
                  transition={{ delay: i * 0.1 }}
                  className={`relative overflow-hidden group ${img.span}`}
                  style={{ aspectRatio: img.span.includes("row-span") ? "1" : "16/10" }}>
                  <Image src={img.src} alt="ÉCLAT gallery" fill
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                    sizes="(max-width: 768px) 50vw, 25vw" />
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{ background: "rgba(201,168,76,0.1)" }} />
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Panel 6: Booking */}
        <section className="v2-panel flex">
          {/* Left image */}
          <div className="hidden md:block relative w-2/5 h-full">
            <Image src="/images/v2/guest.png" alt="Guest experiencing ÉCLAT" fill
              className="object-cover" style={{ opacity: 0.6 }} sizes="40vw" />
            <div className="absolute inset-0" style={{ background: "linear-gradient(to right, transparent 60%, #0A0A0A)" }} />
          </div>
          {/* Right form */}
          <div className="w-full md:w-3/5 flex flex-col justify-center px-8 md:px-16 lg:px-24">
            <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
              className="text-[10px] tracking-[0.4em] uppercase mb-4"
              style={{ color: "#C9A84C" }}>
              Book Your Experience
            </motion.p>
            <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              className="text-3xl md:text-4xl font-[family-name:var(--font-v2-serif)] mb-10"
              style={{ fontWeight: 400 }}>
              Let&apos;s create something unforgettable.
            </motion.h2>

            <form className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-xl" onSubmit={e => e.preventDefault()}>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] tracking-[0.15em] uppercase" style={{ color: "rgba(242,236,224,0.5)" }}>Name</label>
                <input type="text" className="bg-transparent py-3 text-sm outline-none"
                  style={{ borderBottom: "1px solid rgba(201,168,76,0.2)", color: "#F2ECE0", fontFamily: "var(--font-v2-sans)" }}
                  placeholder="Your name" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] tracking-[0.15em] uppercase" style={{ color: "rgba(242,236,224,0.5)" }}>Email</label>
                <input type="email" className="bg-transparent py-3 text-sm outline-none"
                  style={{ borderBottom: "1px solid rgba(201,168,76,0.2)", color: "#F2ECE0", fontFamily: "var(--font-v2-sans)" }}
                  placeholder="email@example.com" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] tracking-[0.15em] uppercase" style={{ color: "rgba(242,236,224,0.5)" }}>Event Type</label>
                <select className="bg-transparent py-3 text-sm outline-none appearance-none cursor-pointer"
                  style={{ borderBottom: "1px solid rgba(201,168,76,0.2)", color: "#F2ECE0", fontFamily: "var(--font-v2-sans)" }}>
                  <option value="" style={{ background: "#1A1A1A" }}>Select event type</option>
                  {siteConfig.eventTypes.map((t) => (
                    <option key={t} value={t} style={{ background: "#1A1A1A" }}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] tracking-[0.15em] uppercase" style={{ color: "rgba(242,236,224,0.5)" }}>Preferred Date</label>
                <input type="date" className="bg-transparent py-3 text-sm outline-none"
                  style={{ borderBottom: "1px solid rgba(201,168,76,0.2)", color: "#F2ECE0", fontFamily: "var(--font-v2-sans)" }} />
              </div>
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="text-[10px] tracking-[0.15em] uppercase" style={{ color: "rgba(242,236,224,0.5)" }}>Tell us about your event</label>
                <textarea rows={3} className="bg-transparent py-3 text-sm outline-none resize-none"
                  style={{ borderBottom: "1px solid rgba(201,168,76,0.2)", color: "#F2ECE0", fontFamily: "var(--font-v2-sans)" }}
                  placeholder="Guest count, venue, vision..." />
              </div>
              <div className="md:col-span-2 mt-4">
                <button type="submit"
                  className="text-xs tracking-[0.15em] uppercase px-10 py-4 border-none cursor-pointer transition-all duration-300 hover:scale-105 flex items-center gap-3"
                  style={{ background: "#C9A84C", color: "#0A0A0A", fontFamily: "var(--font-v2-sans)", fontWeight: 600 }}>
                  Submit Inquiry <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Panel 7: Contact + Footer */}
        <section className="v2-panel flex flex-col">
          <div className="flex-1 flex items-center justify-center px-8">
            <div className="max-w-4xl w-full text-center">
              <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
                className="text-[10px] tracking-[0.4em] uppercase mb-4"
                style={{ color: "#C9A84C" }}>
                Get In Touch
              </motion.p>
              <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                className="text-3xl md:text-5xl font-[family-name:var(--font-v2-serif)] mb-6"
                style={{ fontWeight: 400 }}>
                Every celebration deserves a signature.
              </motion.h2>
              <p className="text-sm max-w-lg mx-auto mb-14 leading-relaxed"
                style={{ color: "rgba(242,236,224,0.5)" }}>
                Ready to elevate your next event? Let&apos;s start the conversation.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-14">
                {[
                  { icon: Mail, label: "Email", value: siteConfig.contact.email },
                  { icon: Phone, label: "Phone", value: siteConfig.contact.phone },
                  { icon: MapPin, label: "Service Area", value: "Chicagoland & Suburbs" },
                ].map((item) => (
                  <div key={item.label} className="p-6"
                    style={{ border: "1px solid rgba(201,168,76,0.12)" }}>
                    <item.icon size={20} className="mx-auto mb-3" style={{ color: "#C9A84C" }} />
                    <p className="text-[10px] tracking-[0.15em] uppercase mb-2"
                      style={{ color: "rgba(242,236,224,0.4)" }}>{item.label}</p>
                    <p className="text-sm" style={{ color: "#F2ECE0" }}>{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex justify-center gap-4 flex-wrap">
                <button onClick={() => goTo(5)}
                  className="text-xs tracking-[0.15em] uppercase px-8 py-4 border-none cursor-pointer transition-all duration-300 hover:scale-105"
                  style={{ background: "#C9A84C", color: "#0A0A0A", fontFamily: "var(--font-v2-sans)", fontWeight: 600 }}>
                  Book Your Experience
                </button>
                <button onClick={() => goTo(0)}
                  className="text-xs tracking-[0.15em] uppercase px-8 py-4 bg-transparent cursor-pointer transition-all duration-300 hover:scale-105"
                  style={{ border: "1px solid rgba(201,168,76,0.3)", color: "#C9A84C", fontFamily: "var(--font-v2-sans)" }}>
                  Back to Top
                </button>
              </div>
            </div>
          </div>

          {/* Footer bar */}
          <div className="px-8 py-6 flex flex-col md:flex-row justify-between items-center gap-3"
            style={{ borderTop: "1px solid rgba(201,168,76,0.08)" }}>
            <span className="text-xs" style={{ color: "rgba(242,236,224,0.3)" }}>
              &copy; 2026 ÉCLAT Perfume Bar. All rights reserved.
            </span>
            <span className="text-lg tracking-[0.3em] font-[family-name:var(--font-v2-serif)]"
              style={{ color: "rgba(201,168,76,0.3)" }}>
              ÉCLAT
            </span>
            <div className="flex gap-6">
              <span className="text-xs cursor-pointer" style={{ color: "rgba(242,236,224,0.3)" }}>Privacy</span>
              <span className="text-xs cursor-pointer" style={{ color: "rgba(242,236,224,0.3)" }}>Terms</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
