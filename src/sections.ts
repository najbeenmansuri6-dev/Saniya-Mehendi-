import {
  BRAND,
  DesignDef,
  ReviewDef,
  buildWhatsAppBookingUrl,
} from './data';
import { OvalNode } from './oval';

export type NavTarget = 'categories' | 'products' | 'about' | 'reviews' | 'booking' | 'contact';

export function buildFooter(onNav: (target: NavTarget) => void): HTMLElement {
  const footer = document.createElement('footer');
  footer.className = 'orvel-footer';

  const top = document.createElement('div');
  top.className = 'orvel-footer-top';

  const left = document.createElement('div');
  const brand = document.createElement('div');
  brand.className = 'orvel-footer-brand';
  brand.textContent = BRAND.name;
  const tagline = document.createElement('p');
  tagline.className = 'orvel-footer-tagline';
  tagline.textContent = '"Making every celebration more beautiful, one design at a time."';
  left.appendChild(brand);
  left.appendChild(tagline);

  const meta = document.createElement('div');
  meta.className = 'orvel-footer-meta';
  const loc = document.createElement('div');
  loc.textContent = BRAND.locationShort;
  const wa = document.createElement('div');
  const waLink = document.createElement('a');
  waLink.href = BRAND.whatsappUrl;
  waLink.target = '_blank';
  waLink.rel = 'noopener noreferrer';
  waLink.textContent = `WHATSAPP: ${BRAND.whatsappDisplay}`;
  wa.appendChild(waLink);
  const ig = document.createElement('div');
  const igLink = document.createElement('a');
  igLink.href = BRAND.instagramUrl;
  igLink.target = '_blank';
  igLink.rel = 'noopener noreferrer';
  igLink.textContent = `INSTAGRAM: ${BRAND.instagramHandle}`;
  ig.appendChild(igLink);
  meta.appendChild(loc);
  meta.appendChild(wa);
  meta.appendChild(ig);

  top.appendChild(left);
  top.appendChild(meta);

  const nav = document.createElement('nav');
  nav.className = 'orvel-footer-nav';
  nav.setAttribute('aria-label', 'Footer navigation');
  const links: Array<{ label: string; target: NavTarget }> = [
    { label: 'HOME', target: 'categories' },
    { label: 'GALLERY', target: 'products' },
    { label: 'ABOUT', target: 'about' },
    { label: 'REVIEWS', target: 'reviews' },
    { label: 'BOOK NOW', target: 'booking' },
    { label: 'CONTACT', target: 'contact' },
  ];
  links.forEach(({ label, target }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'orvel-footer-link';
    b.textContent = label;
    b.addEventListener('click', () => onNav(target));
    nav.appendChild(b);
  });

  const copy = document.createElement('div');
  copy.className = 'orvel-footer-copy';
  copy.textContent = '© 2026 SANIYA MEHENDI ART. ALL RIGHTS RESERVED.';

  footer.appendChild(top);
  footer.appendChild(nav);
  footer.appendChild(copy);
  return footer;
}

// --- Booking View ---
export interface BookingViewHandle {
  el: HTMLElement;
  scrollEl: HTMLElement;
  setPreferredDesign: (name: string) => void;
  destroy: () => void;
}

