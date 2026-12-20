"use client";
import { useState } from "react";
import Image from "next/image";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

const images = [
  { src: "/images/events/wedding.jpg", alt: "Elegant outdoor wedding ceremony", category: "Wedding" },
  { src: "/images/events/corporate.jpg", alt: "Corporate gala event", category: "Corporate" },
  { src: "/images/events/private-event.jpg", alt: "Luxury private celebration", category: "Private" },
  { src: "/images/events/wedding.jpg", alt: "Bridal shower floral setup", category: "Bridal" },
  { src: "/images/events/corporate.jpg", alt: "Brand activation event", category: "Brand" },
  { src: "/images/events/private-event.jpg", alt: "Birthday celebration", category: "Birthday" },
];

export default function Gallery() {
  const [lightbox, setLightbox] = useState<number | null>(null);

  const openNext = () => setLightbox((i) => (i !== null ? (i + 1) % images.length : 0));
  const openPrev = () => setLightbox((i) => (i !== null ? (i - 1 + images.length) % images.length : 0));

  return (
    <section id="gallery" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#F5F0E6" }}>
      <div className="max-w-6xl mx-auto">
        <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
          Portfolio
        </p>
        <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-16" style={{ color: "#292D20", fontWeight: 400 }}>
          Moments We&apos;ve Created
        </h2>

        <div className="columns-1 md:columns-2 lg:columns-3 gap-4">
          {images.map((img, i) => (
            <div
              key={i}
              className="mb-4 break-inside-avoid cursor-pointer group overflow-hidden"
              onClick={() => setLightbox(i)}
            >
              <div className="relative overflow-hidden">
                <Image
                  src={img.src}
                  alt={img.alt}
                  width={600}
                  height={i % 3 === 0 ? 800 : i % 3 === 1 ? 500 : 650}
                  className="w-full h-auto object-cover transition-transform duration-700"
                  style={{ transform: "scale(1)" }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.05)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
                />
                <div
                  className="absolute inset-0 flex items-end p-6 opacity-0 transition-opacity duration-500"
                  style={{ background: "linear-gradient(transparent 50%, rgba(41,45,32,0.6))" }}
                  onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.opacity = "0"; }}
                >
                  <span className="text-xs tracking-[0.15em] uppercase" style={{ color: "#FAF8F2" }}>
                    {img.category}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lightbox */}
      {lightbox !== null && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center p-4"
          style={{ background: "rgba(41,45,32,0.95)" }}
          onClick={() => setLightbox(null)}
        >
          <button
            className="absolute top-6 right-6 bg-transparent border-none cursor-pointer"
            onClick={() => setLightbox(null)}
          >
            <X size={28} color="#FAF8F2" />
          </button>
          <button
            className="absolute left-4 md:left-8 bg-transparent border-none cursor-pointer"
            onClick={(e) => { e.stopPropagation(); openPrev(); }}
          >
            <ChevronLeft size={32} color="#FAF8F2" />
          </button>
          <Image
            src={images[lightbox].src}
            alt={images[lightbox].alt}
            width={1200}
            height={800}
            className="max-w-full max-h-[85vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="absolute right-4 md:right-8 bg-transparent border-none cursor-pointer"
            onClick={(e) => { e.stopPropagation(); openNext(); }}
          >
            <ChevronRight size={32} color="#FAF8F2" />
          </button>
        </div>
      )}
    </section>
  );
}
