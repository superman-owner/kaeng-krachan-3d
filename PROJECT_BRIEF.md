# Project Brief: Kaeng Krachan Country Club — Web 3D Explorer & Signature-Hole Challenge

> Locked via `project-kickoff-brief`. Single source of truth for Persona, Task, Context, Constraints, and Output Format.

## 1. Persona / Role
- **Active Role:** Marketing & Brand Strategist + Production Web 3D Engineer
- **Decision Lens & Tone:** Commercially focused, radical candor, conversion-oriented (traffic → gameplay engagement → viral social share → tee-time & resort booking inquiry), zero UI slop, zero hollow demos.

## 2. Task / Action
- **Primary Deliverable:** Working Web 3D Course Explorer + Playable 3-Hole Signature Challenge Mini-Game for **Kaeng Krachan Country Club & Resort (แก่งกระจาน คันทรี่ คลับ)** deployed live publicly on Vercel.
- **Operational Job:**
  1. Give golfers (Bangkok / Hua Hin / Cha-Am / expats) instant, zero-download 3D appreciation of the club's unfair advantage: **27 championship holes across 3 courses, highlighted by a genuine Jack Nicklaus Mountain Course bordered by Kaeng Krachan mountains and lakes** at high-value all-inclusive rates.
  2. Drive viral organic reach on Facebook, TikTok, and LINE golf groups via a 60-second one-thumb signature-hole challenge, friend-challenge links (`?challenger=...`), and downloadable `1080×1350` luxury social scorecards.
  3. Convert engaged players into direct tee-time & Stay & Play inquiries (direct call `081-585-3499`, Google Maps navigation, and campaign-ready voucher preview).

## 3. Context & Constraints
- **Target Audience / Users:** Thai & international golfers (Hua Hin / Cha-Am / Bangkok weekenders, golf societies) + social media users arriving via mobile links/QR from TikTok, Facebook, and LINE.
- **Core Problem / Pain Point:** Low online visibility and perception friction around older clubhouse facilities despite sitting on an exceptional Jack Nicklaus mountain course and scenic 27-hole valley/lake topography at accessible green fees (~฿1,199+ weekday all-inclusive reference).
- **Verified Real Domain Details:**
  - Location: 299 Moo 1, Tha Mai Ruak, Tha Yang, Phetchaburi 76130 (`12.8822666, 99.7564023`), Tel `081-585-3499`.
  - Courses: **Mountain Course (Course C, 9H Par 36, Jack Nicklaus Design 2008)**, **Lake Course (Course A, 9H Par 36, Cherd Bunyaratavej 1994)**, **Valley Course (Course B, 9H Par 36, Cherd Bunyaratavej 1994)**.
- **Constraints & Anti-Goals:**
  - Must load fast on mobile browsers (`< 1.5 MB` total initial assets, 60fps Three.js procedural PBR terrain + real physics, zero app download).
  - Must pass `anti-ui-slop-luxury-editorial` hard-fail linter (`0` violations: no neon/gold gradient buttons, no pill badge spam, no glassmorphism bloat).
  - Anti-Potemkin transparency: Campaign promo voucher codes are explicitly labeled as **Campaign Preview / Ready for Club POS & LINE OA Activation** (never falsely claiming active cashier redemption without club authorization).
  - Isolated repo/directory at `c:\Users\Admin\Downloads\3D farm\kaeng-krachan-3d` (zero edits to `BAO-3D`).

## 4. Output Format & Definition of Done
- **Required Format:** Working production Web 3D codebase + live public Vercel URL + concise Go-To-Market launch playbook.
- **Definition of Done (Acceptance Criteria):**
  - [ ] 3 playable 3D signature holes (Mountain C Jack Nicklaus, Lake A Water Carry, Valley B Rainforest Ridge) with true 3D ballistic/wind/slope physics, club selection, one-thumb swing meter, tracer cam, and on-green putting.
  - [ ] Interactive 3D Course Explorer covering all 3 verified 9-hole courses (`TH` / `EN` bilingual).
  - [ ] Working viral share loop: downloadable `1080×1350` Canvas Scorecard PNG + friend challenge deep-link + direct booking/navigation CTAs.
  - [ ] Zero JS/HTML syntax errors, `0` UI-slop linter violations, `0` console/HTTP errors, and `0px` horizontal overflow verified live on Desktop (`1440×900`) and Mobile (`390×844`) on Vercel.
