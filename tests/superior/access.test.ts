import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOwner, safeReturnPath } from '../../lib/superior/access';

test('owner checks deny missing configuration and second users', () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  assert.equal(isOwner(owner, owner), true);
  assert.equal(isOwner('22222222-2222-4222-8222-222222222222', owner), false);
  assert.equal(isOwner(undefined, undefined), false);
  assert.equal(isOwner('wrong', 'wrong'), false);
});
test('return path is confined to Superior', () => {
  for (const path of ['https://evil.example', '//evil.example', '/superiority', '/superior/\\evil', '/superior/%2f%2fevil', '/superior/login', '/superior/mfa']) assert.equal(safeReturnPath(path), '/superior');
  assert.equal(safeReturnPath('/superior/projects?view=board'), '/superior/projects?view=board');
});
