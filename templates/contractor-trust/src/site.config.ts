export const site = {
  // Agentix lead platform: paste the campaign's form key (platform → Campaigns) to send leads to the dashboard.
  leadForm: { endpoint: 'https://app.agentixwebsolutions.com/api/public/leads', key: '' },
  name: 'Heritage Home Roofing',
  tagline: "Atlanta's Highest-Rated Roofing Contractor",
  phone: '(404) 555-0236',
  phoneHref: 'tel:+14045550236',
  email: 'info@heritagehomeroofing.com',
  address: '2150 Peachtree Rd NW, Suite 310, Atlanta, GA 30309',
  hours: 'Mon–Fri 7am–6pm, Sat 8am–1pm',
  license: 'GA License #RBC-041592',

  serviceAreas: [
    'Atlanta', 'Buckhead', 'Decatur', 'Marietta',
    'Roswell', 'Sandy Springs', 'Alpharetta', 'Dunwoody',
    'Kennesaw', 'Smyrna', 'Brookhaven', 'Johns Creek',
  ],

  stats: [
    { label: 'Serving Atlanta Since', value: '2008' },
    { label: 'Roofs Completed', value: '1,800+' },
    { label: 'Google Rating', value: '4.9' },
    { label: 'Google Reviews', value: '380+' },
  ],

  services: [
    {
      title: 'Roof Replacement',
      slug: 'replacement',
      description: 'When your roof has reached the end of its life, our team handles everything from tear-off to final cleanup. We use premium GAF and CertainTeed materials backed by manufacturer warranties, so your new roof is built to last for decades.',
      image: 'https://images.unsplash.com/photo-1632759145351-1d592919f522?w=700&q=80',
      features: ['Complete tear-off & disposal', 'GAF & CertainTeed shingles', 'Ice & water shield underlayment', 'Proper attic ventilation', 'Lifetime workmanship warranty'],
    },
    {
      title: 'Roof Repair',
      slug: 'repair',
      description: 'Leaks, missing shingles, or sagging spots do not fix themselves. We diagnose the root cause and make lasting repairs the first time, saving you from recurring service calls and escalating damage.',
      image: 'https://images.unsplash.com/photo-1558618666-fcd25c85f82e?w=700&q=80',
      features: ['Leak detection & sealing', 'Shingle & flashing repair', 'Emergency tarping', 'Detailed photo reports', 'Insurance documentation'],
    },
    {
      title: 'Storm & Hail Damage',
      slug: 'storm-damage',
      description: 'Atlanta weather can be brutal on roofs. After a storm, we provide free damage assessments and handle the entire insurance claim process so you can focus on your family instead of paperwork.',
      image: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=700&q=80',
      features: ['Free storm damage inspection', 'Insurance claim assistance', 'Emergency board-up & tarp', 'Hail damage documentation', 'Full restoration service'],
    },
    {
      title: 'Gutter Systems',
      slug: 'gutters',
      description: 'Gutters protect your foundation, landscaping, and siding from water damage. We install seamless aluminum gutter systems and leaf guards that keep water flowing where it should.',
      image: 'https://images.unsplash.com/photo-1585544314038-a0d3769d0193?w=700&q=80',
      features: ['Seamless aluminum gutters', 'Leaf guard installation', 'Downspout routing', 'Gutter cleaning & repair'],
    },
    {
      title: 'Roof Inspections',
      slug: 'inspections',
      description: 'Catching small problems early prevents expensive repairs later. Our detailed inspections cover every inch of your roof and provide a clear report with photos, so you know exactly where things stand.',
      image: 'https://images.unsplash.com/photo-1628624747186-a941c476b7ef?w=700&q=80',
      features: ['21-point inspection checklist', 'Drone aerial imaging', 'Moisture detection', 'Real estate inspections', 'Annual maintenance plans'],
    },
  ],

  testimonials: [
    {
      text: 'Heritage Home replaced our 25-year-old roof in two days. The crew was respectful, cleaned up every nail, and the new roof looks fantastic. They handled our insurance claim start to finish and we barely had to lift a finger.',
      author: 'Jennifer & Mark T.',
      location: 'Buckhead, GA',
      rating: 5,
    },
    {
      text: 'After a bad hailstorm we called three companies. Heritage was the only one that showed up on time, gave us an honest assessment, and did not pressure us into anything. They earned our trust and our business.',
      author: 'Carlos R.',
      location: 'Decatur, GA',
      rating: 5,
    },
    {
      text: 'We had a persistent leak that two other roofers could not find. Heritage diagnosed it on the first visit and fixed it permanently. Fair price, great communication, and no surprises on the invoice. Highly recommend.',
      author: 'Diane W.',
      location: 'Marietta, GA',
      rating: 5,
    },
    {
      text: 'From the initial inspection to the final walkthrough, every step was professional. They even spotted rotted fascia during tear-off and replaced it at no extra charge. That kind of integrity is rare.',
      author: 'Robert S.',
      location: 'Roswell, GA',
      rating: 5,
    },
    {
      text: 'I was nervous about spending this much on a roof, but Heritage made the financing easy and the whole process stress-free. The crew showed up early every morning and finished ahead of schedule. Our neighbors have already asked for their number.',
      author: 'Angela M.',
      location: 'Sandy Springs, GA',
      rating: 5,
    },
    {
      text: 'Best contractor experience we have ever had, period. Clear communication, quality materials, spotless cleanup. They even followed up a month later to make sure everything was holding up. Five stars is not enough.',
      author: 'David & Lisa K.',
      location: 'Alpharetta, GA',
      rating: 5,
    },
  ],

  social: {
    google: '#',
  },
}
