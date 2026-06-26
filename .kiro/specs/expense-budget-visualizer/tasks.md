# Implementation Plan: Expense & Budget Visualizer

## Overview

Implement a zero-dependency, client-side expense tracker as three files: `index.html`, `css/style.css`, and `js/app.js`. The JavaScript is structured as a single IIFE containing named modules (CONFIG, STATE, Storage, Validator, Transactions, Categories, Renderer, Sort, Controller). All state is persisted to `localStorage`. Property-based tests are written with fast-check v3.x and run via `node --test`.

---

## Tasks

- [x] 1. Create project scaffold and HTML structure
  - Create `index.html` with semantic structure: error banner `<div id="error-banner">`, balance display `<span id="balance-amount">`, navigation buttons `#btn-main-view` / `#btn-monthly-view`, transaction form `<form id="transaction-form">` with `#item-name`, `#amount`, `#category-select`, and `<span class="field-error">` siblings for each field, custom category form `<form id="category-form">` with `#new-category`, sort control `<select id="sort-select">` with options `""`, `"amount-asc"`, `"amount-desc"`, `"category-az"`, transaction list `<ul id="transaction-list">` inside `.list-scroll-container`, and monthly summary `<section id="monthly-summary">`
  - Link `css/style.css` and `js/app.js` — no other external resources
  - Create `css/style.css` with base styles, responsive layout (320px–1920px, no horizontal scroll), hidden error banner (`display:none`), monthly summary hidden by default (`display:none`)
  - _Requirements: 1.1, 2.1, 9.1, 9.2, 10.3_

- [x] 2. Implement CONFIG, STATE, and Storage module
  - [x] 2.1 Write CONFIG and STATE inside the IIFE in `js/app.js`
    - Define `CONFIG` constants: `STORAGE_KEYS = { transactions: 'ebv_transactions', categories: 'ebv_categories' }`, `DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun']`, validation limits (name 1–100, amount 0.01–999,999,999.99, category name 1–50, allowed chars `[A-Za-z0-9 \-_]`)
    - Define mutable `STATE = { transactions: [], categories: [], sortKey: '', activeView: 'main' }`
    - _Requirements: 5.3, 6.1, 8.3_
  - [x] 2.2 Implement Storage module
    - Write `Storage.load(key)` — `JSON.parse(localStorage.getItem(key))` wrapped in `try/catch`; returns parsed value or `null`
    - Write `Storage.save(key, value)` — `localStorage.setItem(key, JSON.stringify(value))` wrapped in `try/catch`; throws on failure so callers can handle quota errors
    - Detect `localStorage` unavailability on first access; set a module-level `storageAvailable` flag
    - _Requirements: 5.1, 5.2, 5.4_

- [x] 3. Implement error banner component
  - [x] 3.1 Write `showError(message, dismissible)` and `hideError()` functions
    - `showError` sets `#error-banner` text, appends a close button only when `dismissible === true`, and removes `display:none`
    - `hideError` hides the banner and clears its content
    - _Requirements: 5.1, 5.2, 5.4, 6.7_

