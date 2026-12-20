import Link from 'next/link'
import { site } from '@/site.config'

export default function Portal() {
  return (
    <>
      <section className="bg-navy-950 pt-40 pb-24 min-h-screen">
        <div className="max-w-md mx-auto px-6">
          <div className="text-center mb-8">
            <img src={site.logo} alt="McKee Electrical" className="w-16 h-16 rounded-sm object-contain bg-white/10 p-1 mx-auto mb-4" />
            <h1 className="text-3xl font-extrabold text-white mb-2">Client Portal</h1>
            <p className="text-navy-400 text-sm">View your projects, invoices, and schedule service.</p>
          </div>

          <div className="bg-navy-900 border border-navy-800 p-8 rounded-sm mb-6">
            <h2 className="text-lg font-bold text-white mb-6">Sign In</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-navy-400 mb-1">Email</label>
                <input type="email" placeholder="you@email.com" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
              </div>
              <div>
                <label className="block text-sm text-navy-400 mb-1">Password</label>
                <input type="password" placeholder="••••••••" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
              </div>
              <button className="w-full bg-volt-500 hover:bg-volt-600 text-navy-950 font-bold tracking-wider py-3 text-sm transition-colors rounded-sm">
                Sign In
              </button>
            </div>
            <div className="mt-4 text-center">
              <a href="#" className="text-sm text-volt-500 hover:text-volt-400 transition-colors">Forgot password?</a>
            </div>
          </div>

          <div className="bg-navy-900 border border-navy-800 p-8 rounded-sm">
            <h2 className="text-lg font-bold text-white mb-2">New Customer?</h2>
            <p className="text-sm text-navy-400 mb-4">Create an account to track your projects, view invoices, and request service online.</p>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-navy-400 mb-1">First Name</label>
                  <input type="text" placeholder="Jared" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
                </div>
                <div>
                  <label className="block text-sm text-navy-400 mb-1">Last Name</label>
                  <input type="text" placeholder="Smith" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm text-navy-400 mb-1">Email</label>
                <input type="email" placeholder="you@email.com" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
              </div>
              <div>
                <label className="block text-sm text-navy-400 mb-1">Phone</label>
                <input type="tel" placeholder="(951) 555-0123" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
              </div>
              <div>
                <label className="block text-sm text-navy-400 mb-1">Password</label>
                <input type="password" placeholder="Create a password" className="w-full bg-navy-800/80 border border-navy-700 text-white px-4 py-3 text-sm placeholder:text-navy-500 focus:outline-none focus:border-volt-500 rounded-sm" />
              </div>
              <button className="w-full border-2 border-volt-500 text-volt-500 hover:bg-volt-500 hover:text-navy-950 font-bold tracking-wider py-3 text-sm transition-colors rounded-sm">
                Create Account
              </button>
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="text-sm text-navy-500">Need help? Call <a href={site.phoneHref} className="text-volt-500 hover:text-volt-400 font-semibold">{site.phone}</a></p>
          </div>
        </div>
      </section>
    </>
  )
}
