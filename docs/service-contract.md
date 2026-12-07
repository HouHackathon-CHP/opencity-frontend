<!-- SPDX-FileCopyrightText: 2026 HouHackathon-CHP
     SPDX-License-Identifier: Apache-2.0 -->
# Service catalog and integration contract

## Layer boundaries

| Layer | Responsibility here |
| --- | --- |
| 1 — `dxos-core` | OIDC identity, gateway, tenant-scoped data and objects, workflow. It remains headless. |
| 2 — `opencity-frontend` | Citizen entry point, service catalog, personalized navigation, common UX and HPDI interfaces. |
| 3 — `opencity-backend` | Field report, bulletin and survey business rules; future transport, education or agriculture apps can register without becoming part of Layer 1. |

The catalog is a versioned manifest reviewed in Git. This is intentionally a deployment-time registration mechanism. It avoids giving an untrusted browser a public API for adding arbitrary links or JavaScript. A future operator-only runtime registry may be added with tenancy, review, audit and URL allowlisting.

## Entry fields

```json
{
  "id": "field-reports",
  "category": "feedback",
  "name": "Phản ánh hiện trường",
  "description": "Gửi phản ánh kèm ảnh và vị trí; theo dõi quá trình xử lý.",
  "icon": "MapPin",
  "kind": "native",
  "status": "available",
  "route": "/reports"
}
```

- `native`: implemented in a first-party app route; it must be built and tested before `available`.
- `connector`: data or transactions from a separately operated system; it needs a documented API, authorization and terms of use.
- `link`: reviewed HTTPS destination owned by another provider; it opens in a separate tab with `noopener` and `noreferrer`.
- `planned`: an intended first-party capability with no active route.
- `needs-integration`: waiting for a provider agreement, source, API or trusted URL.

The CI validator rejects duplicate IDs, unknown categories, missing metadata, a missing route/URL for an available service, and non-HTTPS external URLs. The UI clearly labels unavailable entries and never sends users to guessed service endpoints.

## Field report path

1. Browser signs in with Keycloak's public `dxos-web` client and PKCE.
2. Browser sends the access token to `/api/opencity/reports`. Gateway verifies signature, issuer, audience, client and tenant, then routes to the domain backend.
3. `opencity-backend` validates the field report and image, preflights the image through core `/objects/scan`, then creates a `field-report` record in the core data API. The data API owns the record and its change history.
4. The backend optionally uploads one image as a tenant-scoped object linked to the record.
5. The backend starts a `report-handling` workflow instance using the record ID as reference.
6. A `reports_dispatcher` chooses the responsible unit, deadline and reason through the domain API. The backend advances the core workflow to `assigned` and saves routing/audit data in its persistent database. The assigned `reports_operator` accepts, posts public progress, requests transfer or resolves. The dispatcher can reassign or reject a transfer request. The citizen sees the merged workflow and routing history.

This path proves actual use of every required Layer 1 capability. It is not an official complaint submission channel. The citizen sees only their own records; the dispatcher sees tenant reports; a `reports_operator` sees only explicitly assigned reports for their `unit_id`. Categories suggest a unit but do not grant access. Browser and mobile tokens cannot call generic core data/workflow routes directly. In-app notifications and AI-assisted duplicate review are implemented; further publication/moderation policies depend on the domain deployment. ClamAV now scans before storage and the backend preflights report images before record creation.

## Survey path

A `surveys_operator` publishes a survey through `/api/opencity/surveys`. The backend checks this feature role and stores the survey and its options under the caller's tenant. A citizen can submit one option once; a database uniqueness constraint prevents duplicate answers. Results are visible to the respondent, to survey operators, or after closure. The mobile app and web portal both use this domain API through the gateway. The smoke data is marked `[DEMO]` and is not an official public consultation.

## News and alert path

A `bulletins_operator` publishes news or an alert through `/api/opencity/bulletins` from the web portal. The backend restricts creation to this feature role and scopes reading to the caller's tenant. The citizen mobile app shows the feed and places geocoded alerts on its map. These are staff-entered messages, not an imported or verified government feed; demonstration entries are marked `[DEMO]`.

## Next capability work

The report workflow now writes in-app notifications for the citizen, assigned unit and dispatcher. The backend filters unit notices by the current assignment, tracks read state per account and creates one reminder per assignment when a case is within 24 hours of its deadline or overdue. Web polls while open; Android refreshes its inbox when opened. Delivery outside the app requires a separate push service or background worker.

Report maps and AI classification/duplicate suggestions are implemented. AI suggestions remain subject to human review. A general runtime service registry and cross-application shared search are future work.

## Declarative workspace and domain UI

`/apps` is a separate Layer 2 shared workspace backed by `/api/apps`, not a runtime mutation of `services/catalog.json`. It renders package forms/cases and permitted tasks. The core enforces tenant, role, ownership and no-self-approval policies. Admin installation accepts JSON manifests/forms/workflows plus referenced BPMN resources. Disabling stops new submissions and retains existing cases; a full uninstall UI is not implemented.

Specialized Layer 3 applications may keep their own UI/backend. Package installation does not load JavaScript or backend executables. Generic forms currently support primitive fields and string choices, not arbitrary relationships or upload fields. BPMN scripts/service tasks are restricted. New report instances run Flowable behind the existing API and expose `workflow_engine` and `sla_escalated`; legacy JSON instances continue to work.