- [-] 4. Implement Validator module
  - [x] 4.1 Write `Validator.validateTransaction(input)`
    - Validate `name`: trim, reject empty/whitespace-only, reject length outside 1–100
    - Validate `amount`: reject non-numeric, ≤ 0, > 999,999,999.99, more than 2 decimal places
    - Validate `category`: reject empty string
    - Return `{ valid: boolean, errors: { name?, amount?, category? } }`
    - _Requirements: 1.3, 1.4_
  - [ ] 4.2 Write property test for Validator — Property 2: Whitespace-only and invalid names are rejected
    - **Property 2: Whitespace-only and invalid names are rejected**
    - **Validates: Requirements 1.3, 1.4**
    - Use `fc.string` filtered to whitespace-only strings or strings with length 0 or > 100; assert `Validator.validateTransaction` returns `valid: false`
    - Tag: `// Feature: expense-budget-visualizer, Property 2: Whitespace-only and invalid names are rejected`
  - [ ] 4.3 Write property test for Validator — Property 3: Invalid amounts are rejected
    - **Property 3: Invalid amounts are rejected**
    - **Validates: Requirements 1.3, 1.4**
    - Use `fc.float` outside `[0.01, 999_999_999.99]`, strings, and values with > 2 decimal places; assert `Validator.validateTransaction` returns `valid: false`
    - Tag: `// Feature: expense-budget-visualizer, Property 3: Invalid amounts are rejected`
  - [ ] 4.4 Write `Validator.validateCategory(name, existingCategories)`
    - Reject empty name, length > 50, characters outside `[A-Za-z0-9 \-_]`; log validation error to console
    - Perform case-insensitive duplicate check against `existingCategories`; log if duplicate; log validation error to console
    - Return `{ valid: boolean, error?: string }`
    - _Requirements: 6.5, 6.6_
  - [ ] 4.5 Write property test for Validator — Property 9: Duplicate custom categories are rejected (case-insensitive)
    - **Property 9: Duplicate custom categories are rejected (case-insensitive)**
    - **Validates: Requirements 6.5**
    - Use `fc.string` of valid category names; insert once; attempt insert again with same name in varying case; assert second call returns `valid: false`
    - Tag: `// Feature: expense-budget-visualizer, Property 9: Duplicate custom categories are rejected (case-insensitive)`

- [x] 5. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [-] 6. Implement Transactions module
  - [x] 6.1 Write `Transactions.add(formData)`
    - Run `Validator.validateTransaction`; on failure inject inline field errors into `<span class="field-error">` siblings and return early
    - Build transaction object: `id` via `crypto.randomUUID()` with `Date.now().toString() + Math.random().toString(36).slice(2)` fallback, `name` (trimmed), `amount` (rounded to 2 decimal places via `Math.round(v * 100) / 100`), `category`, `createdAt: Date.now()`
    - Push to `STATE.transactions`; attempt `Storage.save`; on storage failure revert the push, call `showError`, and return
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 5.1_
  - [ ] 6.2 Write property test for Transactions — Property 1: Transaction addition grows the list
    - **Property 1: Transaction addition grows the list**
    - **Validates: Requirements 1.5**
    - Use `fc.array` of valid transaction objects plus one additional valid transaction; assert `STATE.transactions.length` increases by exactly 1
    - Tag: `// Feature: expense-budget-visualizer, Property 1: Transaction addition grows the list`
  - [ ] 6.3 Write property test for Transactions — Property 5: Transaction persistence round-trip
    - **Property 5: Transaction persistence round-trip**
    - **Validates: Requirements 5.1, 5.3**
    - Use `fc.record` generating valid transaction fields; serialize via `Storage.save` then `Storage.load`; assert deep equality of all fields (`id`, `name`, `amount`, `category`, `createdAt`)
    - Tag: `// Feature: expense-budget-visualizer, Property 5: Transaction persistence round-trip`
  - [x] 6.4 Write `Transactions.delete(id)`
    - Find transaction by `id` in `STATE.transactions`; attempt `Storage.save` with the filtered array; on storage failure call `showError` and return without mutating STATE
    - On success remove from `STATE.transactions`
    - _Requirements: 2.3, 2.4, 5.2_

- [-] 7. Implement Categories module
  - [x] 7.1 Write `Categories.add(name)`
    - Collect existing names from `DEFAULT_CATEGORIES` concat `STATE.categories`; run `Validator.validateCategory`; on failure inject inline error into category form's `<span class="field-error">` and return early
    - Push to `STATE.categories`; attempt `Storage.save`; on storage failure revert push, call `showError`, return
    - _Requirements: 6.1, 6.2, 6.3, 6.7_
  - [ ] 7.2 Write property test for Categories — Property 6: Category persistence round-trip
    - **Property 6: Category persistence round-trip**
    - **Validates: Requirements 6.2, 6.3, 6.4**
    - Use `fc.string` of valid category names; save via `Categories.add`; serialize then parse; assert the name appears in the deserialized category list
    - Tag: `// Feature: expense-budget-visualizer, Property 6: Category persistence round-trip`

