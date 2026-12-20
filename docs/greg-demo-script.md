# Greg demo — 5-minute script

**Goal of the call:** Greg sees a lead go from "form filled" to "appointment booked" in under 5 minutes, on *his* business name, and agrees to a next step.

**Rule:** don't promise numbers. Promise speed and visibility.

---

## Before the call (15 minutes, do it today)

Sign in at **https://agentix-platform-psi.vercel.app** as `info@agentixwebsolutions.com`.

1. **Client:** Clients → **Add client**
   - Name: Greg's business name (as it appears on Google)
   - Industry: his trade
   - Main phone: **your** cell (so a "call" in the demo rings you, not him)
   - Time zone: Chicago
   - New-lead alert emails: `info@agentixwebsolutions.com`
2. **Campaign:** on the client page → **New campaign**
   - Name: `[Main service] — [His town]`, e.g. "Panel upgrades — Orland Park"
   - Service: his main job, e.g. "Panel upgrade"
   - Location: 3–4 towns he serves
   - Average job value ($): a realistic number for his trade
   - Status: **Active**
3. **Qualification tab:** **Add rule**
   - Label "In service area", field **ZIP code**, *Must be one of*
   - Values: his area's ZIP prefixes, e.g. `604, 605`
   - Save
4. **Follow-up tab:** tick "Send follow-up to new leads" → **Use recommended** → Save.
5. **Booking:** Appointments → **Booking settings** (pick his client)
   - Team: add "Greg"
   - **Add** an appointment type: "Free on-site estimate", 60 min, 30 min gap
   - Open every day so there are times whenever you demo
   - Create
6. **Landing page (optional, it looks great):** campaign → **Landing page** tab
   - Headline about his main job, his towns as service area, 2–3 FAQ answers
   - Save → **Publish**
7. **Dry run once on your phone.** Open the hosted form (campaign page → *Open hosted form ↗*) or the published landing page and submit a test lead with a ZIP from his area. Check:
   - the lead appears
   - it shows **Qualified**
   - the conversation shows the instant reply
   - Then delete nothing — it's fine for him to see one test lead.
8. Have three tabs ready on your laptop:
   - the **Overview** dashboard (filtered to his client)
   - the **Leads** page
   - the hosted form / landing page (to text him the link)

> **Texts in the demo:** texting goes live after carrier registration (A2P), so messages show as **"Logged"** in the conversation. Say so upfront — honesty here builds trust.
>
> **Timing:** on the current free hosting plan, later follow-up steps go out once a day, so don't wait for the 5-minute step during the call. Show it as "Scheduled" on the lead page — it's accurate for the live setup once you're on Vercel Pro.

---

## The call

### 0:00 – 0:30 · Frame it around his problem

> "Greg, quick one before I show you anything — when someone fills out a form or calls you while you're on a job, how fast do they usually hear back?"

Let him answer. Whatever he says:

> "Most homeowners call the next guy within the hour. What I built makes sure every lead gets an answer in seconds and can book an estimate on your calendar without you touching your phone. Let me show you on your own business."

### 0:30 – 1:30 · He becomes the customer

Text him the landing page / hosted form link (or share your screen on it).

> "Pretend you're a homeowner in [his town] who needs [service]. Fill this out — use your real cell."

While he fills it in, switch to the **Leads** tab.

> "Watch this side."

### 1:30 – 2:30 · The lead lands instantly

The lead appears. Open it.

- **Request:** "Everything he typed, exactly — nothing made up."
- **Qualification: Qualified — "In service area: Pass".**
  > "It already checked he's in your area. Jobs outside your towns or services get flagged, so you don't waste a drive."
- **Conversation:** the instant reply.
  > "This text went out in seconds: *'Hi Greg, thanks for reaching out to [business]…'*. It's showing 'Logged' because the texting number goes live after carrier approval — once it's on, it lands on their phone exactly like this."
- **Automatic follow-up:** steps 2–4 are scheduled.
  > "If they don't book, it follows up at 5 minutes, next day and day 3 — and it stops the second they book, reply, or text STOP. No spam."

### 2:30 – 3:30 · He books himself

On the lead page → **Appointments** → **Copy link** → text it to him.

> "This is what they get in the follow-up. Pick a time."

He books on his phone.

Refresh the lead page:
- status is **Appointment Booked**
- the follow-up says **Stopped**

Switch to **Appointments**:

> "It's on your calendar. Your hours, travel time between jobs built in — two people can't grab the same slot. Reminders go out the day before and two hours before, which cuts no-shows."

### 3:30 – 4:15 · The dashboard (why he keeps paying)

**Overview** tab:

> "Every month you see how many leads came in, how many booked, which ones turned into jobs, and what each lead cost. If we run ads, you see exactly what you got for the money. And you get this as a one-page report by email on the 1st."

(Optional, 10 seconds) open **Reports → Monthly client report**.

### 4:15 – 5:00 · The ask

> "So that's it: we build the page, every lead gets answered in seconds, the good ones book themselves, and you see all of it. What I'd suggest is we set this up on your business for [first month / a trial period], connected to your current website and your Google profile, and look at the numbers together in 30 days. Does that work for you?"

Then **stop talking.**

---

## If he says…

| He says | You say |
|---|---|
| "How much?" | Give the number you decided **before** the call (Growth package — your plan's range is $497–997/mo). "Ad spend, if we run ads, goes straight to Google, not to me." |
| "Will this get me more jobs?" | "It makes sure you don't lose the ones you're already getting, and it shows you what's working. I won't promise a number — nobody honest can — but you'll see every lead and what happened to it." |
| "I already have a website." | "Keep it. I connect your existing contact form to this, so every lead from it gets the same instant reply." |
| "I don't want robots texting my customers." | "It only texts people who asked to be contacted, only 8am–9pm, and it stops the moment they reply, book, or say STOP. You can edit every word — it sounds like you." |
| "Do you use AI?" | "Only behind the scenes — it writes you a short summary of each lead and clearly marks anything it guessed. It never talks to your customers." |
| "Who owns the leads?" | "You do. Export them any time or send them to your CRM." |
| "Let me think about it." | "Totally fair. What would you need to see to say yes?" — then book a specific follow-up time before hanging up. |

---

## After the call (same day)

1. On his lead page, add a **note** with what he said and the agreed next step.
2. Set the lead status:
   - **Proposal Sent** if you quoted
   - **Won** if he said yes — and record the won amount
3. If he said yes:
   - Agency admin → Packages → set the Growth price
   - assign it on his client page
   - start A2P texting registration in Twilio the same day — it's the slowest step