export function createBookingView(opts: {
  showcaseDesign: DesignDef;
  onNav: (target: NavTarget) => void;
  isTouchMode: () => boolean;
}): BookingViewHandle {
  const el = document.createElement('section');
  el.className = 'orvel-view';
  el.dataset.view = 'booking';
  el.setAttribute('aria-label', 'Book your appointment');

  const scrollEl = document.createElement('div');
  scrollEl.className = 'orvel-page-scroll orvel-scroll';

  const inner = document.createElement('div');
  inner.className = 'orvel-page-inner';

  const head = document.createElement('div');
  head.className = 'orvel-page-head';
  const kicker = document.createElement('div');
  kicker.className = 'orvel-page-kicker';
  kicker.textContent = 'APPOINTMENT INQUIRY';
  const h = document.createElement('h1');
  h.className = 'orvel-page-heading';
  h.textContent = "LET'S MAKE YOUR SPECIAL DAY BEAUTIFUL";
  const desc = document.createElement('p');
  desc.className = 'orvel-page-desc';
  desc.textContent = '"Make your celebrations unforgettable with beautiful, detailed Mehendi artistry."';
  head.appendChild(kicker);
  head.appendChild(h);
  head.appendChild(desc);

  const twoCol = document.createElement('div');
  twoCol.className = 'orvel-two-col';

  const form = document.createElement('form');
  form.className = 'orvel-form';
  form.noValidate = true;

  const makeField = (label: string, control: HTMLElement, full = false) => {
    const f = document.createElement('div');
    f.className = full ? 'orvel-field is-full' : 'orvel-field';
    const l = document.createElement('label');
    l.className = 'orvel-label';
    l.textContent = label;
    if (control.id) l.htmlFor = control.id;
    f.appendChild(l);
    f.appendChild(control);
    return f;
  };

  const nameInput = document.createElement('input');
  nameInput.id = 'sma-name';
  nameInput.type = 'text';
  nameInput.className = 'orvel-input';
  nameInput.placeholder = 'Your full name';
  nameInput.required = true;

  const phoneInput = document.createElement('input');
  phoneInput.id = 'sma-phone';
  phoneInput.type = 'tel';
  phoneInput.className = 'orvel-input';
  phoneInput.placeholder = 'Your WhatsApp number';
  phoneInput.required = true;

  const eventSelect = document.createElement('select');
  eventSelect.id = 'sma-event';
  eventSelect.className = 'orvel-select';
  ['Bridal Mehendi', 'Engagement', 'Wedding', 'Festival', 'Party', 'Other'].forEach((opt) => {
    const o = document.createElement('option');
    o.value = opt;
    o.textContent = opt;
    eventSelect.appendChild(o);
  });

  const dateInput = document.createElement('input');
  dateInput.id = 'sma-date';
  dateInput.type = 'date';
  dateInput.className = 'orvel-input';
  dateInput.required = true;

  const locationInput = document.createElement('input');
  locationInput.id = 'sma-location';
  locationInput.type = 'text';
  locationInput.className = 'orvel-input';
  locationInput.placeholder = 'Area / Venue in Ahmedabad or city';

  const styleInput = document.createElement('input');
  styleInput.id = 'sma-style';
  styleInput.type = 'text';
  styleInput.className = 'orvel-input';
  styleInput.placeholder = 'e.g. Royal Dulhan, Arabic, Minimal';

  const notesInput = document.createElement('textarea');
  notesInput.id = 'sma-notes';
  notesInput.className = 'orvel-textarea';
  notesInput.placeholder = 'Number of guests, custom motifs, preferred timing, etc.';

  form.appendChild(makeField('FULL NAME *', nameInput));
  form.appendChild(makeField('WHATSAPP NUMBER *', phoneInput));
  form.appendChild(makeField('EVENT TYPE', eventSelect));
  form.appendChild(makeField('EVENT DATE *', dateInput));
  form.appendChild(makeField('EVENT LOCATION', locationInput));
  form.appendChild(makeField('PREFERRED MEHENDI STYLE', styleInput));
  form.appendChild(makeField('ADDITIONAL REQUIREMENTS', notesInput, true));

  const actionWrap = document.createElement('div');
  actionWrap.className = 'orvel-field is-full';

  const errorEl = document.createElement('div');
  errorEl.className = 'orvel-form-error';
  errorEl.style.display = 'none';

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'orvel-pill-primary';
  submitBtn.style.alignSelf = 'flex-start';
  submitBtn.style.minHeight = '46px';
  submitBtn.style.padding = '0 32px';
  submitBtn.textContent = 'SUBMIT BOOKING REQUEST';

  const noteEl = document.createElement('p');
  noteEl.className = 'orvel-form-note';
  noteEl.textContent = `Your request is saved as PENDING and assigned a Booking ID. You can also send your details directly on WhatsApp (${BRAND.whatsappDisplay}).`;

  const waReady = document.createElement('div');
  waReady.className = 'orvel-wa-ready';
  waReady.style.display = 'none';

  const bookingIdBox = document.createElement('div');
  bookingIdBox.className = 'orvel-booking-id-box';
  const bookingIdLabel = document.createElement('div');
  bookingIdLabel.className = 'orvel-label';
  bookingIdLabel.textContent = 'REQUEST RECEIVED · STATUS: PENDING';
  const bookingIdValue = document.createElement('div');
  bookingIdValue.className = 'orvel-booking-id-value';
  const bookingIdHint = document.createElement('p');
  bookingIdHint.className = 'orvel-form-note';
  bookingIdHint.textContent = 'Please save this Booking ID to check your appointment status below using your WhatsApp number.';
  bookingIdBox.appendChild(bookingIdLabel);
  bookingIdBox.appendChild(bookingIdValue);
  bookingIdBox.appendChild(bookingIdHint);

  const waReadyLink = document.createElement('a');
  waReadyLink.className = 'orvel-pill-outline';
  waReadyLink.style.alignSelf = 'flex-start';
  waReadyLink.target = '_blank';
  waReadyLink.rel = 'noopener noreferrer';
  waReadyLink.textContent = 'OPEN WHATSAPP MESSAGE';

  waReady.appendChild(bookingIdBox);
  waReady.appendChild(waReadyLink);

  actionWrap.appendChild(errorEl);
  actionWrap.appendChild(submitBtn);
  actionWrap.appendChild(noteEl);
  actionWrap.appendChild(waReady);
  form.appendChild(actionWrap);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const eventDate = dateInput.value.trim();
    const location = locationInput.value.trim() || 'To be confirmed';
    const preferredStyle = styleInput.value.trim() || 'Open to recommendation';
    const notes = notesInput.value.trim();

    if (!name || !phone || !eventDate) {
      errorEl.textContent = 'Please enter your full name, WhatsApp number, and event date.';
      errorEl.style.display = 'block';
      waReady.style.display = 'none';
      return;
    }

    errorEl.style.display = 'none';
    submitBtn.disabled = true;
    const origText = submitBtn.textContent;
    submitBtn.textContent = 'SAVING REQUEST...';

    try {
      const resp = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name,
          whatsapp_number: phone,
          event_type: eventSelect.value,
          event_date: eventDate,
          event_location: location,
          preferred_design: preferredStyle,
          additional_requirements: notes,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!resp.ok || !data.id) {
        errorEl.textContent = data.error || 'Could not save your booking request. Please try again.';
        errorEl.style.display = 'block';
        waReady.style.display = 'none';
        return;
      }

      const url = buildWhatsAppBookingUrl({
        bookingId: data.id,
        name,
        phone,
        eventType: eventSelect.value,
        eventDate,
        location,
        preferredStyle,
        notes,
      });

      bookingIdValue.textContent = `BOOKING ID: ${data.id}`;
      waReadyLink.href = url;
      waReady.style.display = 'flex';

      // Pre-fill status checker for immediate convenience
      statusIdInput.value = data.id;
      statusPhoneInput.value = phone;

      form.reset();
      styleInput.value = '';
    } catch {
      errorEl.textContent = 'Network error while saving booking. Please check your connection and try again.';
      errorEl.style.display = 'block';
      waReady.style.display = 'none';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = origText;
    }
  });

  // Right showcase oval (preserves live coin-flip & curved text!)
  const showcase = document.createElement('div');
  showcase.className = 'orvel-oval-showcase';
  const frame = document.createElement('div');
  frame.className = 'orvel-oval-showcase-frame';
  const oval = new OvalNode({
    design: opts.showcaseDesign,
    showLabel: true,
    showFamily: true,
    labelPlacement: 'below',
    isTouchMode: opts.isTouchMode,
    onClick: () => opts.onNav('products'),
  });
  frame.appendChild(oval.el);
  showcase.appendChild(frame);

  const layoutOval = () => {
    const r = frame.getBoundingClientRect();
    const w = r.width || 320;
    const h = r.height || 468;
    oval.setGeometry({
      cx: w / 2,
      cy: h / 2,
      w,
      h,
      nameGap: 14,
      nameFontSize: Math.max(16, Math.round(w * 0.072)),
      familyFontSize: 11,
      labelFontSize: 11,
      labelOffset: 20,
      labelPlacement: 'below',
    });
  };
  requestAnimationFrame(layoutOval);
  window.addEventListener('resize', layoutOval);

  twoCol.appendChild(form);
  twoCol.appendChild(showcase);

  // --- Check Your Booking Status Section ---
  const statusSection = document.createElement('section');
  statusSection.className = 'orvel-status-section';
  statusSection.setAttribute('aria-label', 'Check your booking status');

  const statusHead = document.createElement('div');
  statusHead.className = 'orvel-page-head';
  const statusKicker = document.createElement('div');
  statusKicker.className = 'orvel-page-kicker';
  statusKicker.textContent = 'APPOINTMENT TRACKER';
  const statusHeading = document.createElement('h2');
  statusHeading.className = 'orvel-status-heading';
  statusHeading.textContent = 'CHECK YOUR BOOKING STATUS';
  const statusDesc = document.createElement('p');
  statusDesc.className = 'orvel-page-desc';
  statusDesc.textContent = 'Enter your Booking ID and the WhatsApp number used during booking to view your current appointment status.';
  statusHead.appendChild(statusKicker);
  statusHead.appendChild(statusHeading);
  statusHead.appendChild(statusDesc);

  const statusForm = document.createElement('form');
  statusForm.className = 'orvel-form';
  statusForm.noValidate = true;

  const statusIdInput = document.createElement('input');
  statusIdInput.id = 'sma-status-id';
  statusIdInput.type = 'text';
  statusIdInput.className = 'orvel-input';
  statusIdInput.placeholder = 'e.g. SMA-1001';
  statusIdInput.required = true;

  const statusPhoneInput = document.createElement('input');
  statusPhoneInput.id = 'sma-status-phone';
  statusPhoneInput.type = 'tel';
  statusPhoneInput.className = 'orvel-input';
  statusPhoneInput.placeholder = 'Your WhatsApp number';
  statusPhoneInput.required = true;

  statusForm.appendChild(makeField('BOOKING ID *', statusIdInput));
  statusForm.appendChild(makeField('WHATSAPP NUMBER *', statusPhoneInput));

  const statusActionWrap = document.createElement('div');
  statusActionWrap.className = 'orvel-field is-full';

  const statusError = document.createElement('div');
  statusError.className = 'orvel-form-error';
  statusError.style.display = 'none';

  const statusBtn = document.createElement('button');
  statusBtn.type = 'submit';
  statusBtn.className = 'orvel-pill-primary';
  statusBtn.style.alignSelf = 'flex-start';
  statusBtn.style.minHeight = '44px';
  statusBtn.style.padding = '0 30px';
  statusBtn.textContent = 'CHECK STATUS';

  const statusResult = document.createElement('div');
  statusResult.style.display = 'none';

  statusActionWrap.appendChild(statusError);
  statusActionWrap.appendChild(statusBtn);
  statusActionWrap.appendChild(statusResult);
  statusForm.appendChild(statusActionWrap);

  statusForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bookingId = statusIdInput.value.trim().toUpperCase();
    const whatsappNumber = statusPhoneInput.value.trim();

    if (!bookingId || !whatsappNumber) {
      statusError.textContent = 'Please enter both your Booking ID and WhatsApp number.';
      statusError.style.display = 'block';
      statusResult.style.display = 'none';
      return;
    }

    statusError.style.display = 'none';
    statusBtn.disabled = true;
    statusBtn.textContent = 'CHECKING...';

    try {
      const resp = await fetch('/api/bookings/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, whatsappNumber }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        booking?: {
          id: string;
          status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
          customer_name: string;
          event_type: string;
          event_date: string;
          event_location: string;
          preferred_design: string;
        };
      };

      if (!resp.ok || !data.booking) {
        statusError.textContent = data.error || 'No booking found matching those details.';
        statusError.style.display = 'block';
        statusResult.style.display = 'none';
        return;
      }

      const b = data.booking;
      const statusClass =
        b.status === 'CONFIRMED'
          ? 'is-confirmed'
          : b.status === 'CANCELLED'
            ? 'is-cancelled'
            : 'is-pending';
      const statusMessage =
        b.status === 'CONFIRMED'
          ? 'Great news! Your Mehendi appointment has been confirmed. We look forward to making your occasion special.'
          : b.status === 'CANCELLED'
            ? 'Unfortunately, your appointment could not be confirmed. Please contact us on WhatsApp for further assistance.'
            : 'Your Mehendi booking request has been received. Saniya will confirm your appointment shortly.';

      statusResult.textContent = '';
      const card = document.createElement('div');
      card.className = `orvel-status-card ${statusClass}`;

      const badge = document.createElement('div');
      badge.className = 'orvel-status-badge';
      badge.textContent = `STATUS: ${b.status}`;

      const msg = document.createElement('p');
      msg.className = 'orvel-status-message';
      msg.textContent = statusMessage;

      const meta = document.createElement('div');
      meta.className = 'orvel-status-meta';
      const addMeta = (k: string, v: string) => {
        const line = document.createElement('div');
        line.textContent = `${k}: ${v}`;
        meta.appendChild(line);
      };
      addMeta('BOOKING ID', b.id);
      addMeta('NAME', b.customer_name);
      addMeta('EVENT', b.event_type);
      addMeta('EVENT DATE', b.event_date);
      addMeta('LOCATION', b.event_location);
      addMeta('DESIGN', b.preferred_design);

      card.appendChild(badge);
      card.appendChild(msg);
      card.appendChild(meta);

      if (b.status === 'CANCELLED') {
        const waHelp = document.createElement('a');
        waHelp.className = 'orvel-pill-outline';
        waHelp.style.alignSelf = 'flex-start';
        waHelp.href = `${BRAND.whatsappUrl}?text=${encodeURIComponent(`Hello Saniya Mehendi Art, I am inquiring about my cancelled booking ${b.id}.`)}`;
        waHelp.target = '_blank';
        waHelp.rel = 'noopener noreferrer';
        waHelp.textContent = 'CONTACT ON WHATSAPP';
        card.appendChild(waHelp);
      }

      statusResult.appendChild(card);
      statusResult.style.display = 'block';
    } catch {
      statusError.textContent = 'Unable to check booking status right now. Please try again.';
      statusError.style.display = 'block';
      statusResult.style.display = 'none';
    } finally {
      statusBtn.disabled = false;
      statusBtn.textContent = 'CHECK STATUS';
    }
  });

  statusSection.appendChild(statusHead);
  statusSection.appendChild(statusForm);

  inner.appendChild(head);
  inner.appendChild(twoCol);
  inner.appendChild(statusSection);
  inner.appendChild(buildFooter(opts.onNav));
  scrollEl.appendChild(inner);
  el.appendChild(scrollEl);

  return {
    el,
    scrollEl,
    setPreferredDesign(name: string) {
      styleInput.value = name;
    },
    destroy() {
      window.removeEventListener('resize', layoutOval);
      oval.destroy();
      el.remove();
    },
  };
}

