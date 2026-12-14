# Q4: Troubleshoot & Explain — `getTotalUsageMB(records)`

## Original Broken Code

```javascript
function getTotalUsageMB(records) {
  return records.reduce((total, record) => {
    total += record.dataUsageMB;
  });
}
```

---

## Root Causes & Why It Broke

There are **two distinct primary bugs** (plus a lack of input validation) in the snippet:

### 1. Missing `return` Statement Inside the `.reduce()` Callback
The callback uses a block body `{ total += record.dataUsageMB; }` without returning `total`.
In JavaScript, a function block with no `return` statement implicitly returns `undefined`.
- On the first callback invocation, `total` is updated locally, but the callback returns `undefined`.
- On subsequent iterations, `total` receives that `undefined` return value, evaluating `undefined += record.dataUsageMB` -> `NaN`.
- Even on the final iteration, the callback still returns `undefined`, so `getTotalUsageMB(records)` returns **`undefined`** for any array with 2 or more elements.

### 2. Missing `initialValue` (`0`) in `records.reduce(..., 0)`
When the second argument (`initialValue`) is omitted from `Array.prototype.reduce`:
- **Empty array (`[]`)**: JavaScript immediately throws `TypeError: Reduce of empty array with no initial value`.
- **Single-element array (`[{ dataUsageMB: 500 }]`)**: `.reduce()` skips the callback completely and returns `records[0]` (an **object**, `{ dataUsageMB: 500 }`) instead of the number `500`.
- **Multi-element array (`[r1, r2, ...]`)**: On the first iteration, JavaScript sets `total = records[0]` (the first usage **object**, not `0`!) and `record = records[1]`. Even if a `return` statement were added without fixing `initialValue`, `total += record.dataUsageMB` would perform `object + number`, coercing the object via `.toString()` into `"[object Object]1200"` instead of performing arithmetic addition.

### 3. Missing Input / Property Validation
- Passing `null` or `undefined` throws an unhelpful `TypeError: Cannot read properties of null (reading 'reduce')`.
- Passing a record with missing, `null`, `NaN`, or string `dataUsageMB` silently propagates `NaN` or triggers string concatenation.

---

## Step-by-Step Failure Trace

| Input `records` | Original Output / Error | Why |
|---|---|---|
| `[]` | Throws `TypeError` | No `initialValue` provided to `.reduce()` |
| `[{ dataUsageMB: 1500 }]` | Returns `{ dataUsageMB: 1500 }` | Callback never executes; `records[0]` returned as-is |
| `[{ dataUsageMB: 1500 }, { dataUsageMB: 1200 }]` | Returns `undefined` | `total` starts as `records[0]`, callback omits `return` -> returns `undefined` |

---

## Fixed Code

Implemented in [`src/utils/usageCalculator.js`](../src/utils/usageCalculator.js) and covered by unit tests in [`test/usageCalculator.test.js`](../test/usageCalculator.test.js):

```javascript
export function getTotalUsageMB(records) {
  if (!Array.isArray(records)) {
    throw new TypeError("Expected 'records' to be an array.");
  }

  return records.reduce((total, record) => {
    const value = record?.dataUsageMB;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError("Each usage record must contain a finite numeric 'dataUsageMB'.");
    }
    return total + value;
  }, 0);
}
```

---

## How to Prevent This Class of Bug in the Future

1. **Always provide an explicit `initialValue` to `.reduce()`**
   Never omit the second argument (`0`, `[]`, `{}`) when reducing arrays of objects into a different type (such as a `number`).
2. **Use Static Analysis / ESLint Rules**
   Enable ESLint's `array-callback-return` rule (`"array-callback-return": "error"`), which immediately flags `.reduce()`, `.map()`, and `.filter()` callbacks that fail to return a value.
3. **Adopt TypeScript or JSDoc Type-Checking (`checkJs`)**
   TypeScript / `tsc --noEmit` catches both a `void` callback return type and missing/mismatched `initialValue` types before runtime.
4. **Write Edge-Case Unit Tests**
   Require unit tests for array reducers to explicitly assert behavior on:
   - Empty arrays (`[]` -> `0`)
   - Single-item arrays (`[item]` -> `item.dataUsageMB`)
   - Multi-item arrays
   - Malformed / non-numeric inputs
5. **Prefer Concise Expression Bodies or Simple Loops When Appropriate**
   Using a one-line expression `(total, record) => total + record.dataUsageMB` (when no multi-line validation is needed) makes the implicit return obvious, or using a `for...of` accumulator loop eliminates `.reduce()` accumulator pitfalls altogether.
