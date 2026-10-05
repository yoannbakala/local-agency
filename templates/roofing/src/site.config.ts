export const site = {
  // Agentix lead platform: paste the campaign's form key (platform → Campaigns) to send leads to the dashboard.
  leadForm: { endpoint: 'https://app.agentixwebsolutions.com/api/public/leads', key: '' },
  name: 'Summit Heating & Cooling',
  tagline: 'Reliable HVAC Service in Naperville & the Western Suburbs',
  phone: '(630) 448-9173',
  phoneHref: 'tel:+16304489173',
  email: 'info@summithvac.com',
  address: '1247 W Ogden Ave, Naperville, IL 60563',
  hours: 'Mon–Sat 7 AM – 7 PM • 24/7 Emergency',
  serviceAreas: [
    'Naperville', 'Aurora', 'Wheaton', 'Glen Ellyn',
    'Lisle', 'Downers Grove', 'Bolingbrook', 'Plainfield',
    'Oswego', 'Warrenville', 'Winfield', 'West Chicago',
  ],
  services: [
    {
      title: 'AC Repair & Installation',
      slug: 'ac',
      short: 'Fast, reliable air conditioning repair and brand-new installations to keep your home cool all summer.',
      description: 'When your AC goes down in July, you need it fixed today — not next week. Our certified technicians diagnose the real problem, explain your options, and get your system running right. If it\'s time for a replacement, we size and install high-efficiency units that cut your energy bills and actually keep every room comfortable.',
      features: ['Same-day emergency repair', 'Central AC installation', 'Ductless mini-split systems', 'Refrigerant recharge & leak repair', 'Thermostat upgrade & smart home integration', 'Manufacturer warranty support'],
    },
    {
      title: 'Furnace Repair & Installation',
      slug: 'furnace',
      short: 'Keep your family warm with expert furnace repair, maintenance, and full system replacement.',
      description: 'A furnace failure in a Naperville winter is more than an inconvenience — it\'s an emergency. We service all makes and models, from older single-stage units to modern variable-speed systems. When repair isn\'t worth it, we help you choose the right high-efficiency furnace and handle everything from removal to final inspection.',
      features: ['Emergency furnace repair', 'High-efficiency furnace installation', 'Heat exchanger inspection', 'Ignition & pilot light repair', 'Gas line safety checks', 'Carbon monoxide testing'],
    },
    {
      title: 'Heat Pump Systems',
      slug: 'heatpump',
      short: 'Year-round comfort with energy-efficient heat pumps — heating and cooling in one system.',
      description: 'Heat pumps are the future of home comfort in the Midwest. They cool your home in summer and heat it in winter using a fraction of the energy. We install and service air-source and dual-fuel systems sized specifically for Illinois weather, so you stay comfortable even on the coldest days.',
      features: ['Air-source heat pump installation', 'Dual-fuel hybrid systems', 'Cold-climate heat pump models', 'Seasonal efficiency optimization', 'Rebate & incentive assistance', 'Annual performance tune-ups'],
    },
    {
      title: 'Indoor Air Quality',
      slug: 'airquality',
      short: 'Breathe easier with duct cleaning, air purifiers, humidifiers, and whole-home ventilation.',
      description: 'The air inside your home can be worse than outside — dust, allergens, mold spores, and VOCs circulate through your ductwork every time the system runs. We install whole-home air purifiers, humidifiers, and UV germicidal lights, and perform professional duct cleaning to make sure your family breathes clean air.',
      features: ['Professional duct cleaning & sealing', 'Whole-home air purifier installation', 'Humidifier & dehumidifier systems', 'UV germicidal light installation', 'Air quality testing', 'Dryer vent cleaning'],
    },
    {
      title: 'Maintenance Plans',
      slug: 'maintenance',
      short: 'Preventive tune-ups that catch small problems before they become expensive emergencies.',
      description: 'The cheapest HVAC repair is the one you never need. Our maintenance plans include seasonal tune-ups for both heating and cooling, priority scheduling, and discounts on parts and repairs. We catch worn belts, dirty coils, and failing capacitors before they leave you without heat or AC.',
      features: ['Spring AC tune-up', 'Fall furnace tune-up', 'Priority emergency scheduling', '15% discount on all repairs', 'No overtime charges', 'Transferable to new homeowners'],
    },
  ],
  social: {
    google: '#',
  },
  testimonials: [
    {
      text: 'Our AC died on the hottest day of the year and Summit had a tech here within two hours. He found the problem fast, explained everything clearly, and had it running before dinner. These guys are the real deal.',
      author: 'Mike R.',
      rating: 5,
    },
    {
      text: 'We got three quotes for a new furnace and Summit was the most thorough by far. They actually measured the house, checked our ductwork, and recommended the right size — not just the most expensive one. Great install, great crew.',
      author: 'Sarah K.',
      rating: 5,
    },
    {
      text: 'Been using Summit for our annual maintenance for three years now. They always find little things before they become big problems. Our system runs better than it did when we bought the house. Highly recommend the maintenance plan.',
      author: 'David & Lisa M.',
      rating: 5,
    },
  ],
}
