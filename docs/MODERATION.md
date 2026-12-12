# Moderation and validation process

1. A signed-in user sends a report. It is stored as `under_review`, private, and is **not** a confirmation.
2. Moderators (web `/moderation`) see the queue oldest first, with area, category, time window, description, photo on request (each view is logged), and the number of similar pending reports. They never see who sent it.
3. Decisions (each recorded as a ModerationEvent and an AuditEvent):
   - **Confirm**: only when a competent source (authority bulletin, emergency services, etc.) has confirmed the incident. A reference to that source is required.
   - **Mark duplicate**: merge with an existing report in the same region.
   - **Reject**: anything unverified, implausible, abusive or that contains personal data. Rejected reports are never published.
4. Moderators cannot moderate their own reports. Decisions are final in this version.
5. Publication: reports are never published individually. Unconfirmed reports contribute to map counts only when ≥ 3 exist for a zone and window, after ≥ 1 h. Confirmed reports contribute to "confirmed" counts after ≥ 1 h and to weekly statistics.

**Requires human validation:** recruiting and training moderators, defining what counts as a competent source per country, and providing moderator wellbeing support.
