# Viva guide
- Problem: hazards reported independently are hard to track. CivicShield links original reports, hazards and repair tickets; future matching is explicitly excluded from v0.1.
- Why PostGIS? WGS84 geography + GiST support future proximity queries. Current routing is deterministic city/ward/category lookup with unassigned fallback.
- Why transaction? Approval creates linked records together; row locks and receipts avoid race/retry duplicates in Stage B.
- Why two proof steps? Staff propose closure with evidence; independent verifier decides. Escalation flag preserves work status.
- Privacy: predefined synthetic roles, shared access secret, signed HttpOnly session, scoped server access, private files, RLS default deny. A production pilot would use real Auth and least-privilege RLS, municipality consent and field validation.
- Explain limits truthfully: deployment and field performance are unverified, no real government partner/results, no duplicate matching or performance claims. Proposal research targets remain future work.
