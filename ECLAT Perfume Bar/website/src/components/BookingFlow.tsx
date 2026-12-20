"use client";
import { useState } from "react";
import { siteConfig } from "@/config/site";
import { ChevronLeft, ChevronRight, Check, Calendar } from "lucide-react";

type BookingData = {
  eventType: string;
  date: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  venue: string;
  city: string;
  guestCount: string;
  startTime: string;
  duration: string;
  details: string;
  package: string;
};

const initial: BookingData = {
  eventType: "", date: "", firstName: "", lastName: "",
  email: "", phone: "", venue: "", city: "", guestCount: "",
  startTime: "", duration: "", details: "", package: "",
};

const steps = ["Event Type", "Date", "Details", "Experience", "Review"];

function StepDots({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-3 mb-10">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-3">
          <div className="flex flex-col items-center gap-1">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-all duration-300"
              style={{
                background: i <= current ? "#C6A76A" : "transparent",
                color: i <= current ? "#FAF8F2" : "#B6A894",
                border: `1px solid ${i <= current ? "#C6A76A" : "#B6A894"}`,
              }}
            >
              {i < current ? <Check size={14} /> : i + 1}
            </div>
            <span className="text-[10px] tracking-[0.1em] uppercase hidden md:block" style={{ color: i <= current ? "#292D20" : "#B6A894" }}>
              {s}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div className="w-8 h-px hidden md:block" style={{ background: i < current ? "#C6A76A" : "#B6A894" }} />
          )}
        </div>
      ))}
    </div>
  );
}

function MiniCalendar({ selected, onSelect }: { selected: string; onSelect: (d: string) => void }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const startDay = month.getDay();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const prevMonth = () => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  const nextMonth = () => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));

  const monthStr = month.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="max-w-sm mx-auto">
      <div className="flex items-center justify-between mb-6">
        <button onClick={prevMonth} className="p-2 bg-transparent border-none cursor-pointer">
          <ChevronLeft size={18} color="#C6A76A" />
        </button>
        <span className="text-sm tracking-[0.15em] uppercase" style={{ color: "#292D20" }}>
          {monthStr}
        </span>
        <button onClick={nextMonth} className="p-2 bg-transparent border-none cursor-pointer">
          <ChevronRight size={18} color="#C6A76A" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center mb-2">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <div key={d} className="text-[10px] tracking-[0.1em] uppercase py-2" style={{ color: "#B6A894" }}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startDay }).map((_, i) => <div key={`e-${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dateStr = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const dateObj = new Date(month.getFullYear(), month.getMonth(), day);
          const isPast = dateObj < today;
          const isSelected = selected === dateStr;

          return (
            <button
              key={day}
              disabled={isPast}
              onClick={() => onSelect(dateStr)}
              className="aspect-square flex items-center justify-center text-sm rounded-full transition-all duration-200 border-none cursor-pointer"
              style={{
                background: isSelected ? "#C6A76A" : "transparent",
                color: isSelected ? "#FAF8F2" : isPast ? "#B6A894" : "#292D20",
                opacity: isPast ? 0.4 : 1,
                cursor: isPast ? "not-allowed" : "pointer",
              }}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.875rem 1rem",
  background: "transparent",
  border: "1px solid rgba(198,167,106,0.3)",
  color: "#292D20",
  fontSize: "0.875rem",
  outline: "none",
  transition: "border-color 0.3s",
};

