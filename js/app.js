/**
 * Expense & Budget Visualizer — js/app.js
 *
 * Zero-dependency, client-side only.
 * All application logic is contained in a single IIFE to avoid polluting
 * the global scope and to remain compatible with file:// and extension origins.
 */
(function () {
  "use strict";

  // =========================================================
  // CONFIG
  // =========================================================
  const CONFIG = {
    STORAGE_KEYS: {
      transactions: 'ebv_transactions',
      categories:   'ebv_categories'
    },
    DEFAULT_CATEGORIES: ['Food', 'Transport', 'Fun'],
    VALIDATION: {
      NAME_MIN:               1,
      NAME_MAX:               100,
      AMOUNT_MIN:             0.01,
      AMOUNT_MAX:             999999999.99,
      CATEGORY_NAME_MAX:      50,
      CATEGORY_ALLOWED_CHARS: /^[A-Za-z0-9 \-_]+$/
    }
  };

  // =========================================================
  // STATE
  // =========================================================
  let STATE = {
    transactions: [],
    categories:   [],
    sortKey:      '',
    activeView:   'main'
  };

  // =========================================================
  // Storage
  // =========================================================

  // Eagerly detect whether localStorage is accessible.
  // Uses an IIFE so the flag is set once at module load time.
  let storageAvailable = (function () {
    try {
      const test = '__ebv_test__';
      localStorage.setItem(test, '1');
      localStorage.removeItem(test);
      return true;
    } catch (e) {
      return false;
    }
  }());

  const Storage = {
    /**
     * Load a value from localStorage.
     * Returns the parsed value, or null if storage is unavailable,
     * the key is missing, or JSON.parse throws.
     * @param {string} key
     * @returns {*|null}
     */
    load: function (key) {
      if (!storageAvailable) return null;
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch (e) {
        return null;
      }
    },

    /**
     * Save a value to localStorage as JSON.
     * Throws if storage is unavailable or the write fails
     * (e.g. quota exceeded) — callers must catch and handle.
     * @param {string} key
     * @param {*} value
     */
    save: function (key, value) {
      if (!storageAvailable) {
        throw new Error('localStorage is not available');
      }
      // May throw DOMException (QuotaExceededError) — intentionally not caught here.
      localStorage.setItem(key, JSON.stringify(value));
    }
  };

  // =========================================================
  // Error Banner
  // =========================================================

  /**
   * Display a message in the #error-banner.
   *
   * @param {string}  message     - The error text to display.
   * @param {boolean} dismissible - When true, a close button is appended so the
   *                                user can manually dismiss the banner.
   *                                When false, no close button is added (used for
   *                                unrecoverable errors such as localStorage being
   *                                unavailable or malformed JSON on init).
   */
  function showError(message, dismissible) {
    var banner = document.getElementById('error-banner');
    if (!banner) return;

    // Clear any previous content before setting new message.
    banner.textContent = message;

    if (dismissible === true) {
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'error-close-btn';
      closeBtn.setAttribute('aria-label', 'Dismiss error');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', hideError);
      banner.appendChild(closeBtn);
    }

    banner.style.display = '';  // Remove display:none, letting CSS take over.
  }

  /**
   * Hide the #error-banner and clear its content.
   * Safe to call even if the banner is already hidden.
   */
  function hideError() {
    var banner = document.getElementById('error-banner');
    if (!banner) return;
    banner.style.display = 'none';
    banner.textContent = '';
  }

  // =========================================================
  // Validator
  // =========================================================

  const Validator = {
    /**
     * Validate a transaction input object.
     *
     * Rules:
     *  - name: trimmed, must be 1–100 characters (whitespace-only is rejected)
     *  - amount: numeric, > 0, ≤ 999,999,999.99, no more than 2 decimal places
     *  - category: must be a non-empty string
     *
     * @param {{ name: string, amount: *, category: string }} input
     * @returns {{ valid: boolean, errors: { name?: string, amount?: string, category?: string } }}
     */
    validateTransaction: function (input) {
      const errors = {};

      // --- name ---
      const rawName   = (input && input.name !== undefined && input.name !== null)
                          ? String(input.name) : '';
      const trimmed   = rawName.trim();

      if (trimmed.length < CONFIG.VALIDATION.NAME_MIN) {
        errors.name = 'Item name is required and cannot be blank.';
      } else if (trimmed.length > CONFIG.VALIDATION.NAME_MAX) {
        errors.name = 'Item name must be 100 characters or fewer.';
      }

      // --- amount ---
      const rawAmount = (input && input.amount !== undefined) ? input.amount : '';
      const amountNum = Number(rawAmount);

      if (rawAmount === '' || rawAmount === null || rawAmount === undefined) {
        errors.amount = 'Amount is required.';
      } else if (typeof rawAmount === 'string' && rawAmount.trim() === '') {
        errors.amount = 'Amount is required.';
      } else if (isNaN(amountNum)) {
        errors.amount = 'Amount must be a valid number.';
      } else if (amountNum <= 0) {
        errors.amount = 'Amount must be greater than 0.';
      } else if (amountNum > CONFIG.VALIDATION.AMOUNT_MAX) {
        errors.amount = 'Amount must not exceed 999,999,999.99.';
      } else {
        // Check decimal places: convert to string and inspect the fractional part.
        const amountStr  = String(rawAmount);
        const dotIndex   = amountStr.indexOf('.');
        if (dotIndex !== -1) {
          const decimals = amountStr.length - dotIndex - 1;
          if (decimals > 2) {
            errors.amount = 'Amount must have no more than 2 decimal places.';
          }
        }
      }

      // --- category ---
      const rawCategory = (input && input.category !== undefined && input.category !== null)
                            ? String(input.category) : '';

      if (rawCategory === '') {
        errors.category = 'Please select a category.';
      }

      return {
        valid:  Object.keys(errors).length === 0,
        errors: errors
      };
    },

    /**
     * Validate a custom category name before adding it to the list.
     *
     * Rules:
     *  - Must not be empty.
     *  - Must be ≤ 50 characters.
     *  - Must only contain characters matching /^[A-Za-z0-9 \-_]+$/.
     *  - Must not already exist (case-insensitive) in existingCategories.
     *
     * Validation errors and duplicate detections are logged to the console.
     *
     * @param {string}   name               - The proposed category name.
     * @param {string[]} existingCategories  - All category names currently in the dropdown
     *                                         (default + custom).
     * @returns {{ valid: boolean, error?: string }}
     */
    validateCategory: function (name, existingCategories) {
      const nameStr = (name !== undefined && name !== null) ? String(name) : '';

      // --- empty check ---
      if (nameStr.trim() === '') {
        const msg = 'Category name cannot be empty.';
        console.error('[Validator] validateCategory:', msg);
        return { valid: false, error: msg };
      }

      // --- length check ---
      if (nameStr.length > CONFIG.VALIDATION.CATEGORY_NAME_MAX) {
        const msg = 'Category name must be 50 characters or fewer.';
        console.error('[Validator] validateCategory:', msg);
        return { valid: false, error: msg };
      }

      // --- character whitelist check ---
      if (!CONFIG.VALIDATION.CATEGORY_ALLOWED_CHARS.test(nameStr)) {
        const msg = 'Category name may only contain letters, numbers, spaces, hyphens, and underscores.';
        console.error('[Validator] validateCategory:', msg);
        return { valid: false, error: msg };
      }

      // --- case-insensitive duplicate check ---
      const lowerName = nameStr.toLowerCase();
      const categories = Array.isArray(existingCategories) ? existingCategories : [];
      const isDuplicate = categories.some(function (cat) {
        return String(cat).toLowerCase() === lowerName;
      });

      if (isDuplicate) {
        const msg = 'A category with this name already exists.';
        console.warn('[Validator] validateCategory: duplicate detected —', nameStr);
        console.error('[Validator] validateCategory:', msg);
        return { valid: false, error: msg };
      }

      return { valid: true };
    }
  };

  // =========================================================
  // Transactions
  // =========================================================

  const Transactions = {
    /**
     * Validate and add a new transaction from form data.
     *
     * Steps:
     *  1. Validate via Validator.validateTransaction; on failure inject inline
     *     field errors and return early.
     *  2. Build a transaction object with a UUID id, trimmed name, amount
     *     rounded to 2 decimal places, category, and createdAt timestamp.
     *  3. Push to STATE.transactions; attempt Storage.save; on storage failure
     *     revert the push, show a dismissible error banner, and return.
     *
     * @param {{ name: string, amount: string, category: string }} formData
     */
    add: function (formData) {
      // --- 1. Validate ---
      var result = Validator.validateTransaction(formData);

      // Clear previous field errors.
      var errorSpans = document.querySelectorAll('.field-error');
      for (var i = 0; i < errorSpans.length; i++) {
        errorSpans[i].textContent = '';
      }

      if (!result.valid) {
        // Map of field id → error key in result.errors.
        var fieldMap = {
          'item-name':       'name',
          'amount':          'amount',
          'category-select': 'category'
        };

        Object.keys(fieldMap).forEach(function (fieldId) {
          var errorKey = fieldMap[fieldId];
          if (result.errors[errorKey]) {
            var field = document.getElementById(fieldId);
            if (field) {
              var sibling = field.nextElementSibling;
              if (sibling && sibling.classList.contains('field-error')) {
                sibling.textContent = result.errors[errorKey];
              }
            }
          }
        });

        return; // Prevent transaction from being created (Req 1.4).
      }

      // --- 2. Build transaction object ---
      var id;
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        id = crypto.randomUUID();
      } else {
        // Fallback for environments without crypto.randomUUID (Req design error-handling).
        id = Date.now().toString() + Math.random().toString(36).slice(2);
      }

      var transaction = {
        id:        id,
        name:      String(formData.name).trim(),
        amount:    Math.round(Number(formData.amount) * 100) / 100,
        category:  formData.category,
        createdAt: Date.now()
      };

      // --- 3. Persist then mutate STATE ---
      STATE.transactions.push(transaction);

      try {
        Storage.save(CONFIG.STORAGE_KEYS.transactions, STATE.transactions);
      } catch (e) {
        // Revert push on storage failure (Req 5.1).
        STATE.transactions.pop();
        showError('Could not save transaction: storage write failed. Please try again.', true);
        return;
      }

      // Storage succeeded — transaction is now persisted and in STATE.
      return true; // Signal success to the caller (Controller).
    },

    /**
     * Delete the transaction with the given id.
     *
     * The save is attempted BEFORE mutating STATE so that, on failure,
     * STATE is left untouched (Req 5.2).
     *
     * @param {string} id
     */
    delete: function (id) {
      var filtered = STATE.transactions.filter(function (t) {
        return t.id !== id;
      });

      // Attempt storage write with the filtered array before mutating STATE.
      try {
        Storage.save(CONFIG.STORAGE_KEYS.transactions, filtered);
      } catch (e) {
        // Do NOT mutate STATE on storage failure (Req 5.2).
        showError('Could not delete transaction: storage write failed. Please try again.', true);
        return;
      }

      // Storage succeeded — now update STATE.
      STATE.transactions = filtered;
      return true; // Signal success to the caller (Controller).
    }
  };

  // =========================================================
  // Categories
  // =========================================================

  const Categories = (function () {
    /**
     * Validate and add a new custom category name.
     *
     * Steps:
     *  1. Collect all existing names: DEFAULT_CATEGORIES concat STATE.categories.
     *  2. Run Validator.validateCategory(name, existingNames); on failure inject
     *     inline error into the category form's <span class="field-error"> and return early.
     *  3. Push name to STATE.categories.
     *  4. Attempt Storage.save; on storage failure revert the push, call showError,
     *     and return (Req 6.7).
     *
     * @param {string} name - The proposed category name from the category form.
     */
    function add(name) {
      // --- 1. Collect existing names ---
      var existingNames = CONFIG.DEFAULT_CATEGORIES.concat(STATE.categories);

      // --- 2. Validate ---
      var result = Validator.validateCategory(name, existingNames);

      // Find the category form's inline error span and clear any previous message.
      var categoryForm = document.getElementById('category-form');
      var errorSpan = categoryForm
        ? categoryForm.querySelector('span.field-error')
        : null;

      if (errorSpan) {
        errorSpan.textContent = '';
      }

      if (!result.valid) {
        // Inject inline error into the category form's <span class="field-error"> (Req 6.5, 6.6).
        if (errorSpan) {
          errorSpan.textContent = result.error || 'Invalid category name.';
        }
        return;
      }

      // --- 3. Push to STATE ---
      STATE.categories.push(name);

      // --- 4. Attempt Storage.save; revert on failure ---
      try {
        Storage.save(CONFIG.STORAGE_KEYS.categories, STATE.categories);
      } catch (e) {
        // Revert the push so STATE stays consistent (Req 6.7).
        STATE.categories.pop();
        showError('Could not save category: storage write failed. Please try again.', true);
        return;
      }

      // Storage succeeded — category is now persisted and in STATE.
    }

    return { add: add };
  }());

  // =========================================================
  // Renderer
  // =========================================================

  const Renderer = {
    /**
     * Subtask 9.1 — Update the balance display.
     *
     * Sums all transaction amounts from STATE, formats as "$X.XX" with exactly
     * two decimal places (rounded to the nearest cent), and sets the text content
     * of #balance-amount.  Renders "$0.00" when STATE.transactions is empty.
     *
     * Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5
     */
    renderBalanceDisplay: function () {
      var balanceEl = document.getElementById('balance-amount');
      if (!balanceEl) return;

      var total = STATE.transactions.reduce(function (sum, t) {
        return sum + t.amount;
      }, 0);

      // Round to nearest cent to avoid floating-point display artefacts.
      total = Math.round(total * 100) / 100;

      balanceEl.textContent = '$' + total.toFixed(2);
    },

    /**
     * Subtask 9.3 — Rebuild the transaction list.
     *
     * Sorts a shallow copy of STATE.transactions using Sort.comparator(STATE.sortKey),
     * then builds and injects <li> elements into #transaction-list.
     *
     * Each <li> contains:
     *  - A <span class="tx-name"> with the item name
     *  - A <span class="tx-amount"> formatted as "$X.XX"
     *  - A <span class="tx-category"> with the category label
     *  - A <button class="delete-btn" data-id="<uuid>"> Delete button
     *
     * When the list is empty an empty-state <li> is rendered instead.
     *
     * Validates: Requirements 2.1, 2.2, 2.3, 2.5, 2.6, 8.2
     */
    renderTransactionList: function () {
      var listEl = document.getElementById('transaction-list');
      if (!listEl) return;

      // Work on a sorted copy so STATE.transactions order is unchanged.
      var sorted = STATE.transactions.slice().sort(Sort.comparator(STATE.sortKey));

      // Clear existing content.
      listEl.innerHTML = '';

      if (sorted.length === 0) {
        var emptyLi = document.createElement('li');
        emptyLi.className = 'empty-state';
        emptyLi.textContent = 'No expenses recorded yet.';
        listEl.appendChild(emptyLi);
        return;
      }

      sorted.forEach(function (t) {
        var li = document.createElement('li');
        li.className = 'transaction-item';

        // Item name
        var nameSpan = document.createElement('span');
        nameSpan.className = 'tx-name';
        nameSpan.textContent = t.name;

        // Amount formatted as $X.XX
        var amountSpan = document.createElement('span');
        amountSpan.className = 'tx-amount';
        amountSpan.textContent = '$' + t.amount.toFixed(2);

        // Category label
        var categorySpan = document.createElement('span');
        categorySpan.className = 'tx-category';
        categorySpan.textContent = t.category;

        // Delete button with data-id
        var deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'delete-btn';
        deleteBtn.setAttribute('data-id', t.id);
        deleteBtn.setAttribute('aria-label', 'Delete ' + t.name);
        deleteBtn.textContent = 'Delete';

        li.appendChild(nameSpan);
        li.appendChild(amountSpan);
        li.appendChild(categorySpan);
        li.appendChild(deleteBtn);

        listEl.appendChild(li);
      });
    },

    /**
     * Subtask 11.1 — Render the spending-by-category pie chart.
     *
     * Algorithm:
     *  1. Aggregate STATE.transactions by category; skip categories with total ≤ 0.
     *  2. If there are no categories with a positive total, render an SVG placeholder text.
     *  3. If there is exactly one category, render a full <circle> (avoids zero-length arc).
     *  4. For multiple categories compute polar-to-Cartesian arc paths.
     *  5. Render an SVG <text> legend with color swatch, category name, and percentage.
     *
     * Color palette: first 3 slots map 1-to-1 with DEFAULT_CATEGORIES; further
     * custom categories cycle through the remaining palette slots.
     *
     * Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 6.8
     */
    renderPieChart: function () {
      var container = document.getElementById('pie-chart-container');
      if (!container) return;

      // ── 1. Aggregate by category ──────────────────────────────────────────
      var totals = {}; // { categoryName: number }
      STATE.transactions.forEach(function (t) {
        if (!totals[t.category]) {
          totals[t.category] = 0;
        }
        totals[t.category] += t.amount;
      });

      // Only keep categories with a positive total.
      var categories = Object.keys(totals).filter(function (cat) {
        return totals[cat] > 0;
      });

      // ── 2. No data — placeholder ──────────────────────────────────────────
      if (categories.length === 0) {
        var svgEmpty = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svgEmpty.setAttribute('width', '300');
        svgEmpty.setAttribute('height', '80');
        svgEmpty.setAttribute('role', 'img');
        svgEmpty.setAttribute('aria-label', 'No spending data');

        var msgText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        msgText.setAttribute('x', '150');
        msgText.setAttribute('y', '44');
        msgText.setAttribute('text-anchor', 'middle');
        msgText.setAttribute('dominant-baseline', 'middle');
        msgText.setAttribute('font-size', '15');
        msgText.setAttribute('fill', '#718096');
        msgText.setAttribute('font-family', 'system-ui, sans-serif');
        msgText.textContent = 'No spending data to display yet.';

        svgEmpty.appendChild(msgText);
        container.innerHTML = '';
        container.appendChild(svgEmpty);
        return;
      }

      // ── Color palette ─────────────────────────────────────────────────────
      // First 3 slots align with DEFAULT_CATEGORIES; extras wrap around slots 3+.
      var PALETTE = [
        '#4a7cf7', // Food      (slot 0)
        '#f7954a', // Transport (slot 1)
        '#38b48a', // Fun       (slot 2)
        '#e05c7e', // custom    (slot 3)
        '#9b6cf7', // custom    (slot 4)
        '#f7d44a', // custom    (slot 5)
        '#4acbf7', // custom    (slot 6)
        '#f74a4a', // custom    (slot 7)
        '#7ec94a', // custom    (slot 8)
        '#c47af7'  // custom    (slot 9)
      ];

      // Build a map: category → color.
      var allCategories = CONFIG.DEFAULT_CATEGORIES.concat(STATE.categories);
      var colorMap = {};
      allCategories.forEach(function (cat, idx) {
        colorMap[cat] = PALETTE[idx % PALETTE.length];
      });
      // Any category not in the known list (edge case) gets a fallback color.
      categories.forEach(function (cat) {
        if (!colorMap[cat]) {
          colorMap[cat] = PALETTE[Object.keys(colorMap).length % PALETTE.length];
        }
      });

      // ── Compute total ─────────────────────────────────────────────────────
      var grandTotal = categories.reduce(function (sum, cat) {
        return sum + totals[cat];
      }, 0);

      // ── SVG dimensions ────────────────────────────────────────────────────
      var cx = 130;
      var cy = 130;
      var r  = 110;
      var svgWidth  = 300;
      // Legend height: 28px per row, minimum enough for chart.
      var legendStartY = cy * 2 + 20; // below the pie circle
      var legendRowH   = 26;
      var svgHeight = legendStartY + categories.length * legendRowH + 16;

      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width',   svgWidth.toString());
      svg.setAttribute('height',  svgHeight.toString());
      svg.setAttribute('viewBox', '0 0 ' + svgWidth + ' ' + svgHeight);
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Spending by category pie chart');

      // ── 3. Single-category: full circle ──────────────────────────────────
      if (categories.length === 1) {
        var cat = categories[0];
        var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', cx.toString());
        circle.setAttribute('cy', cy.toString());
        circle.setAttribute('r',  r.toString());
        circle.setAttribute('fill', colorMap[cat]);
        svg.appendChild(circle);

      } else {
        // ── 4. Multiple categories: arc paths ──────────────────────────────
        var startAngle = -Math.PI / 2; // Start at 12 o'clock

        categories.forEach(function (cat) {
          var sliceFraction = totals[cat] / grandTotal;
          var sliceAngle    = sliceFraction * 2 * Math.PI;
          var endAngle      = startAngle + sliceAngle;

          // Polar to Cartesian
          var x1 = cx + r * Math.cos(startAngle);
          var y1 = cy + r * Math.sin(startAngle);
          var x2 = cx + r * Math.cos(endAngle);
          var y2 = cy + r * Math.sin(endAngle);

          var largeArc = sliceAngle > Math.PI ? 1 : 0;

          // "M cx,cy L x1,y1 A r,r 0 largeArc,1 x2,y2 Z"
          var d = [
            'M', cx + ',' + cy,
            'L', x1.toFixed(4) + ',' + y1.toFixed(4),
            'A', r + ',' + r, '0', largeArc + ',1',
                 x2.toFixed(4) + ',' + y2.toFixed(4),
            'Z'
          ].join(' ');

          var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', d);
          path.setAttribute('fill', colorMap[cat]);
          path.setAttribute('stroke', '#ffffff');
          path.setAttribute('stroke-width', '2');
          svg.appendChild(path);

          startAngle = endAngle;
        });
      }

      // ── 5. Legend ─────────────────────────────────────────────────────────
      categories.forEach(function (cat, idx) {
        var percentage = ((totals[cat] / grandTotal) * 100).toFixed(1) + '%';
        var rowY = legendStartY + idx * legendRowH;

        // Color swatch (small rect)
        var swatch = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        swatch.setAttribute('x',      '16');
        swatch.setAttribute('y',      (rowY).toString());
        swatch.setAttribute('width',  '14');
        swatch.setAttribute('height', '14');
        swatch.setAttribute('rx',     '3');
        swatch.setAttribute('fill',   colorMap[cat]);
        svg.appendChild(swatch);

        // Category name + percentage
        var label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x',                '38');
        label.setAttribute('y',                (rowY + 11).toString());
        label.setAttribute('dominant-baseline', 'middle');
        label.setAttribute('font-size',         '13');
        label.setAttribute('fill',              '#1a202c');
        label.setAttribute('font-family',       'system-ui, sans-serif');
        label.textContent = cat + ' — ' + percentage;
        svg.appendChild(label);
      });

      container.innerHTML = '';
      container.appendChild(svg);
    },

    /**
     * Subtask 12.1 — Render the monthly summary view.
     *
     * Algorithm:
     *  1. Group STATE.transactions by YYYY-MM derived from createdAt using
     *     new Date(t.createdAt).getFullYear() / .getMonth().
     *  2. Sort groups most-recent to oldest (descending YYYY-MM string).
     *  3. For each group render a <div class="monthly-group"> containing:
     *       - a <h3 class="monthly-label"> with the "Month YYYY" label
     *         (e.g. "June 2025")
     *       - a <span class="monthly-total"> with the group total as "$X.XX"
     *  4. When there are no transactions, render an empty-state message.
     *  5. Inject everything into <section id="monthly-summary">, replacing
     *     only the content after the existing <h2> heading.
     *
     * Validates: Requirements 7.1, 7.2, 7.3
     */
    renderMonthlySummary: function () {
      var section = document.getElementById('monthly-summary');
      if (!section) return;

      // ── 1. Group by YYYY-MM ───────────────────────────────────────────────
      var groups = {}; // { "2025-06": number, ... }

      STATE.transactions.forEach(function (t) {
        var d     = new Date(t.createdAt);
        var year  = d.getFullYear();
        var month = d.getMonth(); // 0-based

        // Zero-pad month to 2 digits so lexicographic sort works correctly.
        var key = year + '-' + (month < 10 ? '0' + month : String(month));

        if (!groups[key]) {
          groups[key] = 0;
        }
        groups[key] += t.amount;
      });

      // ── 2. Sort keys most-recent to oldest ────────────────────────────────
      var sortedKeys = Object.keys(groups).sort(function (a, b) {
        // Lexicographic descending works because keys are zero-padded YYYY-MM.
        if (a > b) return -1;
        if (a < b) return  1;
        return 0;
      });

      // ── 3 & 4. Build DOM content ──────────────────────────────────────────
      // Month names for label formatting.
      var MONTH_NAMES = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];

      // Remove everything in the section except the <h2> heading.
      var children = Array.prototype.slice.call(section.childNodes);
      children.forEach(function (node) {
        if (node.nodeName !== 'H2') {
          section.removeChild(node);
        }
      });

      if (sortedKeys.length === 0) {
        // Empty state.
        var emptyMsg = document.createElement('p');
        emptyMsg.className = 'empty-state';
        emptyMsg.textContent = 'No expenses recorded yet.';
        section.appendChild(emptyMsg);
        return;
      }

      sortedKeys.forEach(function (key) {
        // key format: "YYYY-MM" where MM is 0-based (0 = January).
        var parts      = key.split('-');
        var year       = parseInt(parts[0], 10);
        var monthIndex = parseInt(parts[1], 10); // 0-based
        var label      = MONTH_NAMES[monthIndex] + ' ' + year;

        // Round group total to nearest cent before formatting.
        var total = Math.round(groups[key] * 100) / 100;

        var groupDiv = document.createElement('div');
        groupDiv.className = 'monthly-group';

        var labelEl = document.createElement('h3');
        labelEl.className = 'monthly-label';
        labelEl.textContent = label;

        var totalEl = document.createElement('span');
        totalEl.className = 'monthly-total';
        totalEl.textContent = '$' + total.toFixed(2);

        groupDiv.appendChild(labelEl);
        groupDiv.appendChild(totalEl);
        section.appendChild(groupDiv);
      });
    },

    /**
     * Subtask 9.4 — Populate the category dropdown.
     *
     * Rebuilds the options in #category-select from DEFAULT_CATEGORIES plus
     * STATE.categories (custom categories).  Preserves the currently selected
     * value if it still exists in the new option set; otherwise falls back to
     * the first option.
     *
     * Validates: Requirements 1.2, 6.2, 6.4
     */
    renderCategoryDropdown: function () {
      var selectEl = document.getElementById('category-select');
      if (!selectEl) return;

      // Remember the current selection so we can restore it if still valid.
      var currentValue = selectEl.value;

      // Build the full ordered list: defaults first, then custom categories.
      var allCategories = CONFIG.DEFAULT_CATEGORIES.concat(STATE.categories);

      // Replace all options.
      selectEl.innerHTML = '';
      allCategories.forEach(function (cat) {
        var option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        selectEl.appendChild(option);
      });

      // Restore previous selection if it is still available.
      if (currentValue && allCategories.indexOf(currentValue) !== -1) {
        selectEl.value = currentValue;
      } else {
        // Default to first option.
        selectEl.selectedIndex = 0;
      }
    }
  };

  // =========================================================
  // Sort
  // =========================================================

  const Sort = {
    /**
     * Return a comparator function for the given sort key.
     *
     * Supported keys:
     *  - ""            → reverse chronological (createdAt descending)
     *  - "amount-asc"  → amount ascending; ties broken by name A–Z (case-insensitive)
     *  - "amount-desc" → amount descending; ties broken by name A–Z (case-insensitive)
     *  - "category-az" → category A–Z (case-insensitive)
     *
     * The returned function is suitable for use as the callback to Array.prototype.sort().
     * It does not mutate either argument.
     *
     * @param {string} key - One of "", "amount-asc", "amount-desc", "category-az"
     * @returns {function(Object, Object): number}
     */
    comparator: function (key) {
      switch (key) {
        case 'amount-asc':
          return function (a, b) {
            if (a.amount !== b.amount) {
              return a.amount - b.amount; // ascending
            }
            // Tie-break: name A–Z, case-insensitive (Req 8.4)
            return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
          };

        case 'amount-desc':
          return function (a, b) {
            if (a.amount !== b.amount) {
              return b.amount - a.amount; // descending
            }
            // Tie-break: name A–Z, case-insensitive (Req 8.4)
            return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
          };

        case 'category-az':
          return function (a, b) {
            return a.category.toLowerCase().localeCompare(b.category.toLowerCase());
          };

        default: // "" — reverse chronological (Req 2.6, 8.3)
          return function (a, b) {
            return b.createdAt - a.createdAt; // descending timestamp
          };
      }
    }
  };

  // =========================================================
  // Controller
  // =========================================================

  const Controller = {

    // -------------------------------------------------------
    // 13.1 — App initialization
    // -------------------------------------------------------
    init: function () {
      // --- localStorage availability (Req 5.4) ---
      if (!storageAvailable) {
        showError(
          'Local storage is unavailable in this browser. Your data will not be saved between sessions.',
          false // non-dismissible
        );
        // STATE remains at its defaults (empty arrays).
      } else {
        // --- Load transactions (Req 5.3) ---
        var rawTransactions = localStorage.getItem(CONFIG.STORAGE_KEYS.transactions);
        if (rawTransactions !== null) {
          try {
            var parsed = JSON.parse(rawTransactions);
            STATE.transactions = Array.isArray(parsed) ? parsed : [];
          } catch (e) {
            console.error('[Controller.init] Failed to parse transactions from localStorage:', e);
            console.error('[Controller.init] Raw value was:', rawTransactions);
            showError(
              'Your saved transaction data could not be read (it may be corrupted). Starting with an empty list.',
              false // non-dismissible
            );
            STATE.transactions = [];
          }
        }

        // --- Load categories (Req 6.4) ---
        var rawCategories = localStorage.getItem(CONFIG.STORAGE_KEYS.categories);
        if (rawCategories !== null) {
          try {
            var parsedCats = JSON.parse(rawCategories);
            STATE.categories = Array.isArray(parsedCats) ? parsedCats : [];
          } catch (e) {
            console.error('[Controller.init] Failed to parse categories from localStorage:', e);
            STATE.categories = [];
          }
        }
      }

      // --- Feature-detect crypto.randomUUID (Req 9.3 / design error-handling) ---
      // The Transactions module already falls back at add-time; this flag is
      // checked there. We simply ensure the detection has happened by the time
      // any add() call is made (which it has — the detection is inline in add()).

      // --- Initial render pass ---
      Renderer.renderCategoryDropdown();
      Renderer.renderTransactionList();
      Renderer.renderBalanceDisplay();
      Renderer.renderPieChart();
      Renderer.renderMonthlySummary();

      // Ensure the correct view is shown on load.
      Controller._applyView();

      // --- Wire all event listeners ---
      Controller._wireTransactionForm();
      Controller._wireTransactionList();
      Controller._wireCategoryForm();
      Controller._wireSortControl();
      Controller._wireNavButtons();
    },

    // -------------------------------------------------------
    // 13.2 — Transaction form submit handler
    // -------------------------------------------------------
    _wireTransactionForm: function () {
      var form = document.getElementById('transaction-form');
      if (!form) return;

      form.addEventListener('submit', function (e) {
        e.preventDefault();

        var formData = {
          name:     document.getElementById('item-name')     ? document.getElementById('item-name').value     : '',
          amount:   document.getElementById('amount')        ? document.getElementById('amount').value        : '',
          category: document.getElementById('category-select') ? document.getElementById('category-select').value : ''
        };

        var success = Transactions.add(formData);

        if (success) {
          // Re-render all affected regions (Req 1.5, 2.4, 3.2, 4.3, 7.4).
          Renderer.renderTransactionList();
          Renderer.renderBalanceDisplay();
          Renderer.renderPieChart();
          Renderer.renderMonthlySummary();

          // Reset the form: empty fields + category back to index 0 (Req 1.6).
          form.reset();
          var categorySelect = document.getElementById('category-select');
          if (categorySelect) {
            categorySelect.selectedIndex = 0;
          }
        }
      });
    },

    // -------------------------------------------------------
    // 13.3 — Transaction list delete handler (delegated)
    // -------------------------------------------------------
    _wireTransactionList: function () {
      var listEl = document.getElementById('transaction-list');
      if (!listEl) return;

      listEl.addEventListener('click', function (e) {
        // Walk up from the click target to find a .delete-btn.
        var target = e.target;
        while (target && target !== listEl) {
          if (target.classList && target.classList.contains('delete-btn')) {
            var id = target.getAttribute('data-id');
            if (id) {
              Transactions.delete(id);
              // Re-render all affected regions (Req 2.3, 2.4, 3.3, 4.3, 7.4).
              // Renders are idempotent — safe to call regardless of whether
              // Transactions.delete succeeded or returned early on storage failure.
              Renderer.renderTransactionList();
              Renderer.renderBalanceDisplay();
              Renderer.renderPieChart();
              Renderer.renderMonthlySummary();
            }
            return; // Handled — stop bubbling logic.
          }
          target = target.parentElement;
        }
      });
    },

    // -------------------------------------------------------
    // 13.4 — Custom category form submit handler
    // -------------------------------------------------------
    _wireCategoryForm: function () {
      var form = document.getElementById('category-form');
      if (!form) return;

      form.addEventListener('submit', function (e) {
        e.preventDefault();

        var input = document.getElementById('new-category');
        var name  = input ? input.value : '';

        // Categories.add handles validation and inline error display.
        // It only persists when valid; we check STATE.categories length
        // relative to before the call to detect success.
        var prevLength = STATE.categories.length;
        Categories.add(name);

        if (STATE.categories.length > prevLength) {
          // Category was successfully added — re-render dropdown (Req 6.1, 6.2).
          Renderer.renderCategoryDropdown();

          // Reset the category name input.
          if (input) {
            input.value = '';
          }
        }
      });
    },

    // -------------------------------------------------------
    // 13.5 — Sort control change handler
    // -------------------------------------------------------
    _wireSortControl: function () {
      var sortSelect = document.getElementById('sort-select');
      if (!sortSelect) return;

      sortSelect.addEventListener('change', function () {
        STATE.sortKey = sortSelect.value;
        // Re-render within the same task — well within 100 ms (Req 8.1, 8.2, 8.3).
        Renderer.renderTransactionList();
      });
    },

    // -------------------------------------------------------
    // 13.6 — Navigation button handlers
    // -------------------------------------------------------
    _wireNavButtons: function () {
      var btnMain    = document.getElementById('btn-main-view');
      var btnMonthly = document.getElementById('btn-monthly-view');

      if (btnMain) {
        btnMain.addEventListener('click', function () {
          STATE.activeView = 'main';
          Controller._applyView();
        });
      }

      if (btnMonthly) {
        btnMonthly.addEventListener('click', function () {
          STATE.activeView = 'monthly';
          Controller._applyView();
          // Re-render monthly summary on navigation (Req 7.3, 7.4).
          Renderer.renderMonthlySummary();
        });
      }
    },

    // -------------------------------------------------------
    // Helper — show/hide views and update aria-pressed state
    // -------------------------------------------------------
    _applyView: function () {
      var mainView       = document.getElementById('main-view');
      var monthlySection = document.getElementById('monthly-summary');
      var btnMain        = document.getElementById('btn-main-view');
      var btnMonthly     = document.getElementById('btn-monthly-view');

      if (STATE.activeView === 'monthly') {
        // Hide main view, show monthly summary.
        if (mainView)       { mainView.style.display       = 'none'; }
        if (monthlySection) { monthlySection.style.display = 'block'; }
        if (btnMain)        { btnMain.setAttribute('aria-pressed', 'false'); }
        if (btnMonthly)     { btnMonthly.setAttribute('aria-pressed', 'true'); }
      } else {
        // Show main view, hide monthly summary.
        if (mainView)       { mainView.style.display       = ''; }
        if (monthlySection) { monthlySection.style.display = 'none'; }
        if (btnMain)        { btnMain.setAttribute('aria-pressed', 'true'); }
        if (btnMonthly)     { btnMonthly.setAttribute('aria-pressed', 'false'); }
      }
    }
  };

  // =========================================================
  // Bootstrap — run after DOM is fully parsed.
  // The <script> tag is placed at the bottom of <body> so the
  // DOM is already available; DOMContentLoaded is still used as
  // a safety net for any edge-case deferred execution environment.
  // =========================================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', Controller.init.bind(Controller));
  } else {
    // DOM is already interactive or complete.
    Controller.init();
  }

})();
