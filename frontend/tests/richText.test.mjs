import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerKey, parseRichText, plainText, wrapCode } from '../src/utils/richText.js';

const CODE =
  "Qu'affiche ce code ?\n```python\ndef f(n):\n    if n > 0:\n        return n\n```\nMerci";

test('blocks keep line breaks and indentation, without the marks', () => {
  assert.deepEqual(parseRichText(CODE), [
    { type: 'text', value: "Qu'affiche ce code ?" },
    { type: 'block', value: 'def f(n):\n    if n > 0:\n        return n' },
    { type: 'text', value: 'Merci' },
  ]);
  assert.deepEqual(parseRichText('```\n    x = 1\n```'), [{ type: 'block', value: '    x = 1' }]);
  assert.deepEqual(parseRichText('```print(1)```'), [{ type: 'block', value: 'print(1)' }]);
});

test('inline code and plain text', () => {
  assert.deepEqual(parseRichText('Que vaut `len(x)` ?'), [
    { type: 'text', value: 'Que vaut ' },
    { type: 'code', value: 'len(x)' },
    { type: 'text', value: ' ?' },
  ]);
  assert.deepEqual(parseRichText('a\n  b'), [{ type: 'text', value: 'a\n  b' }]);
  assert.deepEqual(parseRichText('un ` seul'), [{ type: 'text', value: 'un ` seul' }]);
  assert.deepEqual(parseRichText('<b>x</b>'), [{ type: 'text', value: '<b>x</b>' }]);
});

test('plain text and duplicate keys', () => {
  assert.equal(plainText('Que vaut `x` ?\n```\na\n  b\n```'), 'Que vaut x ? a b');
  assert.equal(answerKey(' Le  Chat '), answerKey('le chat'));
  assert.notEqual(answerKey('`True`'), answerKey('`true`'));
});

test('the Code button marks the selection', () => {
  assert.deepEqual(wrapCode('la valeur x ici', 10, 11, true), {
    value: 'la valeur `x` ici',
    selection: [11, 12],
  });
  const block = wrapCode('Code : if x:\n    y', 7, 18, false);
  assert.equal(block.value, 'Code : \n```\nif x:\n    y\n```');
  assert.equal(block.value.slice(...block.selection), 'if x:\n    y');
  assert.equal(wrapCode('', 0, 0, true).value, '```\n\n```');
  assert.equal(wrapCode('', 0, 0, false).value, '``');
});