- [-] 8. Implement Sort module
  - [x] 8.1 Write `Sort.comparator(key)`
    - Return a comparator function for each key: `""` → reverse chronological (`createdAt` desc), `"amount-asc"` → amount ascending with name A–Z tie-break, `"amount-desc"` → amount descending with name A–Z tie-break, `"category-az"` → category A–Z
    - _Requirements: 8.1, 8.4_
  - [ ] 8.2 Write property test for Sort — Property 8: Sort stability — amount sort breaks ties alphabetically
    - **Property 8: Sort stability — amount sort breaks ties alphabetically**
    - **Validates: Requirements 8.4**
    - Use `fc.array` of transaction records sharing the same `amount`; apply `Sort.comparator("amount-asc")`; assert resulting order is alphabetical by `name` (case-insensitive A–Z)
    - Tag: `// Feature: expense-budget-visualizer, Property 8: Sort stability — amount sort breaks ties alphabetically`

- [-] 9. Implement Renderer module — balance and transaction list
  - [x] 9.1 Write `renderBalanceDisplay()`
    - Sum all `STATE.transactions.map(t => t.amount)` with `reduce`; format as `$X.XX` (2 decimal places, round to nearest cent); update `#balance-amount` text
    - Render `$0.00` when `STATE.transactions` is empty
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  - [ ] 9.2 Write property test for Renderer — Property 4: Balance equals sum of all transaction amounts
    - **Property 4: Balance equals sum of all transaction amounts**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
    - Use `fc.array` of valid transaction objects; populate `STATE.transactions`; call the pure balance-sum helper; assert result string equals `'$' + sum.toFixed(2)`
    - Tag: `// Feature: expense-budget-visualizer, Property 4: Balance equals sum of all transaction amounts`
  - [x] 9.3 Write `renderTransactionList()`
    - Apply `Sort.comparator(STATE.sortKey)` to a copy of `STATE.transactions`
    - Build `<li>` elements: name text, `$X.XX` amount, category label, delete button with `data-id`
    - Render empty-state message when list is empty
    - Replace `<ul id="transaction-list">` innerHTML
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 8.2_
  - [-] 9.4 Write `renderCategoryDropdown()`
    - Populate `#category-select` with `DEFAULT_CATEGORIES` plus `STATE.categories`; preserve current selection if still present
    - _Requirements: 1.2, 6.2, 6.4_

- [x] 10. Checkpoint — Ensure all tests pass, ask the user if questions arise.

- [-] 11. Implement Renderer module — pie chart
  - [x] 11.1 Write `renderPieChart()`
    - Aggregate `STATE.transactions` by category (sum amounts per category); skip categories with total ≤ 0
    - For a single-category case render a full `<circle>` SVG element instead of a zero-length arc
    - For multiple categories compute polar-to-Cartesian arc paths: `x = cx + r * Math.cos(angle)`, `y = cy + r * Math.sin(angle)`; build `<path>` elements with `d="M cx,cy L x1,y1 A r,r 0 largeArc,1 x2,y2 Z"`
    - Assign colors from a fixed palette array; custom categories cycle through remaining slots
    - Render an SVG `<text>` legend block with category name, color swatch, and percentage of total
    - Render a placeholder `<text>` message when no transactions exist
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 6.8_
  - [ ] 11.2 Write property test for Renderer — Property 7: Pie chart slices cover all categories with transactions
    - **Property 7: Pie chart slices cover all categories with transactions**
    - **Validates: Requirements 4.1, 4.2, 6.8**
    - Use `fc.array` of valid transaction objects (varied categories); call the pure category-aggregation helper from `renderPieChart`; assert the set of output category keys equals `new Set(transactions.map(t => t.category))`
    - Tag: `// Feature: expense-budget-visualizer, Property 7: Pie chart slices cover all categories with transactions`