export default function BookingFlow() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<BookingData>(initial);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (key: keyof BookingData, val: string) => {
    setData((d) => ({ ...d, [key]: val }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const validateStep = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 0 && !data.eventType) e.eventType = "Please select an event type";
    if (step === 1 && !data.date) e.date = "Please select a date";
    if (step === 2) {
      if (!data.firstName) e.firstName = "Required";
      if (!data.lastName) e.lastName = "Required";
      if (!data.email) e.email = "Required";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) e.email = "Invalid email";
      if (!data.phone) e.phone = "Required";
      if (!data.guestCount) e.guestCount = "Required";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => { if (validateStep()) setStep((s) => Math.min(s + 1, 4)); };
  const prev = () => setStep((s) => Math.max(s - 1, 0));
  const submit = () => {
    console.log("Booking submission:", data);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <section id="booking" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#F5F0E6" }}>
        <div className="max-w-2xl mx-auto text-center">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-8" style={{ border: "2px solid #C6A76A" }}>
            <Check size={32} color="#C6A76A" />
          </div>
          <h2 className="text-3xl md:text-4xl font-[family-name:var(--font-serif)] mb-4" style={{ color: "#292D20", fontWeight: 400 }}>
            Thank You
          </h2>
          <p className="text-sm mb-8" style={{ color: "#41452D", opacity: 0.8 }}>
            Your booking request has been submitted. The ÉCLAT team will follow up within 24–48 hours to confirm availability and discuss your event.
          </p>
          <div className="text-left p-8" style={{ background: "rgba(250,248,242,0.8)", border: "1px solid rgba(198,167,106,0.2)" }}>
            <h3 className="text-xs tracking-[0.2em] uppercase mb-6" style={{ color: "#C6A76A" }}>Booking Summary</h3>
            {[
              ["Event Type", data.eventType],
              ["Date", data.date],
              ["Name", `${data.firstName} ${data.lastName}`],
              ["Email", data.email],
              ["Phone", data.phone],
              ["Guests", data.guestCount],
              ["Package", data.package || "To be discussed"],
            ].map(([label, val]) => (
              <div key={label} className="flex justify-between py-2" style={{ borderBottom: "1px solid rgba(198,167,106,0.1)" }}>
                <span className="text-xs uppercase tracking-[0.1em]" style={{ color: "#B6A894" }}>{label}</span>
                <span className="text-sm" style={{ color: "#292D20" }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="booking" className="py-24 md:py-32 px-6 md:px-10" style={{ background: "#F5F0E6" }}>
      <div className="max-w-2xl mx-auto">
        <p className="text-xs tracking-[0.3em] uppercase text-center mb-4" style={{ color: "#C6A76A" }}>
          <Calendar size={14} className="inline mr-2" style={{ verticalAlign: "-2px" }} />
          Reserve Your Date
        </p>
        <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-serif)] text-center mb-12" style={{ color: "#292D20", fontWeight: 400 }}>
          Book Your Experience
        </h2>

        <StepDots current={step} />

        {/* Step 0: Event Type */}
        {step === 0 && (
          <div>
            <h3 className="text-lg font-[family-name:var(--font-serif)] mb-6" style={{ color: "#292D20" }}>
              What type of event are you planning?
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {siteConfig.eventTypes.map((type) => (
                <button
                  key={type}
                  onClick={() => set("eventType", type)}
                  className="p-4 text-sm text-left border-none cursor-pointer transition-all duration-300"
                  style={{
                    background: data.eventType === type ? "#C6A76A" : "rgba(250,248,242,0.8)",
                    color: data.eventType === type ? "#FAF8F2" : "#292D20",
                    border: `1px solid ${data.eventType === type ? "#C6A76A" : "rgba(198,167,106,0.2)"}`,
                  }}
                >
                  {type}
                </button>
              ))}
            </div>
            {errors.eventType && <p className="text-xs mt-3" style={{ color: "#a44" }}>{errors.eventType}</p>}
          </div>
        )}

        {/* Step 1: Date */}
        {step === 1 && (
          <div>
            <h3 className="text-lg font-[family-name:var(--font-serif)] mb-6" style={{ color: "#292D20" }}>
              Select your preferred event date
            </h3>
            <MiniCalendar selected={data.date} onSelect={(d) => set("date", d)} />
            {errors.date && <p className="text-xs mt-3 text-center" style={{ color: "#a44" }}>{errors.date}</p>}
          </div>
        )}

        {/* Step 2: Details */}
        {step === 2 && (
          <div>
            <h3 className="text-lg font-[family-name:var(--font-serif)] mb-6" style={{ color: "#292D20" }}>
              Tell us about your event
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: "firstName" as const, label: "First Name", type: "text" },
                { key: "lastName" as const, label: "Last Name", type: "text" },
                { key: "email" as const, label: "Email", type: "email" },
                { key: "phone" as const, label: "Phone", type: "tel" },
                { key: "venue" as const, label: "Venue / Location", type: "text" },
                { key: "city" as const, label: "City", type: "text" },
                { key: "guestCount" as const, label: "Estimated Guest Count", type: "number" },
                { key: "startTime" as const, label: "Preferred Start Time", type: "time" },
              ].map(({ key, label, type }) => (
                <div key={key}>
                  <label className="block text-[10px] tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>{label}</label>
                  <input
                    type={type}
                    value={data[key]}
                    onChange={(e) => set(key, e.target.value)}
                    style={inputStyle}
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#C6A76A"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(198,167,106,0.3)"; }}
                  />
                  {errors[key] && <p className="text-xs mt-1" style={{ color: "#a44" }}>{errors[key]}</p>}
                </div>
              ))}
            </div>
            <div className="mt-4">
              <label className="block text-[10px] tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>Duration</label>
              <select
                value={data.duration}
                onChange={(e) => set("duration", e.target.value)}
                style={{ ...inputStyle, cursor: "pointer" }}
              >
                <option value="">Select duration</option>
                <option value="2">2 hours</option>
                <option value="3">3 hours</option>
                <option value="4">4 hours</option>
                <option value="5+">5+ hours</option>
              </select>
            </div>
            <div className="mt-4">
              <label className="block text-[10px] tracking-[0.15em] uppercase mb-2" style={{ color: "#B6A894" }}>Additional Details</label>
              <textarea
                value={data.details}
                onChange={(e) => set("details", e.target.value)}
                rows={3}
                style={inputStyle}
                onFocus={(e) => { e.currentTarget.style.borderColor = "#C6A76A"; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(198,167,106,0.3)"; }}
              />
            </div>
          </div>
        )}

        {/* Step 3: Package */}
        {step === 3 && (
          <div>
            <h3 className="text-lg font-[family-name:var(--font-serif)] mb-6" style={{ color: "#292D20" }}>
              Select your preferred experience
            </h3>
            <div className="flex flex-col gap-4">
              {siteConfig.packages.map((pkg) => (
                <button
                  key={pkg.name}
                  onClick={() => set("package", pkg.name)}
                  className="p-6 text-left border-none cursor-pointer transition-all duration-300"
                  style={{
                    background: data.package === pkg.name ? "rgba(198,167,106,0.1)" : "rgba(250,248,242,0.8)",
                    border: `1px solid ${data.package === pkg.name ? "#C6A76A" : "rgba(198,167,106,0.2)"}`,
                  }}
                >
                  <span className="block text-base font-[family-name:var(--font-serif)]" style={{ color: "#292D20" }}>{pkg.name}</span>
                  <span className="block text-xs mt-1" style={{ color: "#B6A894" }}>{pkg.tagline}</span>
                </button>
              ))}
              <button
                onClick={() => set("package", "Custom Experience")}
                className="p-6 text-left border-none cursor-pointer transition-all duration-300"
                style={{
                  background: data.package === "Custom Experience" ? "rgba(198,167,106,0.1)" : "rgba(250,248,242,0.8)",
                  border: `1px solid ${data.package === "Custom Experience" ? "#C6A76A" : "rgba(198,167,106,0.2)"}`,
                }}
              >
                <span className="block text-base font-[family-name:var(--font-serif)]" style={{ color: "#292D20" }}>Custom Experience</span>
                <span className="block text-xs mt-1" style={{ color: "#B6A894" }}>Let us create something unique for your event.</span>
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {step === 4 && (
          <div>
            <h3 className="text-lg font-[family-name:var(--font-serif)] mb-6" style={{ color: "#292D20" }}>
              Review your booking request
            </h3>
            <div className="p-6" style={{ background: "rgba(250,248,242,0.8)", border: "1px solid rgba(198,167,106,0.2)" }}>
              {[
                ["Event Type", data.eventType],
                ["Date", data.date],
                ["Name", `${data.firstName} ${data.lastName}`],
                ["Email", data.email],
                ["Phone", data.phone],
                ["Venue", data.venue || "—"],
                ["City", data.city || "—"],
                ["Guests", data.guestCount],
                ["Start Time", data.startTime || "—"],
                ["Duration", data.duration ? `${data.duration} hours` : "—"],
                ["Experience", data.package || "To be discussed"],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between py-3" style={{ borderBottom: "1px solid rgba(198,167,106,0.1)" }}>
                  <span className="text-xs uppercase tracking-[0.1em]" style={{ color: "#B6A894" }}>{label}</span>
                  <span className="text-sm" style={{ color: "#292D20" }}>{val}</span>
                </div>
              ))}
              {data.details && (
                <div className="pt-4">
                  <span className="text-xs uppercase tracking-[0.1em] block mb-2" style={{ color: "#B6A894" }}>Additional Details</span>
                  <p className="text-sm" style={{ color: "#292D20" }}>{data.details}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-10">
          {step > 0 ? (
            <button
              onClick={prev}
              className="text-xs tracking-[0.15em] uppercase bg-transparent cursor-pointer flex items-center gap-2"
              style={{ color: "#41452D", border: "1px solid rgba(198,167,106,0.3)", padding: "0.75rem 1.5rem" }}
            >
              <ChevronLeft size={14} /> Back
            </button>
          ) : <div />}
          {step < 4 ? (
            <button
              onClick={next}
              className="text-xs tracking-[0.15em] uppercase cursor-pointer flex items-center gap-2 border-none"
              style={{ background: "#C6A76A", color: "#FAF8F2", padding: "0.75rem 1.5rem" }}
            >
              Continue <ChevronRight size={14} />
            </button>
          ) : (
            <button
              onClick={submit}
              className="text-xs tracking-[0.15em] uppercase cursor-pointer flex items-center gap-2 border-none"
              style={{ background: "#C6A76A", color: "#FAF8F2", padding: "0.75rem 1.5rem" }}
            >
              Submit Booking Request
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
