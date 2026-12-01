/*
 * Order list (frontend-only basket) persisted in localStorage,
 * plus the order page product picker and summary table.
 * Nothing here sends data anywhere; see forms.js for delivery.
 */
(() => {
  "use strict";
  const S = window.SweetShop;
  const { $, $$, el, getProduct, getCategory, unitsFor, priceFor, hasPrice, money } = S;
  const KEY = "sweetshop.orderList.v1";
  const MAX_QTY = 99;
  const listeners = new Set();

  const clampQty = (n) => Math.min(MAX_QTY, Math.max(1, Math.round(Number(n) || 1)));

  function isValid(item) {
    const p = item && getProduct(item.id);
    return Boolean(p) && unitsFor(p).includes(item.unit) && Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= MAX_QTY;
  }

  function read() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter(isValid) : [];
    } catch {
      return [];
    }
  }

  function write(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage unavailable: keep in memory */ }
    memory = items;
    notify();
  }

  let memory = read();
  const items = () => memory.slice();
  const notify = () => listeners.forEach((fn) => fn(items()));

  const orderList = {
    items,
    count: () => memory.length,
    find: (id) => memory.find((i) => i.id === id),
    add(id, unit, qty = 1) {
      const p = getProduct(id);
      if (!p) return;
      unit = unitsFor(p).includes(unit) ? unit : unitsFor(p)[0];
      const next = items();
      const existing = next.find((i) => i.id === id && i.unit === unit);
      if (existing) existing.qty = clampQty(existing.qty + qty);
      else next.push({ id, unit, qty: clampQty(qty) });
      write(next);
    },
    set(id, unit, qty) {
      const next = items();
      const existing = next.find((i) => i.id === id && i.unit === unit);
      if (existing) existing.qty = clampQty(qty);
      else next.push({ id, unit, qty: clampQty(qty) });
      write(next.filter(isValid));
    },
    changeUnit(id, fromUnit, toUnit) {
      const next = items();
      const line = next.find((i) => i.id === id && i.unit === fromUnit);
      if (!line) return;
      const clash = next.find((i) => i.id === id && i.unit === toUnit);
      if (clash) { clash.qty = clampQty(clash.qty + line.qty); next.splice(next.indexOf(line), 1); }
      else line.unit = toUnit;
      write(next.filter(isValid));
    },
    remove(id, unit) {
      write(items().filter((i) => !(i.id === id && (unit === undefined || i.unit === unit))));
    },
    clear() { write([]); },
    subscribe(fn) { listeners.add(fn); fn(items()); return () => listeners.delete(fn); },
    /** Plain-text lines used by form delivery. */
    toLines() {
      return memory.map((i) => {
        const p = getProduct(i.id);
        const price = hasPrice(p, i.unit) ? ` @ ${money(priceFor(p, i.unit))}` : "";
        return `- ${p.name} × ${i.qty} (${i.unit})${price}`;
      });
    },
    total() {
      let total = 0;
      for (const i of memory) {
        const p = getProduct(i.id);
        if (!hasPrice(p, i.unit)) return null;
        total += priceFor(p, i.unit) * i.qty;
      }
      return total;
    }
  };

  // Sync across tabs
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) { memory = read(); notify(); }
  });

  S.orderList = orderList;
  orderList.subscribe((list) => S.updateOrderBadge(list.length));

  /** Returns the discount fraction (0–1) applicable to the current list.
   *  Two automatic schemes (best one wins, both valid until end of Feb 2027):
   *  - Variety:  5+ distinct products  → 10%
   *  - Bulk:     total ≥ Rs. 15,000    → 15%
   *  If both apply the higher rate (bulk 15%) is used.
   */
  orderList.discountRate = () => {
    const now = new Date();
    const expiry = new Date("2027-03-01"); // schemes expire end of February 2027
    if (now >= expiry) return 0;

    const uniqueItems = new Set(memory.map((i) => i.id)).size;
    const raw = orderList.total();

    const varietyRate = uniqueItems >= 5 ? 0.10 : 0;
    const bulkRate    = raw !== null && raw >= 15000 ? 0.15 : 0;

    return Math.max(varietyRate, bulkRate);
  };

  /** Which scheme is active — used for the summary label. */
  orderList.discountScheme = () => {
    const now = new Date();
    const expiry = new Date("2027-03-01");
    if (now >= expiry) return null;

    const uniqueItems = new Set(memory.map((i) => i.id)).size;
    const raw = orderList.total();

    const varietyActive = uniqueItems >= 5;
    const bulkActive    = raw !== null && raw >= 15000;

    if (bulkActive) return "bulk";
    if (varietyActive) return "variety";
    return null;
  };

  /** Total after applying the variety discount. */
  orderList.discountedTotal = () => {
    const raw = orderList.total();
    if (raw === null) return null;
    return raw * (1 - orderList.discountRate());
  };

  /* ---------- Order page: product picker ---------- */
  function initPicker() {
    const picker = $("[data-order-picker]");
    if (!picker) return;
    const rows = new Map();

    S.data.categories.forEach((cat, index) => {
      const products = S.data.products.filter((p) => p.category === cat.id);
      if (!products.length) return;
      const list = el("div", { class: "picker-list" });
      const pill = el("span", { class: "count-pill", text: `${products.length} items` });
      const group = el("details", { class: "picker-group", open: index === 0 || null, dataset: { category: cat.id } }, [
        el("summary", {}, [cat.name, pill]),
        list
      ]);

      products.forEach((p) => {
        const id = `pick-${p.id}`;
        const units = unitsFor(p);
        const check = el("input", { type: "checkbox", id, class: "pick-check", value: p.id });
        const qtyInput = el("input", { type: "number", inputmode: "numeric", min: 1, max: MAX_QTY, step: 1, value: 1, "aria-label": `Quantity of ${p.name}` });
        const dec = el("button", { type: "button", "aria-label": `Decrease quantity of ${p.name}`, text: "−" });
        const inc = el("button", { type: "button", "aria-label": `Increase quantity of ${p.name}`, text: "+" });
        const unit = el("select", { "aria-label": `Unit for ${p.name}` }, units.map((u) => el("option", { value: u, text: hasPrice(p, u) ? `${u} · ${money(priceFor(p, u))}` : u })));
        const row = el("div", { class: "pick-row", dataset: { id: p.id, search: `${p.name} ${cat.name}`.toLowerCase() } }, [
          check,
          el("label", { for: id, text: p.name }),
          el("div", { class: "qty", role: "group", "aria-label": `Quantity for ${p.name}` }, [dec, qtyInput, inc]),
          unit
        ]);
        let currentUnit = units[0];

        const sync = () => {
          if (check.checked) orderList.set(p.id, unit.value, qtyInput.value);
        };
        check.addEventListener("change", () => {
          if (check.checked) orderList.set(p.id, unit.value, qtyInput.value);
          else orderList.remove(p.id, currentUnit);
        });
        qtyInput.addEventListener("change", () => {
          qtyInput.value = String(clampQty(qtyInput.value));
          if (!check.checked) check.checked = true;
          sync();
        });
        dec.addEventListener("click", () => {
          qtyInput.value = String(clampQty(Number(qtyInput.value) - 1));
          if (check.checked) sync();
        });
        inc.addEventListener("click", () => {
          qtyInput.value = String(clampQty(Number(qtyInput.value) + 1));
          if (!check.checked) check.checked = true;
          sync();
        });
        unit.addEventListener("change", () => {
          if (check.checked) orderList.changeUnit(p.id, currentUnit, unit.value);
          currentUnit = unit.value;
        });

        rows.set(p.id, { row, check, qtyInput, unit, setUnit: (u) => { currentUnit = u; unit.value = u; } });
        list.append(row);
      });
      picker.append(group);
    });

    // Reflect the stored list (and changes from the summary or other tabs)
    orderList.subscribe((list) => {
      rows.forEach((r, id) => {
        const line = list.find((i) => i.id === id);
        r.check.checked = Boolean(line);
        if (line) { r.qtyInput.value = String(line.qty); r.setUnit(line.unit); }
      });
      $$(".picker-group", picker).forEach((group) => {
        const selected = list.filter((i) => getProduct(i.id)?.category === group.dataset.category).length;
        const pill = $(".count-pill", group);
        const total = $$(".pick-row", group).length;
        pill.textContent = selected ? `${selected} selected` : `${total} items`;
      });
    });

    // Filter rows by name
    const search = $("[data-picker-search]");
    const status = $("[data-picker-status]");
    search?.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      $$(".picker-group", picker).forEach((group) => {
        let groupShown = 0;
        $$(".pick-row", group).forEach((row) => {
          const match = !q || row.dataset.search.includes(q);
          row.hidden = !match;
          if (match) groupShown++;
        });
        group.hidden = groupShown === 0;
        if (q && groupShown) group.open = true;
        shown += groupShown;
      });
      if (status) status.textContent = q ? `${shown} ${shown === 1 ? "product matches" : "products match"} “${search.value.trim()}”` : "";
    });

    $("[data-picker-expand]")?.addEventListener("click", (event) => {
      const groups = $$(".picker-group", picker);
      const expand = !groups.every((g) => g.open);
      groups.forEach((g) => { g.open = expand; });
      event.currentTarget.textContent = expand ? "Collapse all" : "Expand all";
    });
  }

  /* ---------- Order page: summary table ---------- */
  function initSummary() {
    const body = $("[data-summary-body]");
    if (!body) return;
    const table = body.closest("table");
    const empty = $("[data-summary-empty]");
    const totalCell = $("[data-summary-total]");
    const clearBtn = $("[data-summary-clear]");
    const minNotice = $("[data-summary-min-notice]");
    const discountNotice = $("[data-summary-discount-notice]");
    const scrollArea = $("[data-summary-scroll]");
    const MIN_ORDER = 200;

    // Track whether the scroll area overflows so the fade mask is only shown when needed.
    const overflowObserver = new ResizeObserver(() => {
      if (!scrollArea) return;
      const overflowing = scrollArea.scrollHeight > scrollArea.clientHeight + 2;
      scrollArea.toggleAttribute("data-overflowing", overflowing);
    });
    if (scrollArea) overflowObserver.observe(scrollArea);

    orderList.subscribe((list) => {
      body.replaceChildren(...list.map((line) => {
        const p = getProduct(line.id);
        const unitPrice = hasPrice(p, line.unit) ? money(priceFor(p, line.unit)) : "On request";
        const subtotal = hasPrice(p, line.unit) ? money(priceFor(p, line.unit) * line.qty) : "—";
        const remove = el("button", { type: "button", class: "remove-btn", text: "Remove", "aria-label": `Remove ${p.name} (${line.unit}) from order list` });
        remove.addEventListener("click", () => {
          orderList.remove(line.id, line.unit);
          S.toast(`${p.name} removed from your order list.`);
          $("[data-picker-search]")?.focus();
        });
        return el("tr", {}, [
          el("th", { scope: "row" }, [el("span", { text: p.name }), el("br"), el("span", { class: "muted", text: line.unit }), el("br"), remove]),
          el("td", { text: String(line.qty) }),
          el("td", { text: unitPrice }),
          el("td", { text: subtotal })
        ]);
      }));
      table.hidden = list.length === 0;
      empty.hidden = list.length > 0;
      if (clearBtn) clearBtn.hidden = list.length === 0;
      const total = orderList.total();
      const rate = orderList.discountRate();
      const discounted = orderList.discountedTotal();

      // Discount row in tfoot
      let discountRow = table.querySelector("[data-discount-row]");
      if (rate > 0 && total !== null) {
        const saving = total - discounted;
        const scheme = orderList.discountScheme();
        const label  = scheme === "bulk"
          ? `Bulk service discount (15%)`
          : `Variety discount (10%)`;
        if (!discountRow) {
          const labelCell = el("th", { scope: "row", colspan: "3", class: "summary-discount-cell" });
          labelCell.innerHTML = `<span class="summary-discount-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 15 8M9.5 8.5h.01M14.5 14.5h.01"/><circle cx="12" cy="12" r="9"/></svg>${label}</span>`;
          discountRow = el("tr", { dataset: { discountRow: "" }, class: "summary-discount-row" }, [
            labelCell,
            el("td", { class: "summary-discount-amount", text: `−${money(saving)}` })
          ]);
          const discountBody = el("tbody", { class: "summary-discount-body", dataset: { discountBody: "" } }, [discountRow]);
          table.querySelector("tfoot").insertAdjacentElement("beforebegin", discountBody);
        } else {
          const saving2 = total - discounted;
          const scheme2 = orderList.discountScheme();
          const label2  = scheme2 === "bulk"
            ? `Bulk service discount (15%)`
            : `Variety discount (10%)`;
          discountRow.querySelector(".summary-discount-amount").textContent = `−${money(saving2)}`;
          discountRow.querySelector(".summary-discount-label").lastChild.textContent = label2;
        }
        totalCell.textContent = money(discounted);
      } else {
        const existing = table.querySelector("[data-discount-body]");
        if (existing) existing.remove();
        totalCell.textContent = list.length && total !== null ? money(total) : "Confirmed by the shop";
      }

      // Discount notice banner
      if (discountNotice) {
        const uniqueCount = new Set(list.map((i) => i.id)).size;
        const scheme = orderList.discountScheme();
        const raw = orderList.total();

        if (scheme === "bulk") {
          // Both conditions could be true — bulk wins, confirm it
          discountNotice.hidden = false;
          discountNotice.dataset.state = "applied";
          discountNotice.textContent = "15% bulk service discount applied — order total reached Rs. 15,000.";
        } else if (scheme === "variety") {
          // 10% active — but keep nudging towards the 15% bulk upgrade
          if (raw !== null && raw < 15000) {
            const remaining15k = 15000 - raw;
            discountNotice.hidden = false;
            discountNotice.dataset.state = "applied";
            discountNotice.textContent = `10% variety discount applied. Add Rs. ${remaining15k.toLocaleString()} more to upgrade to a 15% bulk service discount.`;
          } else {
            discountNotice.hidden = false;
            discountNotice.dataset.state = "applied";
            discountNotice.textContent = "10% variety discount applied — 5 or more different items selected.";
          }
        } else if (raw !== null && raw > 0 && raw < 15000) {
          const remaining15k = 15000 - raw;
          const remaining5items = uniqueCount < 5 ? 5 - uniqueCount : null;
          discountNotice.hidden = false;
          discountNotice.dataset.state = "pending";
          if (remaining5items !== null && remaining5items > 0) {
            discountNotice.textContent = `Add Rs. ${remaining15k.toLocaleString()} more to unlock a 15% bulk discount, or add ${remaining5items} more different item${remaining5items === 1 ? "" : "s"} for a 10% variety discount.`;
          } else {
            discountNotice.textContent = `Add Rs. ${remaining15k.toLocaleString()} more to unlock a 15% bulk service discount.`;
          }
        } else if (uniqueCount > 0 && uniqueCount < 5) {
          const remaining = 5 - uniqueCount;
          discountNotice.hidden = false;
          discountNotice.dataset.state = "pending";
          discountNotice.textContent = `Add ${remaining} more different item${remaining === 1 ? "" : "s"} to unlock a 10% variety discount.`;
        } else {
          discountNotice.hidden = true;
          delete discountNotice.dataset.state;
        }
      }

      // Minimum order notice
      if (minNotice) {
        const prevState = minNotice.dataset.state;
        if (list.length === 0 || total === null) {
          minNotice.hidden = true;
          delete minNotice.dataset.state;
        } else if (total < MIN_ORDER) {
          const remaining = MIN_ORDER - total;
          minNotice.hidden = false;
          minNotice.dataset.state = "below";
          minNotice.textContent = `Minimum order is Rs. ${MIN_ORDER}. Add Rs. ${remaining} more to place your order.`;
        } else {
          minNotice.hidden = false;
          minNotice.dataset.state = "met";
          minNotice.textContent = `Minimum order met ✓`;
        }
        // When the state changes, scroll the notice into view smoothly within the card.
        if (minNotice.dataset.state && minNotice.dataset.state !== prevState) {
          minNotice.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
    });

    clearBtn?.addEventListener("click", () => {
      orderList.clear();
      S.toast("Your order list has been cleared.");
    });
  }

  /* ---------- Order page: mobile summary placement ----------
   * On viewports ≤ 1199 px the layout becomes single-column, so the
   * order summary would appear only after the whole form.  For a better
   * UX we move it to sit between "1. Choose products" and "2. Your
   * details" so customers can see what they've selected before they fill
   * in their details.  On wide viewports it lives in its original place
   * (a grid sibling of the form card).
   * ------------------------------------------------------------------ */
  function initMobileSummaryPlacement() {
    const summary  = document.querySelector(".order-summary");
    const layout   = document.querySelector(".order-layout");
    const form     = layout && layout.querySelector(".form-card");
    const firstFS  = form && form.querySelector("fieldset");   // "1. Choose products"
    
    console.log("initMobileSummaryPlacement called", { 
      summary: !!summary, 
      layout: !!layout, 
      form: !!form, 
      firstFS: !!firstFS 
    });
    
    if (!summary || !form || !firstFS) {
      console.error("Missing required elements for mobile summary placement");
      return;
    }

    let currentPosition = "desktop"; // Track where the summary currently is

    function moveToMobile() {
      if (currentPosition === "mobile") return;
      console.log("Moving summary to mobile position (after first fieldset)");
      // Insert summary after the first fieldset, inside the form
      firstFS.insertAdjacentElement("afterend", summary);
      currentPosition = "mobile";
      console.log("Summary moved to mobile. Parent:", summary.parentElement.tagName);
    }

    function moveToDesktop() {
      if (currentPosition === "desktop") return;
      console.log("Moving summary to desktop position (after form)");
      // Move summary back to its original position (after the form in .order-layout)
      layout.appendChild(summary);
      currentPosition = "desktop";
      console.log("Summary moved to desktop. Parent:", summary.parentElement.className);
    }

    function updatePosition() {
      const isMobile = window.matchMedia("(max-width: 1199px)").matches;
      console.log("updatePosition: isMobile =", isMobile, "currentPosition =", currentPosition);
      if (isMobile) {
        moveToMobile();
      } else {
        moveToDesktop();
      }
    }

    // Initial placement
    updatePosition();

    // Listen for viewport changes
    const mq = window.matchMedia("(max-width: 1199px)");
    mq.addEventListener("change", updatePosition);
  }

  // Wait for DOM to be fully loaded before initializing
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      initPicker();
      initSummary();
      initMobileSummaryPlacement();
    });
  } else {
    // DOM already loaded
    initPicker();
    initSummary();
    initMobileSummaryPlacement();
  }
})();