// --- Reviews View ---
export interface ReviewsViewHandle {
  el: HTMLElement;
  scrollEl: HTMLElement;
  destroy: () => void;
}

export function createReviewsView(opts: {
  initialReviews: ReviewDef[];
  onSaveReviews: (reviews: ReviewDef[]) => void;
  onNav: (target: NavTarget) => void;
}): ReviewsViewHandle {
  let reviews = opts.initialReviews.slice();

  const el = document.createElement('section');
  el.className = 'orvel-view';
  el.dataset.view = 'reviews';
  el.setAttribute('aria-label', 'Customer reviews');

  const scrollEl = document.createElement('div');
  scrollEl.className = 'orvel-page-scroll orvel-scroll';

  const inner = document.createElement('div');
  inner.className = 'orvel-page-inner';

  const head = document.createElement('div');
  head.className = 'orvel-page-head';
  const kicker = document.createElement('div');
  kicker.className = 'orvel-page-kicker';
  kicker.textContent = 'CLIENT WORDS · EDITABLE PLACEHOLDERS';
  const h = document.createElement('h1');
  h.className = 'orvel-page-heading';
  h.textContent = 'LOVE FROM OUR CLIENTS';
  const desc = document.createElement('p');
  desc.className = 'orvel-page-desc';
  desc.textContent = '"Every smile, every celebration and every beautiful Mehendi memory means everything to us."';

  const actions = document.createElement('div');
  actions.className = 'orvel-cta-row';
  actions.style.justifyContent = 'flex-start';
  actions.style.marginTop = '8px';

  const addReviewBtn = document.createElement('button');
  addReviewBtn.type = 'button';
  addReviewBtn.className = 'orvel-pill-primary';
  addReviewBtn.textContent = '+ ADD REVIEW';
  const bookBtn = document.createElement('button');
  bookBtn.type = 'button';
  bookBtn.className = 'orvel-pill-outline';
  bookBtn.textContent = 'BOOK YOUR APPOINTMENT';
  bookBtn.addEventListener('click', () => opts.onNav('booking'));
  actions.appendChild(addReviewBtn);
  actions.appendChild(bookBtn);

  head.appendChild(kicker);
  head.appendChild(h);
  head.appendChild(desc);
  head.appendChild(actions);

  const grid = document.createElement('div');
  grid.className = 'orvel-reviews-grid';

  // Inline Add Review Form (hidden until clicked)
  const formWrap = document.createElement('form');
  formWrap.className = 'orvel-form';
  formWrap.style.display = 'none';
  formWrap.style.paddingBottom = '24px';
  formWrap.style.borderBottom = '1px solid var(--divider)';

  const rName = document.createElement('input');
  rName.type = 'text';
  rName.className = 'orvel-input';
  rName.placeholder = 'Client name';
  rName.required = true;

  const rEvent = document.createElement('select');
  rEvent.className = 'orvel-select';
  ['Bridal Mehendi', 'Engagement', 'Arabic Mehendi', 'Festive Mehendi', 'Other'].forEach((v) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = v;
    rEvent.appendChild(o);
  });

  const rRating = document.createElement('select');
  rRating.className = 'orvel-select';
  [5, 4, 3, 2, 1].forEach((n) => {
    const o = document.createElement('option');
    o.value = String(n);
    o.textContent = `${n} Stars`;
    rRating.appendChild(o);
  });

  const rText = document.createElement('textarea');
  rText.className = 'orvel-textarea';
  rText.placeholder = 'Write the client review here...';
  rText.required = true;

  const mkField = (label: string, control: HTMLElement, full = false) => {
    const f = document.createElement('div');
    f.className = full ? 'orvel-field is-full' : 'orvel-field';
    const l = document.createElement('label');
    l.className = 'orvel-label';
    l.textContent = label;
    f.appendChild(l);
    f.appendChild(control);
    return f;
  };

  const saveRow = document.createElement('div');
  saveRow.className = 'orvel-field is-full';
  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.gap = '12px';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'orvel-pill-primary';
  saveBtn.textContent = 'SAVE REVIEW';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'orvel-pill-outline';
  cancelBtn.textContent = 'CANCEL';
  cancelBtn.addEventListener('click', () => {
    formWrap.style.display = 'none';
  });
  btnRow.appendChild(saveBtn);
  btnRow.appendChild(cancelBtn);
  saveRow.appendChild(btnRow);

  formWrap.appendChild(mkField('CLIENT NAME', rName));
  formWrap.appendChild(mkField('EVENT TYPE', rEvent));
  formWrap.appendChild(mkField('RATING', rRating));
  formWrap.appendChild(mkField('REVIEW TEXT', rText, true));
  formWrap.appendChild(saveRow);

  addReviewBtn.addEventListener('click', () => {
    formWrap.style.display = formWrap.style.display === 'none' ? 'grid' : 'none';
  });

  const renderReviews = () => {
    grid.innerHTML = '';
    reviews.forEach((rev) => {
      const card = document.createElement('article');
      card.className = 'orvel-review-card';

      const stars = document.createElement('div');
      stars.className = 'orvel-review-stars';
      stars.setAttribute('aria-label', `${rev.rating} out of 5 stars`);
      stars.textContent = '★'.repeat(rev.rating) + '☆'.repeat(Math.max(0, 5 - rev.rating));

      const txt = document.createElement('p');
      txt.className = 'orvel-review-text';
      txt.textContent = rev.text;

      const meta = document.createElement('div');
      meta.className = 'orvel-review-meta';
      const author = document.createElement('div');
      author.className = 'orvel-review-author';
      author.textContent = rev.name;
      const type = document.createElement('div');
      type.className = 'orvel-review-type';
      type.textContent = rev.eventType;
      meta.appendChild(author);
      meta.appendChild(type);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'orvel-remove-btn';
      remove.textContent = rev.isPlaceholder ? 'REMOVE SAMPLE' : 'DELETE';
      remove.addEventListener('click', () => {
        reviews = reviews.filter((item) => item.id !== rev.id);
        opts.onSaveReviews(reviews);
        renderReviews();
      });

      card.appendChild(stars);
      card.appendChild(txt);
      card.appendChild(meta);
      card.appendChild(remove);
      grid.appendChild(card);
    });
  };

  formWrap.addEventListener('submit', (e) => {
    e.preventDefault();
    const nm = rName.value.trim();
    const tx = rText.value.trim();
    if (!nm || !tx) return;
    reviews.unshift({
      id: `rev-${Date.now()}`,
      name: nm.toUpperCase(),
      rating: Number(rRating.value) || 5,
      text: tx,
      eventType: rEvent.value.toUpperCase(),
      isPlaceholder: false,
    });
    opts.onSaveReviews(reviews);
    rName.value = '';
    rText.value = '';
    formWrap.style.display = 'none';
    renderReviews();
  });

  renderReviews();

  const note = document.createElement('p');
  note.className = 'orvel-form-note';
  note.textContent = 'Note: Sample cards above are clearly marked placeholders until genuine client reviews are added.';

  inner.appendChild(head);
  inner.appendChild(formWrap);
  inner.appendChild(grid);
  inner.appendChild(note);
  inner.appendChild(buildFooter(opts.onNav));
  scrollEl.appendChild(inner);
  el.appendChild(scrollEl);

  return {
    el,
    scrollEl,
    destroy() {
      el.remove();
    },
  };
}

