import type { FormField } from '@/db/schema'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/**
 * Self-contained HTML form any website can paste in. Captures UTM/GCLID from the page URL
 * (persisted for the visit) and posts JSON to the public lead endpoint.
 */
export function embedSnippet(appUrl: string, publicKey: string, fields: FormField[]) {
  const inputs = fields.map((f) => {
    const id = `ax-${f.name}`
    const req = f.required ? ' required' : ''
    const type = f.type === 'zip' ? 'text" inputmode="numeric' : f.type
    const control = f.type === 'textarea'
      ? `<textarea id="${id}" name="${f.name}"${req}></textarea>`
      : f.type === 'select'
        ? `<select id="${id}" name="${f.name}"${req}><option value="">Choose…</option>${(f.options ?? []).map((o) => `<option>${esc(o)}</option>`).join('')}</select>`
        : `<input id="${id}" name="${f.name}" type="${type}"${req}>`
    return `  <label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>\n  ${control}`
  }).join('\n')

  return `<form id="agentix-lead-form">
${inputs}
  <input name="ax_hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
  <p style="font-size:12px">By submitting, you agree to be contacted about your request by phone, text or email. Msg &amp; data rates may apply. Reply STOP to opt out.</p>
  <button type="submit">Request my free estimate</button>
  <p role="status" data-ax-status></p>
</form>
<script>
(function () {
  var f = document.getElementById('agentix-lead-form'), core = ['name','email','phone','zip','address','service','message'];
  var p = new URLSearchParams(location.search), keys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid'];
  var a = {}; try { a = JSON.parse(sessionStorage.getItem('ax_attr') || '{}') } catch (e) {}
  keys.forEach(function (k) { if (p.get(k)) a[k] = p.get(k) });
  if (!a.landing_page_url) { a.landing_page_url = location.href; a.referrer = document.referrer || undefined }
  try { sessionStorage.setItem('ax_attr', JSON.stringify(a)) } catch (e) {}
  var vid; try { vid = localStorage.getItem('ax_vid') || Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ax_vid', vid) } catch (e) { vid = Math.random().toString(36).slice(2) + 'x0000' }
  function beacon(type) { try { navigator.sendBeacon('${appUrl}/api/public/track', new Blob([JSON.stringify({ key: '${publicKey}', type: type, visitorId: vid, utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign })], { type: 'text/plain' })) } catch (e) {} }
  beacon('visit');
  f.addEventListener('focusin', function once() { beacon('form_start'); f.removeEventListener('focusin', once) });
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var s = f.querySelector('[data-ax-status]'), b = f.querySelector('button'), d = new FormData(f);
    var body = { key: '${publicKey}', fields: {}, attribution: a, consent: f.querySelector('p').textContent };
    d.forEach(function (v, k) { if (core.indexOf(k) > -1 || k === 'ax_hp') body[k] = v; else body.fields[k] = v });
    b.disabled = true; s.textContent = 'Sending…';
    fetch('${appUrl}/api/public/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json() })
      .then(function (r) {
        if (r.ok) { f.reset(); s.textContent = 'Thanks! We received your request and will reach out shortly.' }
        else { s.textContent = r.issues ? Object.values(r.issues).join(' ') : r.error }
      })
      .catch(function () { s.textContent = 'Something went wrong. Please call us instead.' })
      .finally(function () { b.disabled = false });
  });
})();
</script>`
}
