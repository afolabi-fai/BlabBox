# BlabBox 💬

**Honest feedback, minus the awkwardness—with private two-way anonymous replies.**

**Live demo:** https://blabbox.vercel.app/

BlabBox is a lightweight web app that lets creators, small business owners, and individuals create custom feedback links (for product reviews, monthly check-ins, or year-end wrap-ups). Audience members can submit messages **anonymously** or with their **name**, and—unlike traditional one-way anonymous apps—owners can **reply directly inside a private thread** without ever knowing who sent the message.

---

## ✨ Features

- Anonymous or named feedback submissions
- Private two-way reply threads accessed through a unique token
- Mood tags for adding context to feedback
- A localStorage banner showing the sender's last reply
- Shareable reply cards for public feedback highlights

---

## ✨ Why BlabBox?

Most anonymous messaging apps are built for one-way gossip and force you to post screenshots to reply. BlabBox solves that with a **token-based two-way reply loop**:

- **Zero friction for senders:** No account required to leave feedback.
- **True two-way anonymity:** After sending a message, the sender receives a unique private reply code/link to view the owner's response and follow up—while staying 100% anonymous.
- **Built for real feedback:** Perfect for post-purchase reviews, year-end wrap-ups, and "what should I build/sell next?" prompts.

---

## 🛠️ Tech Stack (100% Free-Tier & 3G-Friendly)

- **Frontend:** HTML5, Vanilla CSS (mobile-first), Vanilla JavaScript — zero heavy build step, tiny bundle size, fast load times on 3G connections.
- **Backend & Database:** Firebase (Spark Free Plan)
  - Firebase Authentication (Email/Password)
  - Cloud Firestore (optimized with `limit()` queries to minimize reads and save mobile data)
- **Hosting:** Vercel (Hobby Free Plan)

---

## 📱 Architecture Decisions

- **Mobile-First Responsive Design:** Because feedback links are primarily opened on phones via WhatsApp Status, Instagram, or X, base styles are written for small screens (`375px`) first and enhanced for tablets (`768px`) and desktops (`1024px+`). This reduces CSS overrides and keeps the app lightweight on 3G.
- **No Frameworks:** Built with clean Vanilla JS so the code stays fast, readable, and easy to maintain.

---

## 📂 Project Structure

```text
blabbox/
├── index.html          # Landing page + Sign Up / Log In
├── dashboard.html      # Owner inbox, create links, reply & share cards
├── feedback.html       # Public feedback form & private reply thread
├── css/
│   └── style.css       # Lightweight mobile-first styles
├── js/
│   ├── firebase.js     # Firebase initialization & config
│   ├── auth.js         # Login, signup, logout logic
│   ├── dashboard.js    # Create links, read inbox, send replies
│   └── feedback.js     # Submit feedback & check private reply thread
└── README.md
```

Monetization Plan (Planned Pre-Build)
Free Tier: 1–2 active feedback links, unlimited text messages, private two-way anonymous replies, and a "Powered by BlabBox" footer on shareable reply cards.

Pro Tier (Planned): Custom brand colors/logos, unlimited active links, watermark-free share cards, and CSV/PDF export for year-end reviews.

🚀 Roadmap
[x] Project concept, validation plan, and architecture

[x] Firebase Auth + Firestore setup & security rules

[x] Landing page & authentication (index.html)

[x] Public feedback form & private reply token flow (feedback.html)

[x] Owner dashboard & two-way reply inbox (dashboard.html)

[x] Shareable reply card generator & Vercel deployment
