# Requirements Document

## Introduction

The Expense & Budget Visualizer is a client-side web application that helps users track personal expenses and visualize spending distribution by category. Built with plain HTML, CSS, and Vanilla JavaScript, it stores all data in the browser's Local Storage — no backend or setup required. Users can add and delete transactions, view a running total balance, explore spending breakdowns via a pie chart, manage custom categories, review a monthly summary, and sort their transaction list.

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single expense record consisting of an item name, amount, and category.
- **Category**: A label grouping transactions (e.g., Food, Transport, Fun, or any user-defined label).
- **Custom_Category**: A user-defined category name added beyond the default set.
- **Transaction_List**: The scrollable UI component that displays all saved transactions.
- **Balance_Display**: The UI element at the top of the page showing the computed total balance.
- **Pie_Chart**: The visual chart component that shows spending distribution by category.
- **Input_Form**: The form component through which users enter new transaction data.
- **Monthly_Summary**: An aggregated view that groups and totals transactions by calendar month.
- **Local_Storage**: The browser's built-in key-value persistence API used as the sole data store.
- **Validator**: The client-side logic that checks form input before a transaction is saved.

---

## Requirements

### Requirement 1: Transaction Input Form

**User Story:** As a user, I want to fill in a form with an item name, amount, and category so that I can record a new expense quickly.

#### Acceptance Criteria

1. THE Input_Form SHALL contain a text field for item name, a numeric field for amount, and a dropdown for category selection.
2. THE Input_Form SHALL populate the category dropdown with at least the default categories: Food, Transport, and Fun.
3. WHEN the user submits the Input_Form, THE Validator SHALL verify that the item name field contains between 1 and 100 characters, the amount field contains a numeric value between 0.01 and 999,999,999.99 with no more than 2 decimal places, and a category is selected.
4. IF the Validator detects a missing or invalid field, THEN THE Input_Form SHALL display an inline error message identifying which field requires correction and SHALL prevent the Transaction from being created.
5. WHEN all fields pass validation, THE App SHALL create a new Transaction and add it to the Transaction_List.
6. WHEN a Transaction is successfully added, THE Input_Form SHALL reset the item name field to an empty string, the amount field to an empty value, and the category dropdown to the first default category option.

---

### Requirement 2: Transaction List

**User Story:** As a user, I want to see a scrollable list of all my transactions so that I can review my spending history at a glance.

#### Acceptance Criteria

1. THE Transaction_List SHALL display every saved Transaction in a scrollable container.
2. THE Transaction_List SHALL show the item name formatted as text, the amount formatted with a currency symbol and exactly two decimal places, and the category label for each Transaction.
3. THE Transaction_List SHALL provide a delete control for each Transaction that removes only that specific Transaction when activated, with no confirmation step required.
4. WHEN a Transaction is deleted, THE App SHALL remove it from Local_Storage and update the Transaction_List, Balance_Display, and Pie_Chart within 100 milliseconds.
5. WHILE the Transaction_List contains no transactions, THE App SHALL display an empty-state message indicating that no expenses have been recorded.
6. THE Transaction_List SHALL display Transactions in reverse chronological order (most recently added first) when no sort order has been selected by the user.

---

### Requirement 3: Total Balance Display

**User Story:** As a user, I want to see my total spending balance at the top of the page so that I always know how much I have spent in total.

#### Acceptance Criteria

1. THE Balance_Display SHALL show the sum of the amounts of all Transactions currently stored.
2. WHEN a Transaction is added, THE Balance_Display SHALL update to reflect the new total within the same render cycle.
3. WHEN a Transaction is deleted, THE Balance_Display SHALL update to reflect the reduced total within the same render cycle.
4. THE Balance_Display SHALL format the total amount with the "$" currency symbol and exactly two decimal places, rounding the underlying value to the nearest cent before display.
5. WHILE no Transactions exist, THE Balance_Display SHALL show "$0.00".

---

### Requirement 4: Pie Chart Visualization

**User Story:** As a user, I want a pie chart showing my spending by category so that I can quickly understand where my money is going.

#### Acceptance Criteria

1. THE Pie_Chart SHALL render a visual slice for each Category that has at least one Transaction.
2. EACH slice of the Pie_Chart SHALL represent the proportion of that Category's total amount relative to the overall spending total.
3. WHEN a Transaction is added or deleted, THE Pie_Chart SHALL re-render to reflect the updated category totals without requiring a page reload.
4. THE Pie_Chart SHALL display a legend identifying each Category with its name, a visually distinct color unique to that Category, and its percentage of the total spending.
5. WHILE no Transactions exist, THE Pie_Chart SHALL display a visible text message indicating there is no spending data to show.

---

### Requirement 5: Local Storage Persistence

**User Story:** As a user, I want my transactions to persist between browser sessions so that I do not lose my data when I close or refresh the page.

#### Acceptance Criteria

1. WHEN a Transaction is added and the Local_Storage write succeeds, THE App SHALL update the Transaction_List, Balance_Display, and Pie_Chart. IF the Local_Storage write fails (e.g., quota exceeded), THEN THE App SHALL not add the Transaction to the UI and SHALL display a visible notification describing the failure.
2. WHEN a Transaction is deleted and the Local_Storage write succeeds, THE App SHALL update the Transaction_List, Balance_Display, and Pie_Chart. IF the Local_Storage write fails, THEN THE App SHALL not remove the Transaction from the UI and SHALL display a visible notification describing the failure.
3. WHEN the App initializes, THE App SHALL read all Transactions from Local_Storage and render them in the Transaction_List, Balance_Display, and Pie_Chart. IF Local_Storage contains no key for transactions or an empty array, THE App SHALL display the empty-state UI.
4. IF Local_Storage is unavailable or returns a parse error, THEN THE App SHALL start with an empty transaction list, display a visible non-dismissible UI notification to the user, and log the error details to the browser console for debugging purposes.

