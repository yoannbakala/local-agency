import { site } from '@/site.config'

export default function About() {
  return (
    <>
      <section className="bg-navy-950 pt-40 pb-24">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-12 bg-volt-500" />
            <span className="text-sm tracking-[0.2em] uppercase text-volt-500 font-semibold">About Us</span>
          </div>
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-white mb-6">
            Owner-Operated Since 2001
          </h1>
          <div className="grid lg:grid-cols-2 gap-12">
            <div className="space-y-6 text-navy-300 text-lg leading-relaxed">
              <p>
                I started McKee Electrical with a work van and a C-10 license. Twenty-five years later I still answer my own phone, still show up to jobs, and still won&apos;t send someone to your house that I wouldn&apos;t send to my mother&apos;s.
              </p>
              <p>
                We do a lot of EV charger installs now — that&apos;s the biggest part of the business — but we also wire generators, upgrade panels, hook up commercial equipment, and take emergency calls. If it runs on electricity and it&apos;s in the Inland Empire, we handle it.
              </p>
              <p>
                We carry California contractor&apos;s license {site.license}, full liability and workers&apos; comp on every job, and a 5.0 rating on Google that we plan to keep. Every electrician on our crew is licensed. We don&apos;t send apprentices unsupervised.
              </p>
              <p className="text-navy-400 text-base">
                — Jared McKee, Owner
              </p>
            </div>
            <div className="space-y-8">
              {site.stats.map(stat => (
                <div key={stat.label} className="flex items-baseline gap-4 border-b border-navy-800 pb-6">
                  <span className="text-5xl font-extrabold text-volt-500 tracking-tight">{stat.value}</span>
                  <span className="text-lg text-navy-300">{stat.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-navy-900 py-24">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-3xl font-extrabold text-white mb-12">How We Run Things</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { title: 'Flat Pricing', desc: 'You get a number in writing before we touch anything. If the job takes longer than we estimated, that cost is on us. No hourly billing, no surprise invoices.' },
              { title: 'We Handle the Permit', desc: 'Riverside County, Corona, Temecula — wherever your job is, we pull the permit, schedule the inspection, and deal with the city. You don\'t chase paperwork.' },
              { title: 'Clean When We Leave', desc: 'Drop cloths, shoe covers in finished rooms, and we vacuum up after ourselves. Your house should look better when we leave, not worse.' },
            ].map(item => (
              <div key={item.title} className="bg-navy-800 border border-navy-700 p-8 rounded-sm">
                <h3 className="text-xl font-bold text-white mb-3">{item.title}</h3>
                <p className="text-navy-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
