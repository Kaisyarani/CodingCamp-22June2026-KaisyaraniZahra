/**
 * app-logic.js
 *
 * Pure, DOM-free logic extracted from app.js for use in Node.js test environments.
 * Exported as CommonJS so it can be required by `node --test` test files.
 *
 * Keep this file in sync with the corresponding sections in js/app.js.
 */

'use strict';

// =========================================================
// CONFIG (validation constants only)
// =========================================================
const CONFIG = {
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
    const rawName = (input && input.name !== undefined && input.name !== null)
                      ? String(input.name) : '';
    const trimmed = rawName.trim();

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
      const amountStr = String(rawAmount);
      const dotIndex  = amountStr.indexOf('.');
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
   * @param {string}   name
   * @param {string[]} existingCategories
   * @returns {{ valid: boolean, error?: string }}
   */
  validateCategory: function (name, existingCategories) {
    const nameStr = (name !== undefined && name !== null) ? String(name) : '';

    if (nameStr.trim() === '') {
      return { valid: false, error: 'Category name cannot be empty.' };
    }

    if (nameStr.length > CONFIG.VALIDATION.CATEGORY_NAME_MAX) {
      return { valid: false, error: 'Category name must be 50 characters or fewer.' };
    }

    if (!CONFIG.VALIDATION.CATEGORY_ALLOWED_CHARS.test(nameStr)) {
      return { valid: false, error: 'Category name may only contain letters, numbers, spaces, hyphens, and underscores.' };
    }

    const lowerName = nameStr.toLowerCase();
    const categories = Array.isArray(existingCategories) ? existingCategories : [];
    const isDuplicate = categories.some(function (cat) {
      return String(cat).toLowerCase() === lowerName;
    });

    if (isDuplicate) {
      return { valid: false, error: 'A category with this name already exists.' };
    }

    return { valid: true };
  }
};

module.exports = { Validator, CONFIG };
