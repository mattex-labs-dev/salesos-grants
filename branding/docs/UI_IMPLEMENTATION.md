# SalesOS Grants — UI Implementation

> **Documentation status:** PARTIALLY APPLIED
> **Reviewed:** 2026-09-28 — the console in `web/` now uses the brand palette, type and
> status semantics (see `BRAND_GUIDE.md`) in a compact B2B shell: a persistent sidebar,
> `#FFC857` for the selected nav item and key actions, dense tables, structured panels and
> a de-minimis progress bar. The named platform components below (AppShell, PermissionGate,
> …) are still a host-shell concept and do not exist as a shared library in this repository;
> the console remains a standalone, zero-build SPA that mirrors the same component language.

The console approximates the shared platform shell rather than importing it (there is no
shared component package here yet). It is a standalone SPA, not a launcher.

Component language the console mirrors today (SidebarNav, DataTable, FilterBar, StatusBadge,
plus an unlock/PermissionGate view for key-protected deployments). Recommended core
components for a future shared shell:
- AppShell
- ContextSwitcher
- SidebarNav
- CommandPalette
- DataTable
- FilterBar
- DetailDrawer
- StatusBadge
- ActivityTimeline
- AuditTrail
- PermissionGate

Use `#FFC857` for selected navigation, key actions and small data highlights. Do not flood full surfaces with accent color.
