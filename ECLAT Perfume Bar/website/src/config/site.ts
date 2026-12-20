export const siteConfig = {
  name: "ECLAT Perfume Bar",
  logo: "ÉCLAT",
  slogan: "A scent of every event.",
  description:
    "Elevate your celebrations with an interactive luxury fragrance experience. ÉCLAT brings the art of fragrance to your most memorable occasions throughout Chicagoland.",
  serviceArea: "Chicagoland and surrounding areas",
  contact: {
    email: "hello@eclatperfumebar.com",
    phone: "(312) 555-0180",
    instagram: "https://instagram.com/eclatperfumebar",
    tiktok: "https://tiktok.com/@eclatperfumebar",
  },
  nav: [
    { label: "Home", href: "#home" },
    { label: "The Experience", href: "#experience" },
    { label: "Events", href: "#events" },
    { label: "Our Services", href: "#services" },
    { label: "Gallery", href: "#gallery" },
    { label: "FAQs", href: "#faq" },
    { label: "Contact", href: "#contact" },
  ],
  eventTypes: [
    "Wedding",
    "Bridal Shower",
    "Baby Shower",
    "Birthday",
    "Corporate Event",
    "Private Party",
    "Brand Activation",
    "Other",
  ] as const,
  packages: [
    {
      name: "The Intimate Experience",
      tagline: "For smaller gatherings and private celebrations.",
      features: [
        "Up to 30 guests",
        "Curated fragrance selection",
        "Personalized scent consultations",
        "Elegant bar setup and styling",
        "Keepsake fragrance samples",
        "2-hour experience",
      ],
    },
    {
      name: "The Signature Experience",
      tagline: "For weddings, showers, and milestone celebrations.",
      features: [
        "Up to 75 guests",
        "Extended fragrance collection",
        "Personalized scent consultations",
        "Premium bar setup and styling",
        "Custom fragrance keepsakes",
        "Branded experience elements",
        "3-hour experience",
      ],
      featured: true,
    },
    {
      name: "The Grand Experience",
      tagline: "For larger celebrations, premium events, and corporate activations.",
      features: [
        "Up to 150+ guests",
        "Full luxury fragrance collection",
        "Dedicated fragrance consultants",
        "Bespoke bar design and styling",
        "Premium custom keepsakes",
        "Full branding and personalization",
        "Event coordination support",
        "4+ hour experience",
      ],
    },
  ],
  faqs: [
    {
      q: "What is a mobile perfume bar?",
      a: "A mobile perfume bar is a curated, interactive fragrance experience brought directly to your event. Guests explore a selection of beautiful fragrances, discover their preferences, and leave with a personalized scent keepsake — all within an elegantly styled bar setup.",
    },
    {
      q: "What types of events does ÉCLAT serve?",
      a: "We serve weddings, bridal showers, baby showers, birthdays, corporate events, private parties, brand activations, holiday celebrations, graduations, and other special occasions.",
    },
    {
      q: "What areas do you service?",
      a: "ÉCLAT currently serves the Chicagoland metropolitan area and surrounding suburbs. For events outside our standard service area, please reach out to discuss availability.",
    },
    {
      q: "How far in advance should I book?",
      a: "We recommend booking at least 4–6 weeks in advance to ensure availability, though we do accommodate shorter timelines when possible. Popular dates during wedding and holiday seasons tend to book quickly.",
    },
    {
      q: "How much space is needed for the perfume bar?",
      a: "Our perfume bar setup typically requires a 6×4 foot area. We work with your venue to ensure the setup fits beautifully within your event space.",
    },
    {
      q: "Can the experience be customized?",
      a: "Absolutely. Every ÉCLAT experience can be tailored to your event theme, preferences, and guest count. We offer custom styling, branding, fragrance selection, and keepsake personalization.",
    },
    {
      q: "How many guests can participate?",
      a: "Our experiences accommodate events ranging from intimate gatherings of 10 to large celebrations of 150+ guests. We scale our setup and staffing to match your event.",
    },
    {
      q: "Do you offer corporate and branded experiences?",
      a: "Yes. We work with brands and companies to create custom fragrance experiences for corporate events, product launches, activations, and team-building occasions.",
    },
    {
      q: "How do I request a booking?",
      a: "You can submit a booking inquiry through our website. Select your event type, preferred date, and details, and our team will follow up to confirm availability and discuss your vision.",
    },
    {
      q: "Is a deposit required?",
      a: "A deposit is typically required to secure your date. Specific deposit amounts and payment terms will be discussed during your consultation.",
    },
  ],
  services: [
    { name: "Weddings", image: "/images/services/weddings.png" },
    { name: "Bridal Showers", image: "/images/services/bridal-showers.png" },
    { name: "Baby Showers", image: "/images/services/baby-showers.png" },
    { name: "Birthdays", image: "/images/services/birthdays.png" },
    { name: "Corporate Events", image: "/images/services/corporate.png" },
    { name: "Private Parties", image: "/images/services/private-parties.png" },
    { name: "Brand Activations", image: "/images/services/brand-activations.png" },
    { name: "Holiday Celebrations", image: "/images/services/holiday.png" },
    { name: "Graduations", image: "/images/services/graduations.png" },
    { name: "Special Occasions", image: "/images/services/special-occasions.png" },
  ],
};
