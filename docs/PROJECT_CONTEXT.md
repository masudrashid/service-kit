# Project context

## Goal
Build a **website template product for service businesses**, starting with the **Vehicle-Related Services**
category, and ship a polished **Car Wash** website as the first reference implementation. Later sites
(other vehicle niches, then other categories) should reuse the same codebase by changing configuration,
content and theme rather than code.

Source: `everyday_services_and_website_template_opportunities.pdf` (user-provided), plus the initial ChatGPT
design proposal that led to this Django + Wagtail starter.

## Hard requirements (from the user)
1. **Dynamic site with an admin panel.** Admins can update most UI settings: colours, images, logos, menus,
   add new pages, edit text and headlines.
2. **Look and feel:** flashy, eye-catching, premium, and **fast**.
3. **Inspiration:** https://www.arabwood.ae/ (see `DESIGN.md` for the analysis).
4. **Reusable template first, Car Wash second.**

## Target niches (from the PDF)
Vehicle-related services, in this template's scope:
- Car wash / car detailing ← **first build**
- Mobile mechanic (on-site diagnosis and repair)
- Tyre replacement, battery replacement
- Motorcycle repair
- Towing and roadside assistance

The PDF's priority list ranks Car wash #6 and Mobile mechanic #11 of 15 niches overall.

## The three template archetypes (from the PDF)
The platform should eventually support three "modes" on one core. Vehicle niches span two of them:

| Archetype | Emphasis | Vehicle examples |
|---|---|---|
| **1. Emergency services** | Call now, urgent help, fast enquiry | Mobile mechanic, towing, roadside, locksmith |
| **2. Booking-based services** | Packages, availability, booking requests, reviews | **Car wash**, detailing |
| **3. Professional maintenance** | Service plans, coverage areas, maintenance options, quotes | Fleet servicing (later) |

So the vehicle template must support both a **booking-led** homepage (car wash) and an **emergency-led**
homepage (mobile mechanic/towing: sticky "Call now" bar, coverage area, 24/7 badge). Build the blocks so both
layouts are just different block arrangements plus a theme preset.

## Pages and features every site needs (from the PDF + proposal)
Homepage · Services and pricing · About us · Gallery/portfolio (before/after) · Testimonials ·
Booking or quotation request · WhatsApp and contact integration · Locations/hours/map · FAQ · Blog (later) ·
Privacy/terms · custom pages.

Admin areas: dashboard, theme and branding, page builder (StreamField), navigation, media library,
services and packages, gallery, testimonials, booking enquiries (inbox with status), contact info, SEO,
users and permissions, preview before publish (Wagtail provides this natively).

## Market and locale assumptions
- First client market: **Bangladesh** (৳ prices, +880 numbers, `TIME_ZONE=Asia/Dhaka`). WhatsApp is the
  primary contact channel. Many visitors are on **mobile with mid-range connections**, so performance
  matters more than heavy visual effects.
- Possibly Bengali-language content later; keep templates i18n-ready (`{% translate %}` for UI strings).
- Don't assume a single market: currency, phone format and language should be settings, not code.

## Decisions (confirmed by the user, 2026-12-22)
1. **Deployment model:** one codebase, **one deployment per client business**. Still keep all business config
   per Wagtail `Site` (`BaseSiteSetting`) so a multi-site install remains possible later. Don't build
   tenant-switching or cross-site admin features now.
2. **Booking depth:** **enquiry / request-a-slot form + WhatsApp** only. Real slot-based scheduling (availability,
   time slots, SMS confirmations) is a later optional module. Don't build it without asking.
3. **CSS approach:** **plain CSS with design tokens, no Node/Tailwind build step**. Split into token and component files.
4. **Hosting:** **AWS EC2, for now** (the user may revisit). Target: EC2 running nginx + gunicorn,
   RDS PostgreSQL (or Postgres on the instance for small clients, decided in Phase 6), S3 for media,
   WhiteNoise or S3 + CloudFront for static, SES for email. Keep the app host-agnostic
   (12-factor env config, Docker image) so a cheaper host can be swapped in later.
5. **Product name:** **ServiceKit** (placeholder; the user asked for "something simple for now"). Vertical:
   "ServiceKit, Vehicle Services template". The demo brand "ShineWorks" is separate and stays as demo content.

## Change of stack (2026-12-29)
The client's requirements changed: the project now uses **Node.js (Express) + HTML + CSS** so that developers used to
that stack can work on it, with a small custom admin replacing Wagtail's. This replaces the Django references above
(decisions 1 and 3, and the RDS PostgreSQL part of decision 4: the database is now SQLite).

## Still open
- Final product name (ServiceKit is a placeholder).
- Per-client EC2 sizing / cost target, and RDS vs Postgres on the instance (decide in Phase 6).
