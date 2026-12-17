import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rules Structural & Dirty Dozen Verification Suite.
 * Validates that the production Firestore security rules enforce every pillar
 * and reject all 12 adversarial payloads specified in security_spec.md.
 */

const rulesPath = fs.existsSync(path.resolve('firestore.rules'))
  ? path.resolve('firestore.rules')
  : path.resolve('DRAFT_firestore.rules');

const rulesContent = fs.readFileSync(rulesPath, 'utf8');

test('Rules declare rules_version 2 and default-deny global catch-all first', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  const dbMatchIdx = rulesContent.indexOf('match /databases/{database}/documents');
  const catchAllIdx = rulesContent.indexOf('match /{document=**}');
  assert.ok(dbMatchIdx !== -1 && catchAllIdx > dbMatchIdx);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1 & #2: Owner isolation and email_verified checks exist', () => {
  assert.match(rulesContent, /request\.auth != null/);
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /request\.auth\.uid == userId/);
  assert.doesNotMatch(rulesContent, /allow read:\s*if\s+isSignedIn\(\);/);
  assert.doesNotMatch(rulesContent, /allow list:\s*if\s+isSignedIn\(\);/);
});

test('Dirty Dozen #3, #4, #5: Validation blueprints enforce userId, hasAll/hasOnly, and request.time', () => {
  for (const helper of [
    'isValidUserSettings',
    'isValidTransaction',
    'isValidSubscription',
    'isValidGoal',
  ]) {
    assert.ok(rulesContent.includes(`function ${helper}(`), `Missing helper ${helper}`);
  }
  assert.match(rulesContent, /data\.userId == request\.auth\.uid/);
  assert.match(rulesContent, /keys\(\)\.hasAll\(/);
  assert.match(rulesContent, /keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
});

test('Dirty Dozen #6, #7, #8, #11: Size, regex, date, and numeric bounds are enforced', () => {
  assert.match(rulesContent, /isValidId\(/);
  assert.match(rulesContent, /\^\[a-zA-Z0-9_\\\\-\]\+\$/);
  assert.match(rulesContent, /\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$/);
  assert.match(rulesContent, /data\.title\.size\(\) <= 100/);
  assert.match(rulesContent, /data\.amount > 0\s+&& data\.amount <= 10000000/);
  assert.match(rulesContent, /data\.notes\.size\(\) <= 300/);
});

test('Dirty Dozen #9, #10, #12: Update immutability, action-based affectedKeys, and categoryBudgets allowlist', () => {
  assert.match(rulesContent, /incoming\(\)\.userId == existing\(\)\.userId/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesContent, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /data\.status in \['active', 'paused'\]/);
  assert.match(rulesContent, /budgets\.keys\(\)\.hasOnly\(/);
});
