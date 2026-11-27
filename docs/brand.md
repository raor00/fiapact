# Brand — Fiapact

**Status: working brand for a hackathon pilot. The name and the logo are not
settled.**

![Fiapact logo v4 board — four directions](assets/fiapact-board-v4.png)

*Board source: logo v4 from the pilot's brand material, copied unmodified. Four
directions, none selected. The v3 board (`assets/fiapact-board-v3.png`) is kept
for history only: Rafael discarded those five because they resembled existing
brands.*

---

## 1. Name

| Item | Value |
| --- | --- |
| Working name | **Fiapact** (*fía* + *pact* — the credit you extend, under a pact) |
| English tagline | **The tab that pays itself back.** |
| Spanish tagline | **El fiado que se paga solo.** |
| On-chain object | a **Pact** (`Pact` account, `pact_id`, "Pact #123") |
| Category (subtitle, not a licence claim) | purpose-bound credit on-chain for people who earn (v4; was "social factoring for merchants") |
| **Plan B name** | **Cornerpact** — free across `.com`, `.xyz`, `.app`, `.io`, `.fi`, X, GitHub and most likely Instagram |

### What is still pending on the name

- **Instagram availability for @fiapact is unverified.** The handle check kept
  redirecting to login, so it was never confirmed either way. Someone must open
  `instagram.com/fiapact` from a phone and write down the answer.
- **No trademark search** has been done (USPTO, WIPO, SAPI, INPI). A quick web
  conflict scan is not a trademark clearance.
- Known near-misses, judged low-to-medium risk and **not** the same mark:
  PactFi (US, institutional private credit), FIA (motorsport federation),
  FIA Card Services (legacy BofA card unit).
- Decision gate: if the Instagram handle is taken, the fallback is **Cornerpact**,
  which was free everywhere in the checks and had no conflicts found.

---

## 2. Logo: **v4 has four directions, Rafael has NOT picked one**

v3 (five proposals) was discarded. v4 starts from the concept, not from geometry,
and was checked against Prisma, Shazam, Solana, Phantom, Stripe, Wise, Mercado
Pago, Nubank, Cashea and others.

| # | Direction | Idea | Risk |
| --- | --- | --- | --- |
| 1 | **Reja** | The bodega's barred window with a green token passing through: where the fiado happens | At 16 px the bars merge; needs a 3-bar favicon. **New in v4:** it says "bodega", and the product is now for any earner |
| 2 | **Trazo** | A pencil loop from the fiado notebook that ends in two blocks | Can read as an "l" or a litre sign |
| 3 | **Cuotas** | A capsule in four installments, the last one arriving | Most generic; near a battery / progress icon at 32 px |
| 4 | **QR partido** | A QR eye split in two: one payment, two destinations | Shared territory with many payment apps; not recommended |

Previous recommendation: **Reja**. With the v4 product (shop, entrepreneur,
individual), Reja tells only the shop's story, while **Cuotas** and **Trazo**
fit every borrower. **Open decision for Rafael:** keep Reja as the emotional
origin ("everything started at the bodega window") or switch to a direction that
covers all three profiles. Any pick still needs a trademark search.

---

## 3. Palette notes

The accent pair is the Solana family, used sparingly:

| Role | Value | Use |
| --- | --- | --- |
| Solana purple | `#9945FF` | Accent, links, small marks |
| Solana green | `#14F195` | The "paid / settled / level up" signal |
| Neutrals | near-black, near-white, warm grey | 95 % of every screen |

Rules:

- **Green is a state, not decoration.** It appears on: repaid, closed, level up.
- **Red/amber are honesty states**, not marketing: overdue close, frozen line,
  default. They are never softened.
- Geometry is slightly **slanted** (see proposals 2 and 4); nothing else in the
  interface should tilt, or the tilt stops meaning anything.
- No gradients beyond a single flat accent, no drop shadows for depth, no
  "crypto neon" glow. A borrower's phone is a cheap Android in daylight.
- The devnet/test-data badge is a real UI element: `PILOT MVP · DEVNET · TEST DATA`,
  always visible, never muted to grey-on-grey.

Type: any of the five families above is fine for the logotype; for the product UI
use one neutral sans at two weights and stop there. Five display families in one
app is a brand, not a system.

---

## 4. Tone

- **For the borrower, shop, entrepreneur or individual (plain local Venezuelan Spanish):** short, concrete, no jargon,
  no English. "Tu Pact quedó en nivel 1; se cobra solo." She never reads *wallet*
  or *blockchain*.
- **For the funder (Spanish or English):** calm, numeric, no promises. "Este Pact
  se cobró un 42 %; quedan 58." No return figures, ever.
- **For the judges (English):** one sentence, one diagram, one differentiator:
  *"CredIA scores sales; FactorBridge sells invoices. Fiapact makes your own
  income pay."*
- **Never in any language:** bank, finance company, guaranteed, risk-free, yield,
  investors, returns.

---

## 5. File inventory in this repo

| Path | What it is |
| --- | --- |
| `docs/assets/fiapact-board-v4.png` | The four-direction v4 board (copied unmodified from the pilot's brand material) |
| `docs/assets/fiapact-board-v3.png` | The discarded v3 board, kept for history |
| `docs/brand.md` | This document: name status, logo status, palette, tone |

There are **no SVG logo files in this repo yet** — deliberately. The moment one
lands here it will be used in a deck, and no proposal has been picked.
