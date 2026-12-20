import Link from 'next/link'
import Image from 'next/image'
import { site } from '@/site.config'

function Stars() {
  return (
    <div className="flex gap-1">
      {[...Array(5)].map((_, i) => (
        <svg key={i} className="w-5 h-5 text-volt-500" fill="currentColor" viewBox="0 0 20 20">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  )
}

export default function Home() {
  return (
    <>
      {/* Hero with real background image */}
      <section className="relative min-h-screen flex items-center">
        <div className="absolute inset-0">
          <img src={site.heroImage} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-navy-950/80" />
        </div>
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at bottom right, rgba(234,179,8,0.12), transparent 60%)' }} />
        <div className="relative z-10 max-w-7xl mx-auto px-6 pt-40 pb-24 w-full">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <div className="flex items-center gap-3 mb-6">
                <img src={site.logo} alt="McKee Electrical" className="w-12 h-12 rounded-sm object-contain bg-white/10 p-1" />
                <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">{site.license}</span>
              </div>
              <h1 className="text-5xl md:text-6xl lg:text-7xl font-extrabold leading-[1.05] tracking-tight text-white mb-6">
                We Install EV Chargers <span className="text-volt-500">Across the IE</span>
              </h1>
              <p className="text-lg md:text-xl text-navy-200 max-w-xl mb-4">
                Tesla, ChargePoint, JuiceBox — whatever unit you bought, we run the circuit, pull the Riverside County permit, and make sure your panel can handle it.
              </p>
              <p className="text-base text-navy-300 max-w-xl mb-10">
                Also: generators, panel upgrades, commercial hookups, and 24/7 emergency calls. Serving the entire Inland Empire since 2001.
              </p>
              <div className="flex flex-wrap gap-4 mb-12">
                <a href={site.phoneHref} className="bg-volt-500 hover:bg-volt-600 text-navy-950 font-bold tracking-wider px-8 py-4 text-lg transition-colors rounded-sm">
                  Call {site.phone}
                </a>
                <Link href="/contact" className="border-2 border-white/20 text-white hover:border-volt-500 hover:text-volt-500 font-bold tracking-wider px-8 py-4 text-lg transition-colors rounded-sm backdrop-blur-sm">
                  Get a Free Quote
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                {site.stats.map(stat => (
                  <div key={stat.label}>
                    <p className="text-3xl font-extrabold text-white tracking-tight">{stat.value}</p>
                    <p className="text-xs tracking-wider uppercase text-navy-400 mt-1">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Quote form */}
            <div className="bg-navy-900/90 backdrop-blur-md border border-navy-700/50 p-8 rounded-sm shadow-2xl shadow-black/40">
              <h2 className="text-xl font-bold text-white mb-1">Get a Free Estimate</h2>
              <p className="text-sm text-navy-400 mb-6">Jared calls back within a few hours — not days.</p>
              <div className="space-y-4">
                <input type="text" placeholder="Your Name" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
                <input type="tel" placeholder="Phone Number" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
                <input type="email" placeholder="Email (optional)" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
                <select className="w-full bg-navy-800/80 border border-navy-700 text-navy-400 px-4 py-3 text-sm focus:outline-none focus:border-volt-500 rounded-sm">
                  <option>What do you need?</option>
                  {site.services.map(s => <option key={s.slug}>{s.title}</option>)}
                </select>
                <textarea placeholder="Tell us about the job..." rows={3} className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm resize-none" />
                <button className="w-full bg-volt-500 hover:bg-volt-600 text-navy-950 font-bold tracking-wider py-4 text-sm transition-colors rounded-sm">
                  Send It Over
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Brands Bar — scrolling marquee */}
      <section className="bg-navy-900 py-5 border-y border-navy-800 overflow-hidden">
        <div className="flex animate-marquee whitespace-nowrap">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-10 shrink-0 pr-10">
              {site.brands.map(b => (
                <span key={b} className="text-xs tracking-[0.2em] uppercase text-navy-300 font-semibold">{b}</span>
              ))}
            </div>
          ))}
        </div>
        <style>{`
          @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-33.333%); } }
          .animate-marquee { animation: marquee 20s linear infinite; }
        `}</style>
      </section>

      {/* Bento Services Grid — with real McKee photos */}
      <section className="bg-navy-950 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-12 bg-volt-500" />
            <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">What We Do</span>
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-4">
            Five Things, Done Right
          </h2>
          <p className="text-navy-400 text-lg mb-12 max-w-2xl">
            We don&apos;t do plumbing, we don&apos;t do HVAC — just electrical, and we&apos;ve been at it for 25 years.
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {site.services.map(service => (
              <Link key={service.slug} href={`/services#${service.slug}`}
                className="group relative overflow-hidden rounded-sm border border-navy-800 hover:border-volt-500/40 transition-colors min-h-[320px] flex flex-col justify-end">
                <img src={service.image} alt={service.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/70 to-transparent" />
                <div className="relative p-6">
                  <h3 className="text-xl font-bold text-white mb-2">{service.title}</h3>
                  <p className="text-sm text-navy-200 leading-relaxed line-clamp-3">{service.description}</p>
                  <span className="inline-block mt-4 text-volt-500 text-sm font-semibold tracking-wider group-hover:translate-x-1 transition-transform">
                    Learn More &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-navy-900 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-12 bg-volt-500" />
            <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">Our Process</span>
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-4">
            How It Works
          </h2>
          <p className="text-navy-400 text-lg mb-16 max-w-2xl">
            No runaround. Call, we come look, we do the work, city inspects it, you&apos;re done.
          </p>
          <div className="grid md:grid-cols-3 gap-8">
            {site.process.map(p => (
              <div key={p.step} className="relative">
                <div className="text-8xl font-extrabold text-navy-800 absolute -top-2 -left-2 select-none">{p.step}</div>
                <div className="relative pt-16 pl-2">
                  <h3 className="text-xl font-bold text-white mb-3">{p.title}</h3>
                  <p className="text-navy-300 leading-relaxed">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why McKee */}
      <section className="bg-navy-950 py-24">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-2 gap-16 items-start">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-px w-12 bg-volt-500" />
              <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">Why McKee</span>
            </div>
            <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white leading-[1.1] mb-6">
              Jared Answers the Phone
            </h2>
            <p className="text-navy-300 text-lg leading-relaxed mb-6">
              Not a receptionist. Not a call center in another state. The guy who owns the company and does the work picks up when you call. That&apos;s how we&apos;ve run it for 25 years and we&apos;re not changing.
            </p>
            <p className="text-navy-400 leading-relaxed">
              We give you a flat price before we start. If the job takes longer, that&apos;s on us. We pull the permit, schedule the inspection, and clean up when we leave.
            </p>
          </div>
          <div className="space-y-6">
            {[
              { title: 'Flat price, in writing, before we start', desc: 'No hourly billing surprises. The number we quote is the number you pay.' },
              { title: 'We pull the permit', desc: 'Riverside County, city of Corona, Temecula — wherever the job is, we handle the permit and the inspection.' },
              { title: 'SCE rebate guidance', desc: 'Southern California Edison offers rebates on EV chargers and panel upgrades. We help you figure out what you qualify for.' },
              { title: '5.0 Google rating', desc: 'Not 4.8. Not 4.9. Five stars, every review. Read them yourself.' },
            ].map(item => (
              <div key={item.title} className="border-l-2 border-volt-500 pl-6">
                <h3 className="text-white font-bold mb-1">{item.title}</h3>
                <p className="text-sm text-navy-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-navy-900 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-12 bg-volt-500" />
            <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">Reviews</span>
          </div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-12">
            What People Say
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            {site.testimonials.map((t, i) => (
              <div key={i} className="bg-navy-800/50 border border-navy-700 p-8 rounded-sm">
                <Stars />
                <blockquote className="text-white leading-relaxed mt-4 mb-6">
                  &ldquo;{t.text}&rdquo;
                </blockquote>
                <p className="text-volt-500 font-bold text-sm">{t.author}</p>
                <p className="text-navy-500 text-xs tracking-wider uppercase mt-1">{t.location}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery — real McKee work photos */}
      <section className="bg-navy-950 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-2">Recent Work</h2>
          <div className="h-1 w-16 bg-volt-500 mb-12" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {site.gallery.slice(0, 6).map((project, i) => (
              <div key={i} className="group relative aspect-square overflow-hidden rounded-sm">
                <img src={project.image} alt={project.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                <div className="absolute inset-0 bg-navy-950/40 group-hover:bg-navy-950/20 transition-colors" />
                <div className="absolute bottom-4 left-4 z-10">
                  <span className="bg-volt-500 text-navy-950 text-xs font-bold tracking-widest uppercase px-3 py-1 rounded-sm">{project.type}</span>
                  <p className="text-white text-sm font-semibold mt-2">{project.title}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="text-center mt-8">
            <Link href="/gallery" className="text-volt-500 font-semibold tracking-wider hover:text-volt-400 transition-colors">
              View All Projects &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* Client Portal CTA */}
      <section className="bg-navy-900 py-16 border-y border-navy-800">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-white mb-2">Existing Customer?</h2>
            <p className="text-navy-300">Log in to view your project status, invoices, and schedule service.</p>
          </div>
          <Link href="/portal" className="shrink-0 border-2 border-volt-500 text-volt-500 hover:bg-volt-500 hover:text-navy-950 font-bold tracking-wider px-8 py-4 text-sm transition-colors rounded-sm">
            Client Portal &rarr;
          </Link>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-navy-950 py-24">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-4">
            Need an Electrician?
          </h2>
          <p className="text-navy-300 text-lg mb-8">
            Call or text Jared. Free estimates, flat pricing, Riverside County permits included.
          </p>
          <p className="text-4xl font-bold text-volt-500 mb-8">
            <a href={site.phoneHref} className="hover:text-volt-400 transition-colors">{site.phone}</a>
          </p>
          <Link href="/contact" className="inline-block bg-volt-500 hover:bg-volt-600 text-navy-950 font-bold tracking-wider px-10 py-4 text-lg transition-colors rounded-sm">
            Get a Free Quote
          </Link>
        </div>
      </section>
    </>
  )
}
