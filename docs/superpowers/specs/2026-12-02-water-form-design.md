# Water Form Design

## Intent

Build a polished, accessible form at `/water_form` for personal use by the user's husband. The form should collect the fields shown in the referenced design, help users enter a valid address, safely accept one image, and send each submission to one Basin email notification with a shared unique submission ID.

## Goals

- Preserve the site's existing warm, personal visual language while giving the form its own clear task-focused layout.
- Provide address autocomplete and a structured address value rather than relying only on free-form text.
- Enforce sensible field lengths, allowlists, file type checks, and a 5 MB image limit in the browser.
- Avoid unsafe HTML insertion and keep user content inert in the UI.
- Submit through a Basin endpoint from the static site.
- Show a dedicated submitted state and replace the current history entry so the browser Back button does not return to a completed form.
- Include one generated submission ID in the Basin submission and confirmation UI.
- Keep the destination email and Basin endpoint out of the visible copy and easy to configure.

## Non-goals

- This is not a replacement for server-side validation or malware scanning. Basin remains the system of record and email delivery layer.
- No authentication, admin dashboard, or local submission history.
- No attempt to make a browser-exposed endpoint secret; Basin's domain restrictions, spam controls, and endpoint configuration provide the boundary.

## Constraints

- The repository is a static HTML/CSS/JavaScript site with no build system or backend.
- The referenced Claude artifact is not accessible from the current tool session, so the form's exact field labels and ordering must follow any supplied artifact screenshot/markup when available; otherwise use the closest content already present in the project.
- The Basin endpoint and notification email are external configuration supplied by the user.
- Address autocomplete will use Google's Places Autocomplete widget with a browser key restricted to this site's domain and only the required Maps/Places APIs. The implementation should isolate this behind a small adapter so the provider can be changed without rewriting form logic.

## Approaches considered

### Basin-hosted form endpoint from static JavaScript — selected

Keep the site static and submit a `FormData` payload to Basin. Use client-side validation for immediate feedback, a honeypot and timing check for low-effort spam reduction, and Basin's own domain/spam controls for the authoritative intake boundary. This is the best fit because it keeps hosting simple while supporting file uploads and email notifications.

### Custom serverless endpoint

Would provide stronger control over validation, IDs, upload scanning, and rate limiting, but adds deployment, secrets, and maintenance that are disproportionate to a single personal-use form.

### `mailto:` or browser email SDK

Would avoid a backend account but exposes the destination or public provider configuration, relies on the visitor's mail client, and is unreliable for attachments. It does not meet the desired delivery and abuse-resistance bar.

## Interaction and visual direction

Use a calm editorial form: a compact introduction at the top, a single readable column, generous spacing, and a quiet olive accent inherited from the existing site. The memorable element is a small “ready to send” status panel that changes to the unique submission ID after success. Keep the rest restrained so the fields remain the focus.

```text
  [site name / back link]

  Help us get the details right.
  A short, human explanation of what the form is for.

  ┌──────────────────────────────────────┐
  │ Contact details                       │
  │ [name              ] [email          ]│
  │ Address                             ▾ │
  │ [street / autocomplete suggestion]   │
  │ [city] [state] [postal code]          │
  │ [message / details                  ] │
  │ [image dropzone / preview]            │
  │                         [Send form]   │
  └──────────────────────────────────────┘

  Private note: required fields are marked; image max 5 MB.
```

## Security and data handling

- Use `maxlength`, input types, and explicit JavaScript validators for every field.
- Trim and normalize values before submission; reject control characters and unexpected oversized payloads.
- Use `textContent` for all user-derived confirmation copy.
- Accept only explicitly supported image MIME types, enforce 5 MB before upload, and create object URLs only for local previews, revoking them on replacement/unmount.
- Include a hidden honeypot and minimum-fill-time check, but do not treat them as the only protection.
- Generate the client-side ID with `crypto.randomUUID()` and submit it as a normal field; Basin/email should reference the exact same value.
- Disable the submit button during upload, handle non-2xx responses, and never display raw provider error bodies.
- Use `history.replaceState(null, '', '/water_form?submitted=<id>')` only after a confirmed successful Basin response, then render the submitted state. On initial load, a submitted query should show the submitted state rather than the form.
- Keep endpoint and address-provider configuration in a small clearly marked config block; do not put any private API secret in client code.

## Remaining builder calls

- Select the exact Basin form endpoint and destination notification email once supplied.
- Create and restrict a Google Maps browser key, then wire it into the address autocomplete adapter.
- Match the exact field set from the artifact if the user supplies a screenshot or markup; otherwise implement the conservative field set shown above.
