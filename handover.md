# Visiola Foundation MIS Dashboard — Handover

Deployed on Vercel. This document is an overview of the application for stakeholders, alongside login details.

---

## Deployed URL

**Application:** `[https://your-app.vercel.app]`
**Login page:** `[https://your-app.vercel.app/login]`

---

## Login credentials

| Field | Value |
|-------|-------|
| URL | `[https://your-app.vercel.app/login]` |
| Email | `[your-email@visiola.local]` |
| Password | `[your-password]` |
| Role | `[admin / staff / board]` |

> **Note:** Keep these credentials secure. The role assigned to your account determines which pages you can see (see the access table below).

---

## What the dashboard does

The MIS Dashboard (Management Information System) tracks student data across Visiola Foundation programmes — ASCG (Afterschool STEM Club), CBC (Coding Boot Camp), and SC (STEM Summer/December Camps). It shows enrolment reach, academic progress, data quality issues, student records, and board-level summary figures.

| Page | What it shows | Who can see it |
|------|--------------|----------------|
| **Overview** | Headline KPIs: student totals, participation rates, schools reached, data completeness gauges | Admin, Staff |
| **Reach & enrolment** | Year-by-year enrolment split (new vs returning students), programme participation totals | Admin, Staff |
| **ASCG academic** | Term means, improved/stable/declined bands, subject-level performance, GPA trends | Admin, Staff |
| **Coding Boot Camp** | CBC graduate outcomes: completion, employment at 6/12 months, tech engagement, median time to first role | Admin, Staff |
| **STEM Camps** | SSC/DSC enrolment metrics and programme spend | Admin, Staff |
| **Student register** | Full student roster with search, filters, inline cell editing, and CSV export of changes | Admin, Staff |
| **Data quality** | Issue/error counts by severity and field, issue log with resolution tracking | Admin, Staff |
| **Board summary** | Aggregate-only figures for governance (consent rates, reach by year, outcome split) | Board only |
| **Metrics to add** | Proposed new metrics with status (proposed / planned / live) | Admin, Staff |

### Student detail page

From the register you can click into any student to see their full record — personal details, ASCG/CBC profiles, and enrolment history across all programmes — plus the ability to add new ASCG/CBC/STEM Camp enrolments.

---

## Access model (role-based)

The dashboard enforces role-based access. What you see in the sidebar depends on your role:

- **Admin (Key staff):** All nine pages
- **Staff (Programme staff):** Overview, Reach, ASCG, CBC, STEM Camps, Data quality, Metrics to add *(no Board summary, no Student register)*
- **Board:** Board summary only

You cannot guess your way into a disallowed page — typing a URL directly redirects to your role's first allowed page.

---

## Technical summary

- **Stack:** React 18 + TypeScript, Vite, React Router v7, TanStack Query v5, Tailwind CSS v4
- **Auth:** Session-based login with role from the server; signed-out users are redirected to `/login`
- **Data:** Loads from a bundled JSON snapshot in offline/demo mode; can be pointed at a real backend via `VITE_API_BASE_URL` without code changes
- **Offline capable:** SVG charts and all UI work without a charting library; functions offline once loaded

---

## What to do next

1. Log in at `[https://your-app.vercel.app/login]` with the credentials above.
2. Explore the pages available to your role.
3. If you need a different role or additional accounts, let me know and I can arrange that.

---

## Quick tips

- **Student register edits** are session-only — changes live in the browser until exported as CSV; they don't persist to a backend unless one is configured.
- **Filters in the register** (name, school, match status, missing consent) are kept in the URL, so you can copy/paste the link to share a specific filtered view.
- **Export changes as CSV** downloads only the rows you touched, in the original column order.
