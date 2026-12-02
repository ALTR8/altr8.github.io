(function () {
  'use strict';

  const BASIN_ENDPOINT = 'https://usebasin.com/f/6d1ec4bfb554';
  const DRAFT_KEY = 'site-water-check-draft-v1';
  const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
  const MAX_PHOTOS = 2;
  const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
  const MAX_LENGTHS = {
    siteName: 120, address: 180, latitude: 24, longitude: 24, date: 10, recordedBy: 100,
    waterFountains: 120, hoseBibs: 120, curbBoxes: 120, hotBox: 30, pit: 10, hoseBibNotes: 1200,
    serviceSize: 30, serviceSizeOther: 40, serviceIn: 30, serviceInOther: 80, wmSize: 30, wmSizeOther: 40, wmSerial: 100, nsfRating: 80, meterUnions: 30,
    backflowSize: 30, backflowSizeOther: 40, backflowMake: 160, backflowSerial: 100, backflowLocation: 160, curbValveLocation: 160, curbValveSecured: 30,
    followUp: 2000
  };

  function normalizeText(value, maxLength) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
  }

  function validateImage(file) {
    if (!file) return null;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return 'Please choose a JPG, PNG, WEBP, or GIF image.';
    if (file.size > MAX_IMAGE_BYTES) return 'That photo is too large. Please choose one under 3 MB.';
    return null;
  }

  function createSubmissionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 16);
  }

  function validateForm(form, photos) {
    const data = new FormData(form);
    const errors = {};
    const values = {};
    Object.keys(MAX_LENGTHS).forEach((key) => { values[key] = normalizeText(data.get(key), MAX_LENGTHS[key]); });
    ['siteName', 'address', 'date', 'recordedBy'].forEach((key) => { if (!values[key]) errors[key] = 'Please complete this field.'; });
    ['waterFountains', 'hoseBibs', 'curbBoxes'].forEach((key) => { if (values[key] && !/^\d{1,4}$/.test(values[key])) errors[key] = 'Enter a whole number from 0 to 9,999.'; });
    if (values.latitude && !/^-?\d{1,3}(?:\.\d+)?(?:\s*[NS])?$/i.test(values.latitude)) errors.latitude = 'Use a latitude such as 41.123456.';
    if (values.longitude && !/^-?\d{1,3}(?:\.\d+)?(?:\s*[EW])?$/i.test(values.longitude)) errors.longitude = 'Use a longitude such as 73.123456.';
    if (photos.some((entry) => validateImage(entry.file))) errors.photos = 'Remove any unsupported or oversized photos.';
    if (photos.length > MAX_PHOTOS) errors.photos = `Please choose no more than ${MAX_PHOTOS} photos.`;
    if (normalizeText(data.get('website'), 100)) errors.website = 'Please leave this field blank.';
    return { valid: Object.keys(errors).length === 0, errors, values };
  }

  const utils = { normalizeText, validateImage, createSubmissionId, validateForm };
  if (typeof window !== 'undefined') window.WaterFormUtils = utils;
  if (typeof document === 'undefined') return;

  const form = document.getElementById('water-form');
  const successState = document.getElementById('success-state');
  const successId = document.getElementById('success-id');
  const status = document.getElementById('form-status');
  const saveStatus = document.getElementById('save-status');
  const submitButton = document.getElementById('submit-button');
  const addressInput = document.getElementById('address');
  const suggestionBox = document.getElementById('address-suggestions');
  const photoInput = document.getElementById('photos');
  const photoList = document.getElementById('photo-list');
  let searchTimer = null;
  let searchController = null;
  let saveTimer = null;
  const suggestionCache = new Map();
  let photoEntries = [];
  const startedAt = Date.now();

  function setStatus(message) { status.textContent = message; status.hidden = !message; }

  function fieldId(key) { return key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`); }

  function setFieldError(key, message) {
    const input = form.elements[key];
    const error = document.getElementById(`${fieldId(key)}-error`);
    if (input && typeof input.setAttribute === 'function') input.setAttribute('aria-invalid', message ? 'true' : 'false');
    else if (input && typeof input.forEach === 'function') input.forEach((control) => control.setAttribute('aria-invalid', message ? 'true' : 'false'));
    if (error) error.textContent = message || '';
  }

  function showValidationErrors(errors) {
    Object.keys(MAX_LENGTHS).concat(['photos']).forEach((key) => setFieldError(key, errors[key] || ''));
    const first = Object.keys(errors).find((key) => form.elements[key]);
    if (first) form.elements[first].focus();
  }

  function showSuccess(id) {
    setStatus('');
    form.hidden = true;
    document.querySelector('.form-card__topline').hidden = true;
    successId.textContent = id;
    successState.hidden = false;
    document.title = `Submitted · ${id}`;
    history.replaceState(null, '', `/water_form/?submitted=${encodeURIComponent(id)}`);
  }

  function hideSuggestions() { suggestionBox.replaceChildren(); suggestionBox.hidden = true; addressInput.setAttribute('aria-expanded', 'false'); }

  function applySuggestion(feature) {
    const props = feature.properties || {};
    const street = [props.housenumber, props.street || props.name].filter(Boolean).join(' ');
    const fullAddress = [street, props.city || props.town || props.village, props.state, props.postcode].filter(Boolean).join(', ');
    addressInput.value = normalizeText(fullAddress || props.label || '', MAX_LENGTHS.address);
    hideSuggestions();
    saveDraft();
  }

  function showSuggestions(features) {
    suggestionBox.replaceChildren();
    if (!features.length) { hideSuggestions(); return; }
    features.slice(0, 5).forEach((feature, index) => {
      const props = feature.properties || {};
      const label = [props.name, props.city || props.town || props.village, props.state, props.postcode].filter(Boolean).join(', ');
      const option = document.createElement('button');
      option.type = 'button'; option.className = 'suggestion'; option.setAttribute('role', 'option'); option.id = `address-suggestion-${index}`;
      option.textContent = label || 'Address suggestion'; option.addEventListener('click', () => applySuggestion(feature));
      suggestionBox.appendChild(option);
    });
    suggestionBox.hidden = false; addressInput.setAttribute('aria-expanded', 'true');
  }

  async function searchAddresses(query) {
    const cacheKey = query.toLowerCase();
    if (suggestionCache.has(cacheKey)) { showSuggestions(suggestionCache.get(cacheKey)); return; }
    if (searchController) searchController.abort();
    searchController = new AbortController();
    try {
      const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lang=en`, { signal: searchController.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('lookup unavailable');
      const data = await response.json(); const features = Array.isArray(data.features) ? data.features : [];
      suggestionCache.set(cacheKey, features); showSuggestions(features);
    } catch (error) { if (error.name !== 'AbortError') hideSuggestions(); }
  }

  function renderPhotos() {
    photoList.replaceChildren();
    photoEntries.forEach((entry, index) => {
      const row = document.createElement('div'); row.className = 'photo-row';
      const label = document.createElement('span'); label.className = 'photo-name'; label.textContent = entry.file.name;
      const tag = document.createElement('input'); tag.type = 'text'; tag.maxLength = 80; tag.placeholder = 'Photo tag'; tag.value = entry.tag; tag.setAttribute('aria-label', `Tag for ${entry.file.name}`);
      tag.addEventListener('input', () => { entry.tag = normalizeText(tag.value, 80); saveDraft(); });
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'photo-remove'; remove.textContent = 'Remove'; remove.addEventListener('click', () => { photoEntries.splice(index, 1); renderPhotos(); });
      row.append(label, tag, remove); photoList.appendChild(row);
    });
  }

  function handlePhotos() {
    const selected = Array.from(photoInput.files || []);
    const existing = new Set(photoEntries.map((entry) => `${entry.file.name}:${entry.file.size}:${entry.file.lastModified}`));
    const next = selected
      .filter((file) => !existing.has(`${file.name}:${file.size}:${file.lastModified}`))
      .map((file) => ({ file, tag: '' }));
    photoEntries = photoEntries.concat(next);
    photoInput.value = '';
    renderPhotos();
    const error = photoEntries.length > MAX_PHOTOS ? `Please choose no more than ${MAX_PHOTOS} photos.` : photoEntries.map((entry) => validateImage(entry.file)).find(Boolean);
    setFieldError('photos', error || '');
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const values = {};
      Object.keys(MAX_LENGTHS).forEach((key) => { if (form.elements[key]) values[key] = normalizeText(form.elements[key].value, MAX_LENGTHS[key]); });
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(values)); saveStatus.textContent = `Saved on this device · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; } catch (error) { saveStatus.textContent = 'Draft saving unavailable'; }
    }, 300);
  }

  function restoreDraft() {
    try {
      const values = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
      Object.keys(values).forEach((key) => { if (form.elements[key]) form.elements[key].value = values[key]; });
      if (Object.keys(values).length) saveStatus.textContent = 'Draft restored from this device';
    } catch (error) { saveStatus.textContent = 'Draft saving unavailable'; }
  }

  function updateOtherInput(select) {
    const target = document.getElementById(select.dataset.otherTarget);
    if (!target) return;
    target.hidden = select.value !== 'Other';
    target.disabled = select.value !== 'Other';
    if (select.value !== 'Other') target.value = '';
  }

  async function submitToBasin(payload) {
    if (window.location.protocol === 'file:') {
      const error = new Error('The form is being previewed from a local file.');
      error.code = 'LOCAL_FILE';
      throw error;
    }
    const response = await fetch(BASIN_ENDPOINT, { method: 'POST', body: payload, headers: { Accept: 'application/json' } });
    if (!response.ok) {
      const error = new Error(`Basin returned ${response.status}`);
      error.code = 'BASIN_REJECTED';
      throw error;
    }
  }

  function initializeSubmittedState() {
    const id = new URLSearchParams(window.location.search).get('submitted');
    if (!id || !/^[0-9a-f]{16}$/i.test(id)) return false;
    showSuccess(id); return true;
  }

  if (!initializeSubmittedState()) {
    restoreDraft();
    form.addEventListener('input', saveDraft); form.addEventListener('change', saveDraft);
    form.querySelectorAll('select[data-other-target]').forEach((select) => { select.addEventListener('change', () => updateOtherInput(select)); updateOtherInput(select); });
    photoInput.addEventListener('change', handlePhotos);
    addressInput.addEventListener('input', () => { clearTimeout(searchTimer); const query = normalizeText(addressInput.value, MAX_LENGTHS.address); if (query.length < 3) { hideSuggestions(); return; } searchTimer = setTimeout(() => searchAddresses(query), 500); });
    addressInput.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideSuggestions(); });
    document.addEventListener('click', (event) => { if (!event.target.closest('.address-search')) hideSuggestions(); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); setStatus('');
      const result = validateForm(form, photoEntries); showValidationErrors(result.errors);
      if (!result.valid) return;
      if (Date.now() - startedAt < 700) { setStatus('Please take a moment to review the check, then try again.'); return; }
      const id = createSubmissionId(); const payload = new FormData();
      Object.keys(result.values).forEach((key) => payload.append(key, result.values[key]));
      payload.append('submissionId', id);
      photoEntries.forEach((entry, index) => { payload.append('attachments[]', entry.file, entry.file.name); payload.append(`photo_${index + 1}_tag`, entry.tag); });
      submitButton.disabled = true; submitButton.setAttribute('aria-busy', 'true');
      try { await submitToBasin(payload); localStorage.removeItem(DRAFT_KEY); showSuccess(id); }
      catch (error) {
        console.error('Water check submission failed', error);
        const message = error.code === 'LOCAL_FILE'
          ? 'This local preview cannot submit. Open the deployed form at https://abianco.com/water_form/ and try again.'
          : error.code === 'BASIN_REJECTED'
            ? 'Basin rejected this check. Confirm the Basin form is active and that its notification email is configured.'
            : 'We could not reach the submission service. Check your connection and try again.';
        setStatus(message); submitButton.disabled = false; submitButton.removeAttribute('aria-busy');
      }
    });
  }
})();
