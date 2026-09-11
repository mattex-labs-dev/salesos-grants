# SalesOS Grants — UI Implementation

> **Documentation status:** REQUIRES VERIFICATION (design intent, not applied)
> **Reviewed:** 2026-09-11 — the listed platform components (AppShell, PermissionGate, …) do not
> exist in this repository; the console in `web/` is standalone.

Use the shared platform shell rather than a standalone launcher.

Recommended core components:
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
