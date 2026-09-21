@AGENTS.md

## Code comments

- Write few comments. Good names and small functions should explain the code.
- Comment only the WHY: a hidden reason, a workaround, or a business rule. Never the WHAT.
- Do not comment obvious code.
- Keep each comment to one short line (about 12 words max), in simple English with no jargon.
- No section banners, no JSDoc on every function, and no change notes like "added", "fixed" or "now uses".
- Do not delete existing comments unless they are wrong.

Bad:
```ts
// Loop through the users array and filter the active ones to get active users
const activeUsers = users.filter((u) => u.isActive);
```

Good:
```ts
const activeUsers = users.filter((u) => u.isActive);
```

Good (explains WHY):
```ts
// API returns break codes unsorted, but the UI needs them A-Z
const sorted = [...breakCodes].sort((a, b) => a.name.localeCompare(b.name));
```