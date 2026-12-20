module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', 'https://agentixwebsolutions.com');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { name, business, phone, email, service, trade, town, message, ax_hp } = req.body || {};

  if (ax_hp) return res.status(200).json({ ok: true });
  if (!name || !phone) return res.status(400).json({ error: 'Name and phone are required.' });

  const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const serviceLabels = { app: 'Custom App', website: 'Website', leasing: 'Local Leads', not_sure: 'Not Sure Yet' };
  const serviceLabel = serviceLabels[service] || 'Not specified';
  const safePhone = /^[0-9+()\-\s]{3,30}$/.test(phone) ? phone : '';
  const safeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') ? email : '';

  const htmlBody = `
    <h2 style="color:#65289e;margin:0 0 16px">New Inquiry from ${esc(name)}</h2>
    <table style="border-collapse:collapse;width:100%;max-width:500px">
      <tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666;width:120px"><strong>Name</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(name)}</td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Business</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(business) || '—'}</td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Phone</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${safePhone ? `<a href="tel:${esc(safePhone)}">${esc(safePhone)}</a>` : esc(phone)}</td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Email</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${safeEmail ? `<a href="mailto:${esc(safeEmail)}">${esc(safeEmail)}</a>` : (email ? esc(email) : '—')}</td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Service</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(serviceLabel)}</td></tr>
      ${trade ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Trade</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(trade)}</td></tr>` : ''}
      ${town ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Town/Area</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(town)}</td></tr>` : ''}
      ${message ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#666"><strong>Message</strong></td><td style="padding:8px 12px;border-bottom:1px solid #eee">${esc(message)}</td></tr>` : ''}
    </table>
    <p style="color:#999;font-size:12px;margin-top:24px">Sent from agentixwebsolutions.com contact form</p>
  `;

  const RESEND_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_KEY) return res.status(500).json({ error: 'Email service not configured.', fallback: true });

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Agentix Web <inquiries@agentixwebsolutions.com>',
        to: 'info@agentixwebsolutions.com',
        reply_to: safeEmail || undefined,
        subject: `New inquiry: ${String(name).slice(0, 100)} — ${serviceLabel}`,
        html: htmlBody
      })
    });
    const data = await r.json();
    if (!r.ok) { console.error('resend.failed', r.status, data); return res.status(500).json({ error: 'Failed to send.', fallback: true }); }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('resend.error', err);
    return res.status(500).json({ error: 'Failed to send.', fallback: true });
  }
};