- [-] 12. Implement Renderer module — monthly summary
  - [x] 12.1 Write `renderMonthlySummary()`
    - Group `STATE.transactions` by `YYYY-MM` derived from `createdAt` using `new Date(t.createdAt)` → `.getFullYear()` / `.getMonth()`
    - Sort groups most-recent to oldest
    - Render month-year label (e.g., "June 2025") and `$X.XX` total for each group into `<section id="monthly-summary">`
    - _Requirements: 7.1, 7.2, 7.3_
  - [ ] 12.2 Write property test for Renderer — Property 10: Monthly summary totals match filtered transaction sums
    - **Property 10: Monthly summary totals match filtered transaction sums**
    - **Validates: Requirements 7.1, 7.2**
    - Use `fc.array` of valid transactions spanning multiple months; call the pure monthly-grouping helper; for each group assert displayed total equals `transactions.filter(t => sameMonth(t)).reduce((s, t) => s + t.amount, 0)`
    - Tag: `// Feature: expense-budget-visualizer, Property 10: Monthly summary totals match filtered transaction sums`

- [x] 13. Implement Controller and wire everything together
  - [x] 13.1 Write app initialization logic
    - Detect `localStorage` availability; if unavailable show non-dismissible error banner, start with empty STATE
    - Load transactions via `Storage.load('ebv_transactions')`; on parse error show non-dismissible banner and log error + raw value to console; otherwise populate `STATE.transactions`
    - Load categories via `Storage.load('ebv_categories')`; populate `STATE.categories`
    - Feature-detect `crypto.randomUUID`; set fallback flag
    - Call `renderCategoryDropdown()`, `renderTransactionList()`, `renderBalanceDisplay()`, `renderPieChart()`, `renderMonthlySummary()`
    - _Requirements: 5.3, 5.4, 6.4, 9.3_
  - [x] 13.2 Wire transaction form submit handler
    - Listen on `#transaction-form` `submit`; call `Transactions.add(formData)`; on success call `renderTransactionList()`, `renderBalanceDisplay()`, `renderPieChart()`, `renderMonthlySummary()`, reset form to empty fields with category reset to index 0
    - _Requirements: 1.5, 1.6, 2.4, 3.2, 4.3, 7.4_
  - [x] 13.3 Wire transaction list delete handler
    - Attach delegated `click` listener on `<ul id="transaction-list">`; detect `.delete-btn` target; read `data-id`; call `Transactions.delete(id)`; on success call `renderTransactionList()`, `renderBalanceDisplay()`, `renderPieChart()`, `renderMonthlySummary()`
    - _Requirements: 2.3, 2.4, 3.3, 4.3, 7.4_
  - [x] 13.4 Wire custom category form submit handler
    - Listen on `#category-form` `submit`; call `Categories.add(name)`; on success call `renderCategoryDropdown()` and reset `#new-category` input
    - _Requirements: 6.1, 6.2_
  - [x] 13.5 Wire sort control change handler
    - Listen on `#sort-select` `change`; set `STATE.sortKey` to selected value; call `renderTransactionList()` within 100 ms
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 13.6 Wire navigation button handlers
    - Listen on `#btn-main-view` and `#btn-monthly-view`; toggle `STATE.activeView`; show/hide main view and `#monthly-summary` section by toggling CSS class; call `renderMonthlySummary()` when switching to monthly view
    - _Requirements: 7.3, 7.4, 7.5_

- [ ] 14. Final checkpoint — Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery.
- Each task references specific requirements for traceability.
- All property-based tests use fast-check v3.x running under `node --test`; pure logic is extracted to a CommonJS-compatible helper file so tests can run without a browser.
- DOM-touching renderer functions are covered by unit tests with jsdom rather than property-based tests.
- Checkpoints ensure incremental validation after each major module is wired in.
- The entire JS implementation lives inside a single IIFE in `js/app.js` — no ES modules, no build step.

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "3.1"] },
    { "id": 1, "tasks": ["2.2", "4.1", "4.4"] },
    { "id": 2, "tasks": ["4.2", "4.3", "4.5", "6.1", "7.1", "8.1"] },
    { "id": 3, "tasks": ["6.2", "6.3", "6.4", "7.2", "8.2", "9.1", "9.3", "9.4"] },
    { "id": 4, "tasks": ["9.2", "11.1", "12.1"] },
    { "id": 5, "tasks": ["11.2", "12.2", "13.1"] },
    { "id": 6, "tasks": ["13.2", "13.3", "13.4", "13.5", "13.6"] }
  ]
}
```
