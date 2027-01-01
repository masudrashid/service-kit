# Project context

## Goal
A **website template product for service businesses**, starting with **Vehicle-Related Services**, with a polished **Car Wash** website as the
first reference. Later sites reuse the same code by changing configuration, content and theme.

Source: `everyday_services_and_website_template_opportunities.pdf` (user-provided) and an initial ChatGPT design proposal.

## Hard requirements (from the user)
1. **Dynamic site with an admin panel.** Admins can change most of the interface: colours, images, logos, menus, pages, texts, headlines.
2. **Look and feel:** flashy, eye-catching, premium, and **fast**.
3. **Inspiration:** https://www.arabwood.ae/ (analysis in `DESIGN.md`).
4. **Reusable template first, Car Wash second.**

## Target niches
Car wash and detailing (first build), mobile mechanic (built), tyre and battery replacement, motorcycle repair, towing and roadside
assistance. The PDF ranks Car wash #6 and Mobile mechanic #11 of 15 niches overall.

One core should support three kinds of site. They differ in the order of sections and the theme, not in code:

| Archetype | Emphasis | Examples |
|---|---|---|
| **Emergency** | call now, urgent help, coverage area | mobile mechanic, towing, locksmith |
| **Booking-based** | packages, booking requests, reviews | **car wash**, detailing |
| **Professional maintenance** | service plans, coverage areas, quotes | fleet servicing (later) |

## What every site needs (from the PDF and the proposal)
Homepage · services and pricing · about us · gallery with before/after · testimonials · enquiry or quote request · WhatsApp and contact ·
locations, hours, map · FAQ · privacy and terms · custom pages · blog (later).

Admin: dashboard, branding, page builder, navigation, media, services and packages, testimonials, enquiry inbox, contact info, SEO, users and
permissions, preview before publishing. What is still missing is in `ISSUES.md` and `ROADMAP.md`.

## Market
- First market: **Bangladesh** (৳, +880, default `TIME_ZONE=Asia/Dhaka`). WhatsApp is the main contact channel. Many visitors use **phones with
  mid-range connections**, so speed matters more than heavy effects.
- Bengali content may come later. Currency, phone format, language and interface wording are settings, not code.

## Decisions (confirmed by the user, 2026-12-22; stack and database 2026-12-29)
1. **One codebase, one deployment per client business.** No tenant switching or cross-site admin now.
2. **Booking:** **enquiry form + WhatsApp** only. Scheduling with time slots is a later optional module; don't build it without asking.
3. **Plain CSS with variables, no build step** (no Tailwind, no bundler).
4. **Hosting: AWS EC2, for now** (the user may revisit; options in `HOSTING.md`), with nginx in front of the app and SES for email. All
   configuration stays in environment variables so that the host can change.
5. **Product name: ServiceKit**, a placeholder. "ShineWorks" and the other demo brands are demo content.
6. **Node.js (Express) + HTML + CSS** instead of Django + Wagtail, because the client's requirements changed and other developers know that
   stack. The user chose a small custom admin over a ready-made Node CMS.
7. **SQLite, also in production**, with daily backups copied off the server: no database server, and it suits one small site per client. Move to
   PostgreSQL if a site needs two or more app servers or deploys without downtime, if many clients share one deployment, if slot booking or
   online payments are added, if a client requires managed backups, or if the host has no permanent disk. That means rewriting the
   queries in `src/` as asynchronous calls; switch completely rather than supporting both.

## Still open
- Final product name, and the licence terms for clients.
- Photos on the server's disk (today) or in S3.
- Server size and cost target per client.
