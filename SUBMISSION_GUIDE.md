# WhisperPay — BNB Privacy Hackathon Submission Guide (AnomaPay Track)

- **Hackathon:** `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
- **Track:** **AnomaPay — Onchain Privacy Made Easy (`$10,000 USD`)**
- **Deadline:** **January 15, 2027 at 23:59 UTC**

---

## Required 4 HackQuest Links

1. **Project Codebase (GitHub):** `https://github.com/beyrami1998/whisperpay-anoma`
2. **App Website (Live Vercel Demo):** `https://whisperpay-anoma.vercel.app`
3. **X Post Introducing the Product:** *(Paste URL from active X account — see copy below)*
4. **Video Pitch (2–3 min):** *(Record live walkthrough of the 4 tabs + `#pay=` decryption flow)*

---

## Short Intro Copy (X Post / LinkedIn / Dev.to)

```
Built WhisperPay for the #BNBPrivacyHackathon (@AnomaPay track)!

Share private payment links with ZERO database:
• Real 4-key AnomaPay keyring & 135-byte PayAddress via @anomaorg/anoma-app-sdk
• Client-side AES-GCM encrypted invoice links (#pay= fragment never hits the server)
• Pay Address X-Ray + Public vs. Shielded privacy comparison
• Multi-receiver shielded batch payout draft composer

Try it live: https://whisperpay-anoma.vercel.app
Code: https://github.com/beyrami1998/whisperpay-anoma
```

---

## 90-Second Demo Video Flow

1. **0:00–0:15 (Hook):** "Most Web3 privacy tools fail because users don't know what leaks. Meet **WhisperPay** — zero-DB shielded payment links built directly on `@anomaorg/anoma-app-sdk@2.0.1`."
2. **0:15–0:35 (Shielded Link):** Click `Generate New Keyring` → point at the live `ARM WASM SDK Ready` badge + 135-byte `PayAddress` → fill amount/memo → click `Encrypt & Generate Shielded Link` → show ciphertext preview.
3. **0:35–0:55 (Zero-DB Checkout):** Click `Test Checkout View →` → show how `#pay=...` decrypts 100% locally in the browser (host server sees 0 bytes).
4. **0:55–1:12 (X-Ray + What's Hidden):** Open `Pay Address X-Ray` (4 decoded keys) and briefly show `What's Hidden?` comparison table.
5. **1:12–1:30 (Batch Payout Draft):** Open `Batch Payout Draft` → show CSV validation + multi-receiver JSON draft → close with GitHub & live demo URL.
