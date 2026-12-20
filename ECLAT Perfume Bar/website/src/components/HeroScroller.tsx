"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { siteConfig } from "@/config/site";

const scenes = [
  { src: "/images/events/wedding-bg.png", alt: "Wedding venue" },
  { src: "/images/events/corporate-bg.png", alt: "Corporate gala" },
  { src: "/images/events/private-bg.png", alt: "Private celebration" },
];

export default function HeroScroller() {
  const ref = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(-1);

  useEffect(() => {
    const onScroll = () => {
      if (!ref.current) return;
      const scrolled = -ref.current.getBoundingClientRect().top;
      const vh = window.innerHeight;
      if (scrolled <= 0) setScene(-1);
      else setScene(Math.min(Math.floor(scrolled / vh), scenes.length - 1));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const dark = scene >= 0;

  return (
    <section
      ref={ref}
      id="home"
      style={{ height: `${(scenes.length + 1) * 100}vh` }}
    >
      <div className="sticky top-0 h-screen flex flex-col items-center justify-end overflow-hidden">
        {/* Cream base */}
        <div className="absolute inset-0" style={{ background: "#FAF8F2" }} />

        {/* Venue backgrounds — each fades in and stays */}
        {scenes.map((s, i) => (
          <div
            key={s.src}
            className="absolute inset-0"
            style={{
              opacity: scene >= i ? 1 : 0,
              transition: "opacity 0.8s ease-in-out",
            }}
          >
            <Image
              src={s.src}
              alt={s.alt}
              fill
              className="object-cover"
              style={{ filter: "brightness(0.55)" }}
              priority={i === 0}
            />
          </div>
        ))}

        {/* Top text */}
        <div className="absolute top-0 left-0 right-0 z-10 pt-24 md:pt-28 text-center px-6">
          <p className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: "#C6A76A" }}>
            Luxury Mobile Perfume Bar
          </p>
          <h1
            className="text-3xl md:text-5xl lg:text-6xl font-[family-name:var(--font-serif)] leading-tight mb-2 mx-auto max-w-4xl"
            style={{
              color: dark ? "#FAF8F2" : "#292D20",
              fontWeight: 400,
              transition: "color 0.8s",
            }}
          >
            An unforgettable experience,{" "}
            <em className="font-[family-name:var(--font-serif)]" style={{ fontStyle: "italic" }}>
              bottled.
            </em>
          </h1>
          <p
            className="text-sm md:text-base leading-relaxed max-w-2xl mx-auto"
            style={{
              color: dark ? "rgba(250,248,242,0.85)" : "rgba(65,69,45,0.8)",
              transition: "color 0.8s",
            }}
          >
            {siteConfig.description}
          </p>
        </div>

        {/* Cart — anchored to bottom, scales with viewport */}
        <div className="relative z-10 w-full flex flex-col items-center" style={{ marginBottom: "-2%" }}>
          <div className="mx-auto" style={{ width: "min(90vw, 55vh)", maxWidth: "700px" }}>
            <Image
              src="/images/brand/cart.svg"
              alt="ÉCLAT Mobile Perfume Bar Cart"
              width={800}
              height={500}
              className="w-full h-auto"
              style={{ filter: dark ? "drop-shadow(0 8px 40px rgba(0,0,0,0.5))" : "drop-shadow(0 4px 20px rgba(0,0,0,0.1))", transition: "filter 0.8s" }}
              priority
            />
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-4 mb-16">
            <a
              href="#booking"
              className="inline-flex items-center gap-2 no-underline"
              style={{
                padding: "0.85rem 2rem",
                background: "#C6A76A",
                color: "#FAF8F2",
                fontSize: "0.7rem",
                letterSpacing: "0.15em",
                textTransform: "uppercase",
                fontWeight: 500,
              }}
            >
              Book Your Experience
            </a>
            <a
              href="#experience"
              className="inline-flex items-center gap-2 no-underline"
              style={{
                padding: "0.85rem 2rem",
                background: "transparent",
                color: dark ? "#FAF8F2" : "#292D20",
                fontSize: "0.7rem",
                letterSpacing: "0.15em",
                textTransform: "uppercase",
                fontWeight: 500,
                border: `1px solid ${dark ? "rgba(250,248,242,0.35)" : "rgba(198,167,106,0.4)"}`,
                transition: "all 0.8s",
              }}
            >
              Explore the Experience
            </a>
          </div>
        </div>

        {/* Scene dots */}
        <div className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-3 z-10">
          {scenes.map((_, i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full"
              style={{
                background: scene === i ? "#C6A76A" : dark ? "rgba(250,248,242,0.3)" : "rgba(198,167,106,0.3)",
                transition: "background 0.5s",
              }}
            />
          ))}
        </div>

        {/* Scroll indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10">
          <div
            className="w-px h-12"
            style={{
              background: `linear-gradient(to bottom, transparent, ${dark ? "rgba(250,248,242,0.4)" : "#C6A76A"})`,
              transition: "background 0.8s",
            }}
          />
        </div>
      </div>
    </section>
  );
}