---

### Requirement 6: Custom Categories

**User Story:** As a user, I want to add my own expense categories so that I can organize transactions beyond the default set.

#### Acceptance Criteria

1. THE Input_Form SHALL provide a control that allows the user to enter a Custom_Category name between 1 and 50 characters and save it.
2. WHEN a Custom_Category is saved, THE App SHALL add it to the category dropdown in the Input_Form within the same render cycle.
3. WHEN a Custom_Category is saved, THE App SHALL persist it to Local_Storage so that it remains available across sessions.
4. WHEN the App initializes, THE App SHALL read all Custom_Categories from Local_Storage and populate the category dropdown with them alongside the default categories.
5. IF the user attempts to save a Custom_Category whose name (case-insensitive) already exists in the dropdown, THEN THE Validator SHALL display a visible inline error message and SHALL NOT add a duplicate entry, and SHALL log the validation error to the browser console.
6. IF the user attempts to save a Custom_Category with an empty name, a name exceeding 50 characters, or a name containing characters other than letters, numbers, spaces, hyphens, and underscores, THEN THE Validator SHALL display a descriptive inline error message identifying the violation, SHALL NOT save the category, and SHALL log the validation error to the browser console.
7. IF saving a Custom_Category to Local_Storage fails, THEN THE App SHALL not add it to the dropdown and SHALL display a visible notification describing the failure.
8. THE Pie_Chart SHALL render slices for Custom_Categories applying the same rules defined in Requirement 4 criteria 1, 2, and 4.

---

### Requirement 7: Monthly Summary View

**User Story:** As a user, I want a monthly summary of my expenses so that I can track how my spending changes from month to month.

#### Acceptance Criteria

1. THE App SHALL provide a Monthly_Summary view that groups Transactions by calendar month and year (e.g., June 2025).
2. THE Monthly_Summary SHALL display the month-year label and the total amount spent in that month formatted with the "$" currency symbol and exactly two decimal places for each month group.
3. WHEN the user navigates to the Monthly_Summary view, THE App SHALL display all months for which at least one Transaction exists, ordered from most recent to oldest.
4. WHEN a Transaction is added or deleted while the Monthly_Summary view is active, THE Monthly_Summary SHALL re-render to reflect the updated totals within 100 milliseconds. WHEN a Transaction is added or deleted while the Monthly_Summary view is inactive, THE Monthly_Summary SHALL display accurate totals the next time the user navigates to it.
5. WHERE the Monthly_Summary view is active, THE App SHALL allow the user to return to the main transaction view; upon returning, all Transactions SHALL remain in Local_Storage and visible in the Transaction_List.

---

### Requirement 8: Sort Transactions

**User Story:** As a user, I want to sort my transaction list by amount or category so that I can find and compare entries more easily.

#### Acceptance Criteria

1. THE Transaction_List SHALL provide a sort control offering exactly the following options: amount ascending (lowest to highest), amount descending (highest to lowest), and category (A–Z alphabetical).
2. WHEN the user selects a sort option, THE Transaction_List SHALL re-render all Transactions in the chosen order within 100 milliseconds.
3. THE sort control SHALL retain the user's most recent sort selection for the duration of the session; on page reload the sort SHALL reset to the default reverse-chronological order.
4. WHEN a Transaction is added or deleted while a non-default sort is active, THE Transaction_List SHALL re-apply the current sort order to the updated list within 100 milliseconds. WHEN two Transactions have equal amounts under an amount sort, THE App SHALL resolve the tie by ordering them by item name alphabetically (A–Z).

---

### Requirement 9: Single-File Structure Compliance

**User Story:** As a developer, I want the project to follow a strict single-file-per-type folder structure so that the codebase stays clean and maintainable.

#### Acceptance Criteria

1. THE App SHALL load exactly one CSS file located at `css/style.css`.
2. THE App SHALL load exactly one JavaScript file located at `js/app.js`.
3. WHEN the App is opened as a standalone HTML file in Chrome, Firefox, Edge, or Safari without a backend server, THE App SHALL satisfy all acceptance criteria defined in Requirements 1 through 8.
4. WHEN the App is packaged and run as a browser extension in Chrome, Firefox, Edge, or Safari, THE App SHALL satisfy all acceptance criteria defined in Requirements 1 through 8 without any changes to `css/style.css` or `js/app.js`.

---

### Requirement 10: Performance and Responsiveness

**User Story:** As a user, I want the app to respond instantly to my interactions so that using it feels smooth and natural.

#### Acceptance Criteria

1. WHEN the App loads for the first time (empty Local_Storage) on a connection with a download speed of at least 10 Mbps, THE App SHALL reach a state where all input fields, buttons, and navigation elements accept user input within 3 seconds.
2. WHEN a Transaction is added or deleted, THE App SHALL update the Transaction_List, Balance_Display, and Pie_Chart within 100 milliseconds.
3. THE App SHALL render on viewport widths between 320px and 1920px such that no horizontal scrollbar is visible, all UI elements remain within the viewport bounds, and no content overlaps another element. Rendering on viewports narrower than 320px or wider than 1920px is not guaranteed.
