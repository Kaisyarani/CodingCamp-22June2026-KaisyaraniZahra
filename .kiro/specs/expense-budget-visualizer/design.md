# Design Document

## Overview

The Expense & Budget Visualizer is a zero-dependency, client-side web application delivered as three files: `index.html`, `css/style.css`, and `js/app.js`. All application state lives in the browser's `localStorage`. There is no build step, no server, and no external libraries — the app opens directly from the file system or from inside a browser extension package.

The architecture is a vanilla MVC-style single-page application. A central in-memory state object is the single source of truth during a session. Every user interaction mutates that state, persists it to `localStorage`, then calls a render pass that repaints the affected UI regions.

```mermaid
flowchart TD
    User -->|interacts| UI
    UI -->|dispatches event| Controller
    Controller -->|reads / writes| Storage[localStorage]
    Controller -->|updates| State[In-Memory State]
    State -->|drives| Renderer
    Renderer -->|paints| UI
```

---

## Architecture

### Module Boundaries

`js/app.js` is organized into logical sections separated by comments. No ES modules are used (to preserve file:// compatibility and extension compatibility). Instead, the single file exposes a small set of named functions inside an IIFE (Immediately Invoked Function Expression) to avoid polluting the global scope.

```
app.js
├── CONFIG          – constants (storage keys, default categories, limits)
├── STATE           – single mutable object; never accessed from HTML
├── Storage         – thin wrappers around localStorage (get, set, clear)
├── Validator       – pure functions for form and category input validation
├── Transactions    – CRUD operations that update STATE and call Storage
├── Categories      – CRUD operations for custom categories
├── Renderer        – functions that rebuild each UI region from STATE
│   ├── renderBalanceDisplay()
│   ├── renderTransactionList()
│   ├── renderPieChart()
│   ├── renderMonthlySummary()
│   └── renderCategoryDropdown()
├── Sort            – comparator factory, applies active sort to transaction array
└── Controller      – event listeners wired to DOM; calls Transactions/Categories, then Renderer
```

### Rendering Strategy

Every mutation follows the same three-step cycle:

1. **Mutate STATE** (in-memory).
2. **Persist STATE** to `localStorage` via `Storage.save()`.
3. **Re-render affected regions** by calling only the relevant `Renderer.*` functions.

Re-renders are synchronous and triggered inside the same event callback, so UI updates happen within the same JavaScript task — well within the 100 ms budget.

### Extension Compatibility

The app uses no `fetch`, no `XMLHttpRequest`, no `eval`, and no dynamic `import()`. The manifest can declare the HTML file as a popup or side-panel page. `localStorage` is scoped per extension origin in Chrome/Edge/Firefox and per the extension's `browser.storage.local` fallback is not needed because `window.localStorage` is available inside extension popups in all four target browsers.

---

## Components and Interfaces

### 1. Input Form

**HTML element**: `<form id="transaction-form">`

| Field | Type | Validation |
|---|---|---|
| `#item-name` | `<input type="text">` | 1–100 chars |
| `#amount` | `<input type="number" step="0.01">` | 0.01–999,999,999.99, ≤ 2 decimal places |
| `#category-select` | `<select>` | non-empty selection |

Inline error messages are injected into `<span class="field-error">` siblings placed immediately after each field. On successful submission the form resets via `form.reset()` and the category dropdown is restored to index 0.

### 2. Custom Category Control

A separate `<form id="category-form">` with a single `<input id="new-category">` and an Add button. Validation rules: 1–50 chars, only `[A-Za-z0-9 \-_]`. Case-insensitive duplicate check is performed against the current dropdown options before saving.

### 3. Transaction List

**HTML element**: `<ul id="transaction-list">` inside a `<div class="list-scroll-container">` with `overflow-y: auto`.

Each `<li>` contains:
- Item name (text node)
- Amount (`$X.XX`)
- Category label
- Delete button (`<button class="delete-btn" data-id="<uuid>">`)

The delete button carries the transaction `id` in a `data-id` attribute so the Controller can look up and remove the correct record.

### 4. Sort Control

`<select id="sort-select">` with options:
- `""` — Default (reverse chronological)
- `"amount-asc"` — Amount: Low → High
- `"amount-desc"` — Amount: High → Low
- `"category-az"` — Category: A → Z

The active sort key is stored in `STATE.sortKey` (session-only; resets on reload).

### 5. Balance Display

`<span id="balance-amount">` inside a prominent header region. Updated by `renderBalanceDisplay()` which sums all `transaction.amount` values from STATE and formats the result.

### 6. Pie Chart

A pure SVG pie chart drawn programmatically in `renderPieChart()`. No canvas, no third-party library.

- Each category gets a `<path>` element computed from polar-to-cartesian math.
- A `<text>` legend block is rendered below or beside the SVG.
- Colors are assigned from a fixed palette array; custom categories cycle through remaining palette slots.
- When no transactions exist, an SVG `<text>` placeholder is rendered instead.

### 7. Monthly Summary View

A second "page" toggled by adding/removing a CSS class on a root container. Implemented as `<section id="monthly-summary">` with `display: none` by default. `renderMonthlySummary()` groups transactions by `YYYY-MM` and renders a table of month-year label + total.

### 8. Navigation

Two `<button>` elements (`#btn-main-view`, `#btn-monthly-view`) toggle visibility between the main view and the monthly summary section. No hash routing or browser history manipulation.

---

## Data Models

### Transaction

```js
{
  id:        string,   // crypto.randomUUID() or Date.now().toString() fallback
  name:      string,   // 1–100 characters
  amount:    number,   // float, rounded to 2 decimal places before storage
  category:  string,   // category label string
  createdAt: number    // Date.now() timestamp (milliseconds since epoch)
}
```

### Category

```js
{
  name: string  // 1–50 characters, unique case-insensitively
}
```

### In-Memory State

```js
const STATE = {
  transactions: [],   // Transaction[]  – ordered by createdAt desc by default
  categories:   [],   // string[]       – custom category names only
  sortKey:      "",   // "" | "amount-asc" | "amount-desc" | "category-az"
  activeView:   "main" // "main" | "monthly"
};
```

### localStorage Schema

| Key | Value |
|---|---|
| `ebv_transactions` | JSON-serialized `Transaction[]` |
| `ebv_categories` | JSON-serialized `string[]` (custom category names) |

Reads are wrapped in `try/catch`. If `JSON.parse` throws, the app starts with empty arrays and surfaces a non-dismissible error banner.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Transaction addition grows the list

*For any* transaction list and any valid transaction (non-empty name 1–100 chars, amount 0.01–999,999,999.99 with ≤ 2 decimal places, non-empty category), adding it to the list SHALL result in the transaction list length increasing by exactly 1.

**Validates: Requirements 1.5**

---

### Property 2: Whitespace-only and invalid names are rejected

*For any* string composed entirely of whitespace characters, or any string with length 0 or length > 100, the Validator SHALL reject it and the transaction list SHALL remain unchanged.

**Validates: Requirements 1.3, 1.4**

---

### Property 3: Invalid amounts are rejected

*For any* value that is not a number, is ≤ 0, is > 999,999,999.99, or has more than 2 decimal places, the Validator SHALL reject it and the transaction list SHALL remain unchanged.

**Validates: Requirements 1.3, 1.4**

---

### Property 4: Balance equals sum of all transaction amounts

*For any* collection of transactions in STATE, the value rendered in Balance_Display SHALL equal the arithmetic sum of all `transaction.amount` values, formatted to exactly 2 decimal places with the "$" prefix.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

---

### Property 5: Transaction persistence round-trip

*For any* valid transaction that is added to the list, serializing STATE to localStorage and then reading it back SHALL yield an equivalent transaction object (same id, name, amount, category, createdAt).

**Validates: Requirements 5.1, 5.3**

---

### Property 6: Category persistence round-trip

*For any* valid custom category name that is saved, serializing categories to localStorage and then reading it back SHALL yield the same category name in the dropdown.

**Validates: Requirements 6.2, 6.3, 6.4**

---

### Property 7: Pie chart slices cover all categories with transactions

*For any* collection of transactions, the set of category labels represented by pie chart slices SHALL equal exactly the set of categories that have at least one transaction with a positive amount.

**Validates: Requirements 4.1, 4.2, 6.8**

---

### Property 8: Sort stability — amount sort breaks ties alphabetically

*For any* two transactions with equal amounts under an amount-based sort, the transaction whose item name comes first alphabetically (A–Z, case-insensitive) SHALL appear before the other.

**Validates: Requirements 8.4**

---

### Property 9: Duplicate custom categories are rejected (case-insensitive)

*For any* custom category name, if a category whose name matches case-insensitively already exists in the dropdown, the Validator SHALL reject the new entry and the dropdown SHALL remain unchanged.

**Validates: Requirements 6.5**

---

### Property 10: Monthly summary totals match filtered transaction sums

*For any* month-year group in the Monthly_Summary view, the displayed total SHALL equal the sum of `transaction.amount` for all transactions whose `createdAt` falls within that calendar month and year.

**Validates: Requirements 7.1, 7.2**

---

## Error Handling

| Failure scenario | Detection | Recovery |
|---|---|---|
| `localStorage` quota exceeded on write | `try/catch` around `localStorage.setItem` | Do not mutate STATE; display a dismissible error banner above the form; log to console |
| `localStorage` unavailable (e.g., extension `storage` policy, private mode block) | `try/catch` on first access in Storage module | Start with empty in-memory state; show a non-dismissible top banner; log to console |
| Malformed JSON in `localStorage` on init | `try/catch` around `JSON.parse` | Treat as empty data; show non-dismissible banner; log error + raw value to console |
| `localStorage` write fails on delete | `try/catch` around `localStorage.setItem` | Do not remove the item from STATE or UI; show dismissible error banner; log to console |
| `crypto.randomUUID` unavailable (old browsers) | Feature-detect at startup | Fall back to `Date.now().toString() + Math.random().toString(36).slice(2)` |
| SVG pie chart math edge case (single category = 100%) | Guard in arc calculation | Render a full circle `<circle>` instead of a zero-length arc path |

### Error Banner Component

A `<div id="error-banner">` sits at the top of the DOM, hidden by default (`display: none`). Functions `showError(message, dismissible)` and `hideError()` toggle it. Non-dismissible banners omit the close button.

---

## Testing Strategy

### Unit Tests

Unit tests focus on pure functions where behavior is deterministic:

- `Validator.validateTransaction(input)` — correct accept/reject for boundary values (name length edges, amount edges, decimal precision).
- `Validator.validateCategory(name, existingCategories)` — duplicate detection, character whitelist, length edges.
- `Sort.comparator(key)` — correct ordering for each sort key including tie-breaking.
- `renderBalanceDisplay()` — correct sum and formatting for 0, 1, and many transactions.
- `renderMonthlySummary()` — correct grouping and totals by month-year.
- Amount formatting helper — `$0.00`, `$1,234.56`, rounding of `$0.005`.

### Property-Based Tests

Property-based tests use [fast-check](https://github.com/dubzzz/fast-check) (v3.x) for JavaScript. Each property test runs a minimum of 100 iterations.

**PBT configuration note**: Because this is a plain JS project with no build step, property tests are run in a Node.js test file that imports the pure logic functions extracted to a CommonJS-compatible helper (or via a lightweight test runner like `node --test`). The renderer functions that touch the DOM are excluded from PBT and covered by unit tests with jsdom.

Each property test is tagged with a comment in the format:
`// Feature: expense-budget-visualizer, Property <N>: <property_text>`

| Property | Test description |
|---|---|
| Property 1 | `fc.array` of valid transactions; add one more; assert `STATE.transactions.length` increased by 1 |
| Property 2 | `fc.string` filtered to whitespace-only or out-of-range lengths; assert Validator returns error |
| Property 3 | `fc.float` outside valid range or `fc.string`; assert Validator returns error |
| Property 4 | `fc.array` of valid transactions; assert `sum(amounts)` equals rendered balance value |
| Property 5 | `fc.record` generating valid transactions; serialize → parse; assert deep equality |
| Property 6 | `fc.string` of valid category names; serialize → parse; assert name appears in dropdown data |
| Property 7 | `fc.array` of valid transactions; assert pie chart categories equal `new Set(transactions.map(t => t.category))` |
| Property 8 | `fc.array` of transactions with same amount; assert sort order is alphabetical by name |
| Property 9 | `fc.string` of valid category name; insert once; insert again (same name, varying case); assert second insert rejected |
| Property 10 | `fc.array` of valid transactions spanning multiple months; assert each monthly total equals filtered sum |

### Integration / Smoke Tests

- Open `index.html` in each target browser (Chrome, Firefox, Edge, Safari) and verify the app reaches interactive state within 3 seconds on a local file:// URL.
- Package as a browser extension and verify the popup opens and all interactions work without console errors.
- Verify no horizontal scrollbar appears at viewport widths 320px, 768px, 1280px, and 1920px using browser DevTools responsive mode.
- Simulate a `localStorage` quota error by mocking `localStorage.setItem` to throw; verify the error banner appears and STATE is not mutated.
