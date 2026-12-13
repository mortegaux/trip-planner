# Tasks: external-share V1

- [ ] T1 Server: public link storage + API. trip_public_links table in
      db.js (+ cascade), owner-only create/list/revoke on /api/shares,
      unauthenticated GET /api/public/trips/:token with server-side
      allowlist projection and uniform 404 for unknown/revoked/expired,
      vite dev proxy. Tests: sharingPublic.test.js (lifecycle, ACL,
      projection negatives, cascade, token shape).
- [ ] T2 Client: public link management + public view page. ShareDialog
      "Public link" section (create with expiry, copy link, revoke),
      same-origin publicClient, /share/:token route with standalone
      read-only page + invalid/expired state, axe scan, token-only CSS.
      Tests: ShareDialog public section, PublicShare page states.
- [ ] T3 Module close: full gate, HERMES_ACTIVITY.md entry, screenshots
      (owner ShareDialog + public page, all 3 themes), spec/todo status,
      push.