// --- About View ---
export interface AboutViewHandle {
  el: HTMLElement;
  scrollEl: HTMLElement;
  destroy: () => void;
}

export function createAboutView(opts: {
  artistDesign: DesignDef;
  onNav: (target: NavTarget) => void;
  isTouchMode: () => boolean;
}): AboutViewHandle {
  const el = document.createElement('section');
  el.className = 'orvel-view';
  el.dataset.view = 'about';
  el.setAttribute('aria-label', 'About Saniya Mehendi Art');

  const scrollEl = document.createElement('div');
  scrollEl.className = 'orvel-page-scroll orvel-scroll';

  const inner = document.createElement('div');
  inner.className = 'orvel-page-inner';

  const head = document.createElement('div');
  head.className = 'orvel-page-head';
  const kicker = document.createElement('div');
  kicker.className = 'orvel-page-kicker';
  kicker.textContent = BRAND.name;
  const h = document.createElement('h1');
  h.className = 'orvel-page-heading';
  h.textContent = 'THE ARTIST BEHIND THE DESIGNS';
  head.appendChild(kicker);
  head.appendChild(h);

  const twoCol = document.createElement('div');
  twoCol.className = 'orvel-two-col';

  const bio = document.createElement('div');
  bio.style.display = 'flex';
  bio.style.flexDirection = 'column';
  bio.style.gap = '24px';

  const paras = [
    'Mehendi is more than an art. It is a beautiful tradition that brings people, celebrations and memories together.',
    'At Saniya Mehendi Art, every design is created with creativity, patience and attention to detail.',
    'From elegant minimal patterns to intricate bridal Mehendi, the goal is to make every occasion even more special.',
  ];
  paras.forEach((pText) => {
    const p = document.createElement('p');
    p.style.fontSize = '15px';
    p.style.lineHeight = '1.8';
    p.style.letterSpacing = '0.04em';
    p.style.textTransform = 'none';
    p.style.color = 'var(--ink)';
    p.textContent = pText;
    bio.appendChild(p);
  });

  const rule = document.createElement('div');
  rule.className = 'orvel-detail-rule';
  bio.appendChild(rule);

  const locBlock = document.createElement('div');
  locBlock.style.fontSize = '12px';
  locBlock.style.letterSpacing = '0.15em';
  locBlock.style.lineHeight = '1.8';
  locBlock.style.color = 'var(--secondary)';
  const locLine1 = document.createElement('div');
  locLine1.textContent = `BASED IN ${BRAND.location}`;
  const locLine2 = document.createElement('div');
  locLine2.textContent = 'BRIDAL · ARABIC · TRADITIONAL · MINIMAL · ENGAGEMENT · FESTIVE';
  locBlock.appendChild(locLine1);
  locBlock.appendChild(locLine2);
  bio.appendChild(locBlock);

  const ctaRow = document.createElement('div');
  ctaRow.className = 'orvel-cta-row';
  ctaRow.style.justifyContent = 'flex-start';
  ctaRow.style.marginTop = '8px';
  const b1 = document.createElement('button');
  b1.type = 'button';
  b1.className = 'orvel-pill-primary';
  b1.textContent = 'BOOK YOUR APPOINTMENT';
  b1.addEventListener('click', () => opts.onNav('booking'));
  const b2 = document.createElement('button');
  b2.type = 'button';
  b2.className = 'orvel-pill-outline';
  b2.textContent = 'EXPLORE GALLERY';
  b2.addEventListener('click', () => opts.onNav('products'));
  ctaRow.appendChild(b1);
  ctaRow.appendChild(b2);
  bio.appendChild(ctaRow);

  const showcase = document.createElement('div');
  showcase.className = 'orvel-oval-showcase';
  const frame = document.createElement('div');
  frame.className = 'orvel-oval-showcase-frame';
  const oval = new OvalNode({
    design: opts.artistDesign,
    showLabel: true,
    showFamily: true,
    labelPlacement: 'below',
    isTouchMode: opts.isTouchMode,
    onClick: () => opts.onNav('products'),
  });
  frame.appendChild(oval.el);
  showcase.appendChild(frame);

  const layoutOval = () => {
    const r = frame.getBoundingClientRect();
    const w = r.width || 320;
    const h = r.height || 468;
    oval.setGeometry({
      cx: w / 2,
      cy: h / 2,
      w,
      h,
      nameGap: 14,
      nameFontSize: Math.max(16, Math.round(w * 0.072)),
      familyFontSize: 11,
      labelFontSize: 11,
      labelOffset: 20,
      labelPlacement: 'below',
    });
  };
  requestAnimationFrame(layoutOval);
  window.addEventListener('resize', layoutOval);

  twoCol.appendChild(bio);
  twoCol.appendChild(showcase);

  inner.appendChild(head);
  inner.appendChild(twoCol);
  inner.appendChild(buildFooter(opts.onNav));
  scrollEl.appendChild(inner);
  el.appendChild(scrollEl);

  return {
    el,
    scrollEl,
    destroy() {
      window.removeEventListener('resize', layoutOval);
      oval.destroy();
      el.remove();
    },
  };
}

