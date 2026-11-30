/*
 * Forms: accessible validation feedback and an honest delivery adapter.
 *
 * Integration point: SweetShop.deliver(type, payload, summaryText)
 * sends orders to WhatsApp only and contact messages to Gmail only.
 */
(() => {
  "use strict";
  const S = window.SweetShop;
  const { $, $$, el, icon, getProduct, unitsFor } = S;
  const cfg = S.config;

  /* ---------- Input hardening ----------
   * Client-side checks are for the user's benefit; they do not replace
   * server-side validation (see api/send-email.js). Values are cleaned
   * before they reach the WhatsApp / Gmail text so hidden characters
   * cannot disguise or reorder what the shop reads.
   */
  // C0/C1 control characters (except tab and newline), soft hyphen, zero-width space,
  // LRM/RLM, bidi embeddings/overrides/isolates, invisible operators and BOM.
  // ZWNJ/ZWJ (U+200C/U+200D) are kept: Devanagari and emoji need them.
  const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
  const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
  const MARKUP = /<\s*\/?\s*[a-z!?][^>]*>|\bjavascript\s*:|\bdata\s*:\s*text\/html/i;
  const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]*$/u;
  const PHONE = /^\+?[0-9 ()\-]+$/;
  const MIN_FILL_MS = 2500; // faster than this is almost certainly a bot
  const RESUBMIT_MS = 5000; // stops repeated clicks opening several WhatsApp/Gmail tabs

  const isMultiline = (field) => field.localName === "textarea";

  function clean(value, multiline) {
    let v = String(value).normalize("NFC").replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(INVISIBLE, "");
    v = multiline
      ? v.replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n")
      : v.replace(/\s+/g, " ");
    return v.trim();
  }

  const countLinks = (v) => (v.match(LINK) || []).length;

  // Each rule returns "" when the (cleaned, non-empty) value is acceptable, otherwise the message to show.
  const ALLOWED_AREAS = new Set([
    "Dhungedhara", "Banasthali", "Manmayju",
    "Nursery Chowk", "Annapurna Chowk",
    "Kharikot", "Sano Bharang", "Radhakrishna Mandir"
  ]);

  // UTR (PhonePay transaction reference): 8–30 alphanumeric characters.
  // Reject anything that looks like a name, sentence, or injected content.
  const UTR = /^[A-Za-z0-9]{8,30}$/;

  const RULES = {
    name: (v) =>
      v.length < 2 ? "Enter your full name."
      : v.length > 100 ? "Name must be 100 characters or fewer."
      : !NAME.test(v) ? "Use letters, spaces, hyphens, full stops or apostrophes only."
      : "",
    phone: (v) => {
      // Strip all non-digits to get the raw digit string
      const digits = v.replace(/\D/g, "");
      // Must be exactly 10 digits (Nepali mobile) OR 12 digits if prefixed with 977
      // Accepted formats: 98XXXXXXXX / 97XXXXXXXX  or  +977-9XXXXXXXXX / 9779XXXXXXXXX
      const bare10  = /^[0-9]{10}$/.test(digits) && /^(97|98)\d{8}$/.test(digits);
      const with977 = /^977[0-9]{10}$/.test(digits) && /^977(97|98)\d{8}$/.test(digits);
      if (!bare10 && !with977) {
        return "Enter a valid Nepali mobile number — 10 digits starting with 97 or 98 (e.g. 9847123456), or with the +977 country code.";
      }
      if ((/(\d)\1{6,}/).test(digits)) return "Enter a valid phone number.";
      return "";
    },
    email: (v) => {
      // Only @gmail.com addresses are accepted (matches the shop's Gmail-based setup)
      // Local part: 6–30 characters, letters/digits/dots/hyphens/underscores, no leading/trailing/consecutive dots
      const lower = v.toLowerCase();
      if (!lower.endsWith("@gmail.com")) return "Enter a Gmail address ending in @gmail.com.";
      const local = lower.slice(0, lower.indexOf("@"));
      if (local.length < 6 || local.length > 30) return "The Gmail username must be 6 to 30 characters.";
      if (!/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/.test(local)) return "Enter a valid Gmail address (letters, numbers, dots, hyphens or underscores only).";
      if (/\.{2,}/.test(local)) return "Enter a valid Gmail address — the username cannot contain consecutive dots.";
      return "";
    },
    area: (v) => (ALLOWED_AREAS.has(v) ? "" : "Choose a valid delivery area from the list."),
    address: (v) => {
      if (v.length < 5) return "Enter the street, tole and a nearby landmark.";
      if (MARKUP.test(v) || countLinks(v)) return "Enter only your address and a nearby landmark, without links or code.";
      return "";
    },
    message: (v, form) => {
      if (MARKUP.test(v)) return "Remove HTML or code from your message.";
      if (form && form.dataset.form !== "order" && v.length > 1500) return "Message must be 1,500 characters or fewer.";
      const max = form.dataset.form === "order" ? 0 : 2;
      if (countLinks(v) > max) return max ? `Include no more than ${max} links.` : "Remove links from your message.";
      return "";
    },
    utr: (v) => {
      if (!UTR.test(v)) return "Enter your PhonePay transaction ID (8–30 alphanumeric characters).";
      // Reject common test/dummy values
      if (/^(.)\1{7,}$/.test(v)) return "Enter a valid transaction ID.";
      return "";
    },
    utr_cod: (v) => {
      if (!UTR.test(v)) return "Enter the PhonePay transaction ID for your 50% deposit (8–30 alphanumeric characters).";
      if (/^(.)\1{7,}$/.test(v)) return "Enter a valid transaction ID.";
      return "";
    },
    payment_method: (v) =>
      (v === "PhonePay" || v === "Cash on Delivery") ? "" : "Please choose a payment method."
  };

  function checkRules(field) {
    const rule = RULES[field.name];
    if (!rule) return;
    const value = clean(field.value, isMultiline(field));
    const message = value ? rule(value, field.form) : "";
    field.setCustomValidity(message);
    const errorEl = field.dataset.error && document.getElementById(field.dataset.error);
    if (!errorEl) return;
    if (errorEl.dataset.defaultText === undefined) errorEl.dataset.defaultText = errorEl.textContent;
    errorEl.textContent = message || errorEl.dataset.defaultText;
  }

  /* ---------- Validation: native constraints + :user-invalid, ARIA kept in sync ---------- */
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const dirty = new WeakMap();
  const fields = (form) => $$("input, select, textarea", form).filter((f) => f.name && !f.closest(".honeypot"));

  function isUserInvalid(field) {
    if (supportsUserInvalid) return field.matches(":user-invalid");
    const state = dirty.get(field);
    const invalid = Boolean(state && state.touched && !field.validity.valid);
    field.classList.toggle("user-invalid-fallback", invalid);
    return invalid;
  }

  function linkError(field, shown) {
    const errorId = field.dataset.error;
    if (!errorId) return;
    const ids = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
    else field.removeAttribute("aria-describedby");
  }

  function sync(field) {
    const invalid = isUserInvalid(field);
    field.setAttribute("aria-invalid", String(invalid));
    linkError(field, invalid);
  }

  function initValidation(form) {
    fields(form).forEach((f) => f.setAttribute("aria-invalid", "false"));
    const mark = (field, key) => {
      const state = dirty.get(field) || {};
      state[key] = true;
      if (key === "blurred" && state.edited) state.touched = true;
      dirty.set(field, state);
    };
    form.addEventListener("input", (e) => { checkRules(e.target); mark(e.target, "edited"); if (e.target.getAttribute("aria-invalid") === "true") sync(e.target); });
    form.addEventListener("change", (e) => { checkRules(e.target); mark(e.target, "edited"); mark(e.target, "blurred"); sync(e.target); });
    form.addEventListener("blur", (e) => { if (e.target.matches?.("input, select, textarea")) { checkRules(e.target); mark(e.target, "blurred"); sync(e.target); } }, true);
    form.addEventListener("invalid", (e) => {
      const state = dirty.get(e.target) || {};
      state.touched = true;
      dirty.set(e.target, state);
      // :user-invalid updates after the event, so sync on the next frame
      requestAnimationFrame(() => sync(e.target));
    }, true);
    form.addEventListener("reset", () => setTimeout(() => fields(form).forEach((f) => { dirty.delete(f); checkRules(f); sync(f); })));
    form.addEventListener("paste", (e) => {
      const target = e.target;
      if (!target.matches("input, textarea")) return;
      // After paste, run rules on next frame so the value is updated
      requestAnimationFrame(() => { checkRules(target); sync(target); });
    });
  }

  /* ---------- Summary text (used by WhatsApp, email and copy) ---------- */
  function labelText(field) {
    const label = field.labels && field.labels[0];
    if (!label) return field.name;
    const copy = label.cloneNode(true);
    copy.querySelectorAll(".req, .optional, [aria-hidden='true']").forEach((n) => n.remove());
    return copy.textContent.replace(/\s+/g, " ").trim();
  }

  function collect(form) {
    const payload = {};
    const lines = [];
    fields(form).forEach((field) => {
      if ((field.type === "checkbox" || field.type === "radio") && !field.checked) return;
      // Re-apply the length limit after cleaning: script-set values bypass maxlength.
      const limit = field.maxLength > 0 ? field.maxLength : 2000;
      const value = clean(field.value, isMultiline(field)).slice(0, limit);
      if (!value) return;
      payload[field.name] = value;
      lines.push(`${labelText(field)}: ${value}`);
    });
    return { payload, lines };
  }

  /* ---------- Delivery: orders -> WhatsApp (order number), contact -> WhatsApp enquiry number (primary) + Gmail (secondary) ---------- */
  const waUrl  = (number, text) => `https://wa.me/${encodeURIComponent(number)}?text=${encodeURIComponent(text)}`;
  const gmailUrl = (subject, text) =>
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(cfg.contact.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  const SUBJECT = { order: "Order request", contact: "Website enquiry" };

  async function deliver(type, payload, text) {
    const c = cfg.contact;
    if (type === "order" && c.whatsapp) {
      const win = window.open(waUrl(c.whatsapp, text), "_blank", "noopener");
      return { state: win === null ? "handoff-blocked" : "handoff", via: "WhatsApp" };
    }
    if (type === "contact") {
      // If the user opted into Gmail via the toggle, skip WhatsApp
      const form = document.querySelector("form[data-form='contact']");
      if (form && form.dataset.forceGmail === "1" && c.email) {
        const win = window.open(gmailUrl(SUBJECT.contact, text), "_blank", "noopener");
        return { state: win === null ? "handoff-blocked" : "handoff", via: "Gmail" };
      }
      // Primary: WhatsApp enquiry number. Fall back to Gmail if not configured.
      const enquiryNum = c.enquiryWhatsapp || c.whatsapp;
      if (enquiryNum) {
        const win = window.open(waUrl(enquiryNum, text), "_blank", "noopener");
        return { state: win === null ? "handoff-blocked" : "handoff", via: "WhatsApp", enquiryNum };
      }
      if (c.email) {
        const win = window.open(gmailUrl(SUBJECT.contact, text), "_blank", "noopener");
        return { state: win === null ? "handoff-blocked" : "handoff", via: "Gmail" };
      }
    }
    return { state: "not-connected" };
  }

  const NOUN = { order: "order", contact: "message" };

  function renderStatus(box, type, result, text) {
    const noun = NOUN[type] || "message";
    const c = cfg.contact;
    const enquiryNum = c.enquiryWhatsapp || c.whatsapp;

    // For contact: primary is WhatsApp, secondary fallback is Gmail
    const primaryApp = type === "contact" && enquiryNum ? "WhatsApp" : type === "order" ? "WhatsApp" : "Gmail";

    const copy = {
      handoff: [
        `Almost done — finish in ${result.via}`,
        `We opened ${result.via} with your ${noun} pre-filled. It is only sent when you press Send there.`
      ],
      "handoff-blocked": [
        "Your browser blocked the new window",
        `Your ${noun} has not been sent. Allow pop-ups for this page, or use one of the buttons below.`
      ],
      "not-connected": [
        `Your ${noun} has not been sent`,
        `Neither WhatsApp nor Gmail is configured yet. Copy your summary below and send it to us directly by phone.`
      ]
    }[result.state];

    const actions = [];

    if (result.state !== "handoff") {
      // WhatsApp button (always first for contact; only option for orders)
      if (type === "order" && c.whatsapp) {
        actions.push(el("a", { class: "btn btn-sm btn-whatsapp", href: waUrl(c.whatsapp, text), target: "_blank", rel: "noopener noreferrer" }, [icon("whatsapp"), "Send on WhatsApp"]));
      }
      if (type === "contact" && enquiryNum) {
        actions.push(el("a", { class: "btn btn-sm btn-whatsapp", href: waUrl(enquiryNum, text), target: "_blank", rel: "noopener noreferrer" }, [icon("whatsapp"), "Send on WhatsApp"]));
      }
      // Gmail always available as secondary for contact
      if (type === "contact" && c.email) {
        actions.push(el("a", { class: "btn btn-sm btn-secondary", href: gmailUrl(SUBJECT.contact, text), target: "_blank", rel: "noopener noreferrer" }, ["Send by Gmail instead"]));
      }
      const copyBtn = el("button", { type: "button", class: "btn btn-sm btn-secondary" }, [icon("copy"), "Copy summary"]);
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text);
          S.toast("Summary copied to your clipboard.");
        } catch {
          const area = el("textarea", { class: "input", rows: 8, readonly: true, "aria-label": "Your summary" });
          area.value = text;
          copyBtn.replaceWith(area);
          area.select();
        }
      });
      actions.push(copyBtn);
      if (c.phoneHref) actions.push(el("a", { class: "btn btn-sm btn-secondary", href: `tel:${c.phoneHref}` }, [icon("phone"), `Call ${c.phoneDisplay}`]));
    } else if (result.state === "handoff" && type === "contact" && c.email) {
      // Even on a successful WhatsApp handoff, offer Gmail as a secondary option
      actions.push(el("a", { class: "btn btn-sm btn-secondary", href: gmailUrl(SUBJECT.contact, text), target: "_blank", rel: "noopener noreferrer" }, ["Also send by Gmail"]));
    }

    box.dataset.state = result.state === "handoff" ? "sent" : result.state === "handoff-blocked" ? "not-connected" : result.state;
    box.replaceChildren(el("h3", { text: copy[0] }), el("p", { text: copy[1] }), actions.length ? el("div", { class: "btn-row" }, actions) : null);
    box.focus();
  }
  /* ---------- Form wiring ---------- */
  function initForm(form) {
    const type = form.dataset.form;
    const box = $("[data-form-status]", form) || $("[data-form-status]");
    const submit = $("button[type='submit']", form);
    const openedAt = Date.now();
    initValidation(form);
    // Custom rules must be current before the browser runs constraint validation,
    // which happens after the submit button's click event.
    submit.addEventListener("click", () => fields(form).forEach(checkRules));

    if (type === "order") {
      // Show the "choose a product" message alongside native field validation,
      // and clear it as soon as something is selected.
      const orderError = $("[data-order-error]");
      const minError = $("[data-order-min-error]");
      submit.addEventListener("click", () => {
        orderError?.classList.toggle("is-shown", S.orderList.count() === 0);
        if (S.orderList.count() > 0 && minError) {
          const total = S.orderList.total();
          minError.classList.toggle("is-shown", total !== null && total < 200);
        }
      });
      S.orderList.subscribe((list) => {
        if (list.length) orderError?.classList.remove("is-shown");
        // Hide the minimum error once the threshold is met.
        if (minError) {
          const total = S.orderList.total();
          if (total === null || total >= 200) minError.classList.remove("is-shown");
        }
      });

      // --- PhonePay QR panel show/hide ---
      // Show the full-pay QR panel for PhonePay; show the CoD advance panel for Cash on Delivery.
      // The UTR fields are only required when their respective panel is visible.
      const qrPanel    = document.getElementById("phonepay-qr-panel");
      const codPanel   = document.getElementById("cod-qr-panel");
      const utrInput   = document.getElementById("o-utr");
      const utrCodInput = document.getElementById("o-utr-cod");
      const advanceAmountEl = document.getElementById("cod-advance-amount");
      const payRadios  = $$("input[name='payment_method']", form);

      function updateAdvanceAmount() {
        if (!advanceAmountEl) return;
        const total = S.orderList.total();
        const rate  = S.orderList.discountRate();
        if (total === null) {
          advanceAmountEl.textContent = "";
          return;
        }
        const finalTotal = rate > 0 ? S.orderList.discountedTotal() : total;
        // Round up to the nearest rupee so the customer always covers at least half
        const advance = Math.ceil(finalTotal / 2);
        advanceAmountEl.textContent = `Your 50% deposit: Rs. ${advance.toLocaleString()} (remaining Rs. ${(finalTotal - advance).toLocaleString()} on delivery)`;
      }

      function syncPaymentUI() {
        const chosen    = payRadios.find((r) => r.checked)?.value;
        const isPhonePay = chosen === "PhonePay";
        const isCod      = chosen === "Cash on Delivery";

        // Show/hide full-pay panel
        if (qrPanel) {
          qrPanel.hidden = !isPhonePay;
          if (isPhonePay) qrPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
        // Show/hide CoD advance panel
        if (codPanel) {
          codPanel.hidden = !isCod;
          if (isCod) {
            updateAdvanceAmount();
            codPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }

        // Wire required attribute and clear when hidden
        if (utrInput) {
          utrInput.required = isPhonePay;
          if (!isPhonePay) { utrInput.value = ""; utrInput.setCustomValidity(""); }
        }
        if (utrCodInput) {
          utrCodInput.required = isCod;
          if (!isCod) { utrCodInput.value = ""; utrCodInput.setCustomValidity(""); }
        }
      }

      payRadios.forEach((r) => r.addEventListener("change", syncPaymentUI));
      // Keep the advance amount live as the order list changes
      S.orderList.subscribe(() => { if (codPanel && !codPanel.hidden) updateAdvanceAmount(); });
      // Run once on load in case a radio is pre-checked (e.g. back-navigation)
      syncPaymentUI();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return; // a send is already in progress or cooling down
      if (form.querySelector(".honeypot input")?.value) return; // bot trap
      // Re-check in case constraints were bypassed (requestSubmit, edited attributes, novalidate).
      fields(form).forEach(checkRules);
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (Date.now() - openedAt < MIN_FILL_MS) {
        box.dataset.state = "not-connected";
        box.replaceChildren(el("h3", { text: "Please check your details" }), el("p", { text: "That was very quick. Check your details, then press the button again." }));
        box.focus();
        return;
      }
      const orderError = $("[data-order-error]");
      const minError = $("[data-order-min-error]");
      if (type === "order") {
        const empty = S.orderList.count() === 0;
        if (orderError) orderError.classList.toggle("is-shown", empty);
        if (empty) { $("[data-picker-search]")?.focus(); return; }

        // Minimum order: Rs. 200 when all items have known prices.
        const total = S.orderList.total();
        const belowMin = total !== null && total < 200;
        if (minError) minError.classList.toggle("is-shown", belowMin);
        if (belowMin) { $("[data-picker-search]")?.focus(); return; }
        // Hide the minimum error once the order is valid.
        if (minError) minError.classList.remove("is-shown");

        // Validate payment method is selected
        const chosenPayment = form.elements.payment_method?.value;
        const paymentError = $("[data-order-payment-error]");
        if (!chosenPayment) {
          if (paymentError) paymentError.classList.add("is-shown");
          document.getElementById("payment-fieldset")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          return;
        }
        if (paymentError) paymentError.classList.remove("is-shown");

        // Reject any items whose qty or unit was tampered with outside the picker.
        const tampered = S.orderList.items().some((i) => {
          const p = getProduct(i.id);
          if (!p) return true;
          const units = S.unitsFor(p);
          return !units.includes(i.unit) || !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 99;
        });
        if (tampered) {
          S.orderList.clear();
          box.dataset.state = "not-connected";
          box.replaceChildren(
            el("h3", { text: "Order could not be submitted" }),
            el("p", { text: "One or more items in your order were invalid and have been removed. Please rebuild your order and try again." })
          );
          box.focus();
          return;
        }
      }

      const { payload, lines } = collect(form);
      const heading = { order: "New order request", contact: "Website enquiry" }[type];
      let text = `${heading} — ${cfg.brand.name}\n\n${lines.join("\n")}`;
      if (type === "order") {
        payload.items = S.orderList.items().map((i) => ({ ...i, name: getProduct(i.id).name }));
        text += `\n\nItems:\n${S.orderList.toLines().join("\n")}`;
        const total = S.orderList.total();
        const rate = S.orderList.discountRate();
        if (total !== null) {
          text += `\nEstimated total: ${S.money(total)}`;
          if (rate > 0) {
            const discounted = S.orderList.discountedTotal();
            text += `\n10% variety discount applied: −${S.money(total - discounted)}`;
            text += `\nDiscounted total: ${S.money(discounted)}`;
          }
        }
        // Append payment info
        const paymentMethod = payload.payment_method || "Not specified";
        text += `\n\nPayment method: ${paymentMethod}`;
        if (paymentMethod === "PhonePay" && payload.utr) {
          text += `\nPhonePay Transaction ID (UTR): ${payload.utr}`;
        }
        if (paymentMethod === "Cash on Delivery") {
          const total = S.orderList.total();
          const rate  = S.orderList.discountRate();
          if (total !== null) {
            const finalTotal = rate > 0 ? S.orderList.discountedTotal() : total;
            const advance = Math.ceil(finalTotal / 2);
            text += `\n50% advance paid via PhonePay: Rs. ${advance.toLocaleString()}`;
            text += `\nRemaining on delivery (cash): Rs. ${(finalTotal - advance).toLocaleString()}`;
          }
          if (payload.utr_cod) {
            text += `\nDeposit Transaction ID (UTR): ${payload.utr_cod}`;
          }
        }
      }

      submit.disabled = true;
      form.setAttribute("aria-busy", "true");
      const result = await deliver(type, payload, text);
      form.removeAttribute("aria-busy");
      // After a successful hand-off, hold the button briefly so repeated clicks cannot open duplicate tabs.
      if (result.state === "handoff") setTimeout(() => { submit.disabled = false; }, RESUBMIT_MS);
      else submit.disabled = false;
      renderStatus(box, type, result, text);
    });
  }

  /* ---------- Contact page: pre-fill from ?product= ---------- */
  function prefillContact() {
    const form = $("form[data-form='contact']");
    if (!form) return;
    const id = new URLSearchParams(location.search).get("product");
    const p = id && getProduct(id);
    if (!p) return;
    const message = form.elements.message;
    if (message && !message.value) message.value = `I would like to know more about ${p.name}.`;
  }

  /* ---------- Contact page: Gmail fallback toggle ---------- */
  function initGmailFallback() {
    const link = document.querySelector("[data-gmail-fallback]");
    if (!link) return;
    const form = link.closest("form");
    if (!form) return;
    const submitBtn = $("button[type='submit']", form);
    const hint = link.closest(".form-hint");
    let useGmail = false;

    link.addEventListener("click", (e) => {
      e.preventDefault();
      useGmail = !useGmail;
      if (useGmail) {
        submitBtn.innerHTML = "Send via Gmail";
        submitBtn.classList.remove("btn-whatsapp");
        link.textContent = "Switch back to WhatsApp";
        // Store preference on the form so deliver() can read it
        form.dataset.forceGmail = "1";
      } else {
        submitBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="inline-size:1.1em;block-size:1.1em;flex:none"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M11.996 2.003C6.478 2.003 2 6.479 2 11.997c0 1.763.463 3.414 1.26 4.853L2.003 22l5.325-1.228a9.956 9.956 0 0 0 4.668 1.157h.004c5.517 0 9.993-4.477 9.993-9.994C21.993 6.479 17.517 2.003 11.996 2.003zm0 18.337a8.286 8.286 0 0 1-4.223-1.154l-.302-.18-3.159.729.76-3.072-.197-.315A8.273 8.273 0 0 1 3.72 11.997c0-4.566 3.715-8.28 8.279-8.28 4.565 0 8.278 3.714 8.278 8.28-.001 4.565-3.714 8.343-8.281 8.343z"/></svg> Send via WhatsApp`;
        submitBtn.classList.add("btn-whatsapp");
        delete form.dataset.forceGmail;
        link.textContent = "Prefer Gmail instead?";
      }
    });
  }

  $$("form[data-form]").forEach(initForm);
  prefillContact();
  initGmailFallback();
  S.deliver = deliver;
})();


