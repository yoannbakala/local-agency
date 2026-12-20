import Image from "next/image";
import { siteConfig } from "@/config/site";
import {
  Sparkles, Heart, Gift, Building2, PartyPopper, Users, Star,
  Snowflake, GraduationCap, Gem, MapPin, Mail, Phone, ArrowRight,
  AtSign,
} from "lucide-react";
import IntroAnimation from "@/components/IntroAnimation";
import Header from "@/components/Header";
import BookingFlow from "@/components/BookingFlow";
import Gallery from "@/components/Gallery";
import FAQ from "@/components/FAQ";
import HeroScroller from "@/components/HeroScroller";

const serviceIcons = [Heart, Sparkles, Gift, PartyPopper, Building2, Users, Star, Snowflake, GraduationCap, Gem];

export default function Home() {
  return (
    <>
      <IntroAnimation />
      <Header />

      {/* Hero — scroll-locked background changer */}
      <HeroScroller />

      {/* The Experience */}
      <section id="experience" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#FAF8F2" }}>
        <div className="max-w-5xl mx-auto">
          <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
            The ÉCLAT Experience
          </p>
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-6" style={{ color: "#292D20", fontWeight: 400 }}>
            More than fragrance. It&apos;s an experience.
          </h2>
          <p className="text-sm max-w-2xl mx-auto text-center mb-20 leading-relaxed" style={{ color: "#41452D", opacity: 0.8 }}>
            ÉCLAT provides an interactive mobile perfume bar where guests explore fragrances, personalize their experience, and leave with a scent that reminds them of a special occasion.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-8">
            {[
              { num: "01", title: "Discover", desc: "Guests explore a curated selection of beautiful fragrances, guided by our scent consultants." },
              { num: "02", title: "Create", desc: "Guests experiment with scent combinations and personalize their fragrance experience." },
              { num: "03", title: "Take Home", desc: "Guests leave with a memorable fragrance keepsake from the event." },
            ].map((step) => (
              <div key={step.num} className="text-center">
                <span
                  className="text-5xl font-[family-name:var(--font-serif)] block mb-4"
                  style={{ color: "#C6A76A", fontWeight: 300 }}
                >
                  {step.num}
                </span>
                <h3
                  className="text-xl font-[family-name:var(--font-serif)] mb-3"
                  style={{ color: "#292D20", fontWeight: 400 }}
                >
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "#41452D", opacity: 0.7 }}>
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#F5F0E6" }}>
        <div className="max-w-6xl mx-auto">
          <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
            Our Services
          </p>
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-16" style={{ color: "#292D20", fontWeight: 400 }}>
            For Every Occasion
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {siteConfig.services.map((service, i) => {
              const Icon = serviceIcons[i];
              return (
                <a
                  key={service.name}
                  href="#booking"
                  className="group relative overflow-hidden aspect-square flex flex-col items-center justify-center p-4 text-center no-underline transition-all duration-500"
                  style={{ border: "1px solid rgba(198,167,106,0.15)" }}
                >
                  <Image
                    src={service.image}
                    alt={service.name}
                    fill
                    className="object-cover transition-transform duration-700 group-hover:scale-110"
                    style={{ opacity: 0.5 }}
                    sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 20vw"
                  />
                  <div className="absolute inset-0" style={{ background: "rgba(245,240,230,0.35)" }} />
                  <Icon size={24} style={{ color: "#C6A76A" }} className="relative z-10 mb-3 transition-transform duration-500 group-hover:scale-110" />
                  <span className="relative z-10 text-xs tracking-[0.1em] uppercase" style={{ color: "#292D20" }}>
                    {service.name}
                  </span>
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0 transition-all duration-500 group-hover:h-1 z-10"
                    style={{ background: "#C6A76A" }}
                  />
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* Packages */}
      <section className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#FAF8F2" }}>
        <div className="max-w-5xl mx-auto">
          <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
            Packages
          </p>
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-16" style={{ color: "#292D20", fontWeight: 400 }}>
            Curated Experiences
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {siteConfig.packages.map((pkg) => (
              <div
                key={pkg.name}
                className="p-8 flex flex-col"
                style={{
                  background: pkg.featured ? "#292D20" : "#F5F0E6",
                  border: pkg.featured ? "none" : "1px solid rgba(198,167,106,0.2)",
                }}
              >
                {pkg.featured && (
                  <span className="text-[10px] tracking-[0.2em] uppercase mb-4" style={{ color: "#C6A76A" }}>
                    Most Popular
                  </span>
                )}
                <h3
                  className="text-xl font-[family-name:var(--font-serif)] mb-2"
                  style={{ color: pkg.featured ? "#FAF8F2" : "#292D20", fontWeight: 400 }}
                >
                  {pkg.name}
                </h3>
                <p className="text-xs mb-6" style={{ color: pkg.featured ? "rgba(250,248,242,0.6)" : "#B6A894" }}>
                  {pkg.tagline}
                </p>
                <ul className="flex-1 mb-8">
                  {pkg.features.map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2 py-2 text-sm"
                      style={{
                        color: pkg.featured ? "rgba(250,248,242,0.8)" : "#41452D",
                        borderBottom: `1px solid ${pkg.featured ? "rgba(198,167,106,0.15)" : "rgba(198,167,106,0.1)"}`,
                      }}
                    >
                      <span style={{ color: "#C6A76A", fontSize: "0.75rem", marginTop: "2px" }}>✦</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <a
                  href="#booking"
                  className="text-center text-xs tracking-[0.15em] uppercase no-underline py-3 transition-all duration-300"
                  style={{
                    background: pkg.featured ? "#C6A76A" : "transparent",
                    color: pkg.featured ? "#FAF8F2" : "#292D20",
                    border: pkg.featured ? "none" : "1px solid rgba(198,167,106,0.3)",
                  }}
                >
                  Request a Custom Quote
                </a>
              </div>
            ))}
          </div>
          <p className="text-xs text-center mt-8" style={{ color: "#B6A894" }}>
            All experiences can be customized according to your event, guest count, and preferences.
          </p>
        </div>
      </section>

      {/* Booking */}
      <BookingFlow />

      {/* Gallery */}
      <Gallery />

      {/* About */}
      <section className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#FAF8F2" }}>
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-xs tracking-[0.3em] uppercase mb-4" style={{ color: "#C6A76A" }}>
            About ÉCLAT
          </p>
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] mb-8" style={{ color: "#292D20", fontWeight: 400 }}>
            Every celebration deserves a signature.
          </h2>
          <p className="text-base leading-relaxed mb-6" style={{ color: "#41452D", opacity: 0.8 }}>
            At ÉCLAT, we believe the most beautiful memories are made through experiences that engage the senses. Our mobile perfume bar brings an elevated fragrance experience directly to your celebration, giving guests an opportunity to explore, personalize, and take home a scent connected to a moment worth remembering.
          </p>
          <div className="w-16 h-px mx-auto my-8" style={{ background: "#C6A76A" }} />
          <p className="text-sm italic font-[family-name:var(--font-serif)]" style={{ color: "#B6A894" }}>
            &ldquo;A scent of every event.&rdquo;
          </p>
        </div>
      </section>

      {/* FAQ */}
      <FAQ />

      {/* Service Area */}
      <section className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#292D20" }}>
        <div className="max-w-3xl mx-auto text-center">
          <MapPin size={28} style={{ color: "#C6A76A" }} className="mx-auto mb-6" />
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] mb-6" style={{ color: "#FAF8F2", fontWeight: 400 }}>
            Bringing beautiful experiences to Chicagoland.
          </h2>
          <p className="text-sm mb-8 leading-relaxed" style={{ color: "rgba(250,248,242,0.6)" }}>
            ÉCLAT serves the Chicago metropolitan area and surrounding suburbs, delivering luxury fragrance experiences directly to your venue.
          </p>
          <a
            href="#booking"
            style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              padding: "1rem 2.5rem", background: "#C6A76A", color: "#FAF8F2",
              fontSize: "0.75rem", letterSpacing: "0.15em", textTransform: "uppercase" as const,
              textDecoration: "none", fontWeight: 500,
            }}
          >
            Inquire About Your Area <ArrowRight size={14} />
          </a>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#F5F0E6" }}>
        <div className="max-w-4xl mx-auto">
          <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
            Get in Touch
          </p>
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-16" style={{ color: "#292D20", fontWeight: 400 }}>
            Let&apos;s Create Something Beautiful
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
            <div className="p-8" style={{ background: "#FAF8F2", border: "1px solid rgba(198,167,106,0.15)" }}>
              <Mail size={24} style={{ color: "#C6A76A" }} className="mx-auto mb-4" />
              <p className="text-xs tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>Email</p>
              <p className="text-sm" style={{ color: "#292D20" }}>{siteConfig.contact.email}</p>
            </div>
            <div className="p-8" style={{ background: "#FAF8F2", border: "1px solid rgba(198,167,106,0.15)" }}>
              <Phone size={24} style={{ color: "#C6A76A" }} className="mx-auto mb-4" />
              <p className="text-xs tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>Phone</p>
              <p className="text-sm" style={{ color: "#292D20" }}>{siteConfig.contact.phone}</p>
            </div>
            <div className="p-8" style={{ background: "#FAF8F2", border: "1px solid rgba(198,167,106,0.15)" }}>
              <AtSign size={24} style={{ color: "#C6A76A" }} className="mx-auto mb-4" />
              <p className="text-xs tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>Social</p>
              <p className="text-sm" style={{ color: "#292D20" }}>@eclatperfumebar</p>
            </div>
          </div>

          <div className="text-center mt-12">
            <a
              href="#booking"
              style={{
                display: "inline-flex", alignItems: "center", gap: "0.5rem",
                padding: "1rem 2.5rem", background: "#C6A76A", color: "#FAF8F2",
                fontSize: "0.75rem", letterSpacing: "0.15em", textTransform: "uppercase" as const,
                textDecoration: "none", fontWeight: 500,
              }}
            >
              Book Your Experience <ArrowRight size={14} />
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-16 px-6 md:px-10" style={{ background: "#292D20" }}>
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
            <div>
              <span className="text-2xl tracking-[0.25em] font-[family-name:var(--font-serif)] block mb-3" style={{ color: "#FAF8F2" }}>
                ÉCLAT
              </span>
              <p className="text-xs tracking-[0.15em] uppercase" style={{ color: "#C6A76A" }}>
                A scent of every event.
              </p>
            </div>
            <div>
              <h4 className="text-xs tracking-[0.2em] uppercase mb-4" style={{ color: "#C6A76A" }}>Navigation</h4>
              <div className="flex flex-col gap-3">
                {siteConfig.nav.map((item) => (
                  <a key={item.href} href={item.href} className="text-sm no-underline" style={{ color: "rgba(250,248,242,0.6)" }}>
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-xs tracking-[0.2em] uppercase mb-4" style={{ color: "#C6A76A" }}>Services</h4>
              <div className="flex flex-col gap-3">
                {siteConfig.services.slice(0, 6).map((s) => (
                  <a key={s.name} href="#services" className="text-sm no-underline" style={{ color: "rgba(250,248,242,0.6)" }}>
                    {s.name}
                  </a>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-xs tracking-[0.2em] uppercase mb-4" style={{ color: "#C6A76A" }}>Contact</h4>
              <div className="flex flex-col gap-3 text-sm" style={{ color: "rgba(250,248,242,0.6)" }}>
                <span>{siteConfig.contact.email}</span>
                <span>{siteConfig.contact.phone}</span>
                <span>{siteConfig.serviceArea}</span>
              </div>
              <div className="flex gap-4 mt-4">
                <a href={siteConfig.contact.instagram} className="no-underline" style={{ color: "#C6A76A" }} aria-label="Instagram">
                  <AtSign size={18} />
                </a>
              </div>
            </div>
          </div>

          <div
            className="pt-8 flex flex-col md:flex-row justify-between items-center gap-4"
            style={{ borderTop: "1px solid rgba(198,167,106,0.15)" }}
          >
            <p className="text-xs" style={{ color: "rgba(250,248,242,0.4)" }}>
              &copy; 2026 ÉCLAT Perfume Bar. All rights reserved.
            </p>
            <div className="flex gap-6">
              <a href="#" className="text-xs no-underline" style={{ color: "rgba(250,248,242,0.4)" }}>Privacy Policy</a>
              <a href="#" className="text-xs no-underline" style={{ color: "rgba(250,248,242,0.4)" }}>Terms & Conditions</a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
