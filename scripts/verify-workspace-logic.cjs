// Run production transformations with synthetic input. Keep native secrets and real ledgers out of scope.
const assert = require('node:assert/strict');
const path = require('node:path');
const load = require('./lib/source-loader.cjs').createSourceLoader();
const lib = name => load(path.resolve(__dirname, '../src/lib', name));
const { accountGroups, balanceSummary } = lib('accountOverview');
const { createAccountDraft, switchAccountProvider, accountInput } = lib('accountDraft');
const { expenseDraft, expenseInput, expenseError, deletedExpense, selectPlan } = lib('expenseDraft');
const { restoreUsageRange, usagePreset } = lib('usageMonths');
const { convertedExpense } = lib('usageCny');

const provider = (id, mode) => ({ id, name: id, defaultBaseUrl: "", rechargeUrl: "", balanceModes: [{ value: mode }] });
const deepseek = provider('deepseek', 'auto');
const codex = provider('custom', 'codex');
const draft = {
  ...createAccountDraft(deepseek, null, 20), label: '  Fixture  ', apiKey: 'test', adminKey: 'test',
  accessKeyId: 'test', accessKeySecret: 'test', consoleCookie: 'test', customHeaders: 'Accept: text/plain',
  customUrl: 'https://example.invalid', customBody: '{}', manual: '86', threshold: '88', rechargeTotal: '10',
};
const next = switchAccountProvider(draft, codex, 10);
assert.deepEqual(next, { ...createAccountDraft(codex, null, 10), label: draft.label });
assert.throws(() => accountInput(next, codex, null, null), /连接 ChatGPT/);
assert.throws(() => accountInput(next, deepseek, null, 'test'), /正确的平台/);
const manual = { ...next, balanceMode: 'manual', manual: '0' };
const input = accountInput(manual, codex, null, null);
assert.equal(input.label, 'Fixture');
assert.equal(input.manualBalance, 0);
assert.equal(input.manualCurrency, '%');
assert.equal(input.lowBalanceThreshold, 10);
for (const key of ['apiKey','adminKey','accessKeyId','accessKeySecret','consoleCookie','connectionId']) assert.equal(input[key], null);
for (const value of ['-1', '101', 'Infinity']) assert.throws(() => accountInput({ ...manual, manual: value }, codex, null, null));
const existing = { provider:'custom', id:'old', balanceMode:'auto', manualBalance:0, manualCurrency:'Credits',
  manualSpendTotal:0, manualSpendCurrency:'USD', status:{balance:null}, lowBalanceThreshold:0 };
const original = createAccountDraft(codex, existing, 25);
assert.equal(original.balanceMode, 'codex');
assert.equal(original.manualCurrency, 'Credits');
const edited = accountInput(original, codex, existing, null);
assert.equal(edited.manualSpendTotal, 0);
assert.equal(edited.manualSpendCurrency, 'USD');
assert.equal(edited.lowBalanceThreshold, 0);
assert.equal(edited.apiKey, null);
console.log('PASS provider switch clears hidden credentials, preserves the label and keeps zero distinct from blank');

const balance = (id, total, currency) => ({id, provider:'deepseek', status:{balance:{total,currency}}});
const failed = { ...balance('low', 5, 'CNY'), low: true };
failed.status.balanceError = 'test';
const accounts = [failed, balance('rising', 2, 'CNY'), balance('usd', 3, 'USD'), existing];
const groups = accountGroups(accounts);
assert.equal(groups.attention.filter(a => a.id === 'low').length, 1);
assert.deepEqual(groups.subscriptions, [existing]);
const now = new Date(2026, 10, 14);
const start = new Date(2026, 10, 1).getTime()/1000;
const points = (t,v) => ({points:[{t,v},{t:start+100,v:1}]});
const summary = balanceSummary(accounts,{low:points(start,10),rising:points(start,0),usd:points(start+1,9)},now);
assert.deepEqual(summary.totals, [['CNY',7],['USD',3]]);
assert.deepEqual(summary.decreases, [['CNY',3]]);
console.log('PASS overlapping alerts count once, currency separation, missing and zero opening balances');

const range = usagePreset('month', now);
for (const mode of ['month','week','quarter','year','all']) {
  const chosen = usagePreset(mode, now);
  assert.deepEqual(restoreUsageRange(JSON.stringify(chosen), now), chosen);
}
const bill = { vendor:'custom', currency:'USD', subscription:0, usage:2, planId:null, from:'2026-10-31', to:'2026-11-01' };
const both = expenseDraft(range, bill.vendor, bill);
assert.deepEqual(expenseInput(both), bill);
const subscriptionOnly = expenseInput({ ...both, kind:'subscription' });
assert.equal(subscriptionOnly.usage, null);
assert.equal(expenseError(subscriptionOnly), '');
assert.equal(convertedExpense(subscriptionOnly, bill.from, bill.to, []).total, 0);
assert.equal(convertedExpense(bill,bill.from,bill.to,[{month:'2026-10',cnyPerUsd:7}]).total,null);
assert.equal(convertedExpense(bill,bill.from,bill.to,[{month:'2026-10',cnyPerUsd:7},{month:'2026-11',cnyPerUsd:8}]).total,15);
for(const usage of ['', '-0.5', '1e13', 'unknown']) assert.ok(expenseError(expenseInput({ ...both, kind:'usage', usage })));
const plan = { id:'test', vendor:'custom', amount:5, currency:'USD', months:1 };
assert.equal(selectPlan(both, { ...plan, vendor:'deepseek' }).planId, null);
assert.equal(expenseInput(selectPlan(both, plan)).usage, null);
assert.deepEqual(deletedExpense(bill), { ...bill, usage:null, subscription:null });
assert.equal(bill.usage, 2);
console.log('PASS current and restored ranges agree, inactive amounts excluded, cross-month FX, plans, validation and original delete identity');