// --- Contact View ---
export interface ContactViewHandle {
  el: HTMLElement;
  scrollEl: HTMLElement;
  destroy: () => void;
}

export function createContactView(opts: {
  showcaseDesign: DesignDef;
  onNav: (target: NavTarget) => void;
  isTouchMode: () => boolean;
}): ContactViewHandle {
  const el = document.createElement('section');
  el.className = 'orvel-view';
  el.dataset.view = 'contact';
  el.setAttribute('aria-label', 'Contact Saniya Mehendi Art');

  const scrollEl = document.createElement('div');
  scrollEl.className = 'orvel-page-scroll orvel-scroll';

  const inner = document.createElement('div');
  inner.className = 'orvel-page-inner';

  const head = document.createElement('div');
  head.className = 'orvel-page-head';
  const kicker = document.createElement('div');
  kicker.className = 'orvel-page-kicker';
  kicker.textContent = 'GET IN TOUCH';
  const h = document.createElement('h1');
  h.className = 'orvel-page-heading';
  h.textContent = 'CONTACT SANIYA MEHENDI ART';
  const desc = document.createElement('p');
  desc.className = 'orvel-page-desc';
  desc.textContent = 'For bridal bookings, engagement ceremonies, festive gatherings, and custom Mehendi consultations in Ahmedabad and across Gujarat.';
  head.appendChild(kicker);
  head.appendChild(h);
  head.appendChild(desc);

  const twoCol = document.createElement('div');
  twoCol.className = 'orvel-two-col';

  const list = document.createElement('div');
  list.className = 'orvel-contact-list';

  const addItem = (label: string, value: string, href?: string) => {
    const item = document.createElement('div');
    item.className = 'orvel-contact-item';
    const l = document.createElement('div');
    l.className = 'orvel-contact-label';
    l.textContent = label;
    if (href) {
      const a = document.createElement('a');
      a.className = 'orvel-contact-value';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.textDecoration = 'none';
      a.textContent = value;
      item.appendChild(l);
      item.appendChild(a);
    } else {
      const v = document.createElement('div');
      v.className = 'orvel-contact-value';
      v.textContent = value;
      item.appendChild(l);
      item.appendChild(v);
    }
    list.appendChild(item);
  };

  addItem('BUSINESS NAME', BRAND.name);
  addItem('LOCATION', BRAND.location);
  addItem('WHATSAPP', BRAND.whatsappDisplay, BRAND.whatsappUrl);
  addItem('INSTAGRAM', BRAND.instagramHandle.toUpperCase(), BRAND.instagramUrl);

  const ctaRow = document.createElement('div');
  ctaRow.className = 'orvel-cta-row';
  ctaRow.style.justifyContent = 'flex-start';
  ctaRow.style.marginTop = '8px';

  const waBtn = document.createElement('a');
  waBtn.className = 'orvel-pill-primary';
  waBtn.href = BRAND.whatsappUrl;
  waBtn.target = '_blank';
  waBtn.rel = 'noopener noreferrer';
  waBtn.textContent = 'CHAT ON WHATSAPP';

  const igBtn = document.createElement('a');
  igBtn.className = 'orvel-pill-outline';
  igBtn.href = BRAND.instagramUrl;
  igBtn.target = '_blank';
  igBtn.rel = 'noopener noreferrer';
  igBtn.textContent = 'FOLLOW ON INSTAGRAM';

  const bookBtn = document.createElement('button');
  bookBtn.type = 'button';
  bookBtn.className = 'orvel-pill-outline';
  bookBtn.textContent = 'BOOK AN APPOINTMENT';
  bookBtn.addEventListener('click', () => opts.onNav('booking'));

  ctaRow.appendChild(waBtn);
  ctaRow.appendChild(igBtn);
  ctaRow.appendChild(bookBtn);
  list.appendChild(ctaRow);

  const showcase = document.createElement('div');
  showcase.className = 'orvel-oval-showcase';
  const frame = document.createElement('div');
  frame.className = 'orvel-oval-showcase-frame';
  const oval = new OvalNode({
    design: opts.showcaseDesign,
    showLabel: true,
    showFamily: true,
    labelPlacement: 'below',
    isTouchMode: opts.isTouchMode,
    onClick: () => opts.onNav('products'),
  });
  frame.appendChild(oval.el);
  showcase.appendChild(frame);

  const layoutOval = () => {
    const r = frame.getBoundingClientRect();
    const w = r.width || 320;
    const h = r.height || 468;
    oval.setGeometry({
      cx: w / 2,
      cy: h / 2,
      w,
      h,
      nameGap: 14,
      nameFontSize: Math.max(16, Math.round(w * 0.072)),
      familyFontSize: 11,
      labelFontSize: 11,
      labelOffset: 20,
      labelPlacement: 'below',
    });
  };
  requestAnimationFrame(layoutOval);
  window.addEventListener('resize', layoutOval);

  twoCol.appendChild(list);
  twoCol.appendChild(showcase);

  inner.appendChild(head);
  inner.appendChild(twoCol);
  inner.appendChild(buildFooter(opts.onNav));
  scrollEl.appendChild(inner);
  el.appendChild(scrollEl);

  return {
    el,
    scrollEl,
    destroy() {
      window.removeEventListener('resize', layoutOval);
      oval.destroy();
      el.remove();
    },
  };
}

