# Water Form Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a polished `/water_form` page that validates and submits personal-use form data and one image to Basin, then shows a non-repeatable confirmation state with a shared unique ID.

**Architecture:** Keep the existing static site architecture. Add a dedicated HTML page, page-specific CSS, and a small JavaScript controller that owns validation, address suggestions, preview state, Basin submission, and post-submit history replacement. Basin remains the delivery boundary; no private secret is placed in browser code.

**Tech Stack:** Semantic HTML, CSS, vanilla JavaScript, Basin form endpoint, browser `crypto.randomUUID()`, browser `fetch()`/`FormData`.

**Spec:** `docs/superpowers/specs/2026-12-02-water-form-design.md`

## Global Constraints

- The site remains a static HTML/CSS/JavaScript site with no build system or backend.
- The image limit is 5 MB and only explicitly supported image MIME types are accepted.
- User-derived text is rendered with `textContent`, never interpolated as HTML.
- Submit only after client-side validation passes; disable submit while the request is active.
- Use `crypto.randomUUID()` and include the same ID in the Basin payload and confirmation state.
- After confirmed success, call `history.replaceState()` so Back does not return to the completed form.
- Basin endpoint: `https://usebasin.com/f/6d1ec4bfb554`.
- Basin notification email: `andrewmbianco@protonmail.com` is configured in Basin, not embedded as a client-side secret.
- Address autocomplete uses Google's Places Autocomplete widget with a browser key restricted by HTTP referrer and API.

## Review Focus

- Oversized or non-image upload: reject before network submission and show a field-level error — Task 2.
- Malicious-looking text or markup: keep it inert in confirmation/error UI — Task 2.
- Direct load of `/water_form?submitted=<id>`: show submitted state without allowing an accidental blank resubmission — Task 3.
- Basin error or timeout: restore the button and preserve entered values with an actionable message — Task 3.
- Keyboard/mobile use: visible focus, labels, responsive layout, and reduced-motion behavior — Task 1.

### Task 1: Build the form page and visual system

**Files:**
- Create: `water_form/index.html`
- Create: `water_form/style.css`

**Interfaces:**
- Produces semantic form controls with stable IDs/names expected by the JavaScript controller: `fullName`, `email`, `phone`, `address`, `city`, `state`, `postalCode`, `details`, `image`, `website` (honeypot), `submissionId`.
- Exposes `#water-form`, `#form-status`, `#image-preview`, `#submit-button`, and `#success-state` hooks.

- [ ] Create the HTML document with the site's existing font treatment, accessible labels, required markers, field help text, error containers, image preview area, honeypot field, and submit/success regions.
- [ ] Create page-scoped CSS for a single-column editorial form, responsive two-column contact/address rows, visible keyboard focus, high-contrast states, loading state, error state, and reduced motion.
- [ ] Verify the page renders directly from the repo and that every control is reachable and understandable without JavaScript.

### Task 2: Add validation, sanitization, image handling, and address suggestions

**Files:**
- Create: `water_form/app.js`

**Interfaces:**
- `normalizeText(value: string, maxLength: number): string`
- `validateForm(form: HTMLFormElement): { valid: boolean; errors: Record<string, string> }`
- `validateImage(file: File | undefined): string | null`
- `createSubmissionId(): string`

- [ ] Implement normalization that trims, collapses repeated whitespace, removes control characters, and caps lengths before payload construction.
- [ ] Implement field rules: name 2–80 chars, email 5–254 chars with browser email validation, phone 7–30 chars, address 3–160 chars, city 2–80 chars, state 2–80 chars, postal code 3–20 chars, details 0–2,000 chars.
- [ ] Implement image validation for `image/jpeg`, `image/png`, `image/webp`, and `image/gif`, rejecting files over `5 * 1024 * 1024` bytes with a clear message; render previews with an object URL and revoke replaced URLs.
- [ ] Add a Google Places Autocomplete widget adapter using a public browser key restricted to this site's domain; keep manual entry available if the Google script/key is unavailable and never block a valid manually entered address.
- [ ] Add low-effort abuse checks: honeypot rejection and a minimum fill duration before submission.
- [ ] Verify invalid text lengths, control characters, image types, and image sizes produce field errors without a network request.

### Task 3: Submit to Basin and implement the success flow

**Files:**
- Modify: `water_form/app.js`

**Interfaces:**
- `submitToBasin(payload: FormData): Promise<void>` posts to `https://usebasin.com/f/6d1ec4bfb554` and throws a user-safe error for non-2xx responses.
- `showSuccess(submissionId: string): void` updates the success region and replaces the current history entry with `/water_form?submitted=<id>`.

- [ ] Build a normalized `FormData` payload, add the generated `submissionId`, and append the image only after validation succeeds.
- [ ] Submit with `fetch()` and `FormData` without manually setting the multipart content type; handle non-2xx and network failures without exposing provider response bodies.
- [ ] Disable the submit button while pending, then restore it on failure while preserving the user's inputs.
- [ ] On success, replace the form view with a confirmation containing the exact submission ID, call `history.replaceState(null, '', '/water_form?submitted=' + encodeURIComponent(id))`, and update `document.title`.
- [ ] On initial load with a valid `submitted` query parameter, render only the success state and do not initialize an empty submission flow.
- [ ] Verify success, failure, duplicate-click, refresh, and Back-button behavior in a browser using Basin's endpoint and a small test image.

### Task 4: Final verification and handoff

**Files:**
- Modify: `docs/superpowers/specs/2026-12-02-water-form-design.md` only if implementation decisions change.

- [ ] Run a static syntax check with `node --check water_form/app.js`.
- [ ] Inspect the git diff for accidental secrets, unsafe HTML insertion, missing labels, and unrelated changes.
- [ ] Verify the final page at `/water_form/` and report the remaining setup item: add the restricted Google Maps browser key and confirm Basin's notification email.
