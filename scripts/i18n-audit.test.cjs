const test = require('node:test');
const assert = require('node:assert/strict');
const {scan,disposition} = require('./i18n-audit.cjs');

function findings(code, file='src/test.tsx') {
  const result=[];
  scan(file, row => result.push([row.value, disposition(row) ?? 'pending']), code);
  return result;
}
test('retains ambiguous titles, form hints and untagged notifications', () => {
  const rows = findings("const a={title:'Subscription Activated',body:'Review your details'}; const b=<Card footerLeft='More information' placeholder='Your name'/>");
  assert.equal(rows.length,4);
  assert.ok(rows.every(([,status])=>status==='pending'));
});
test('recognizes only a known structured notification with recipient', () => {
  const code = "const a={userId:recipient,title:'Subscription Activated',body:'Review your details',data:{alert:alertData('active',{})}}";
  assert.deepEqual(findings(code).map(([,status])=>status),['notification-fallback','notification-fallback']);
  for(const raw of [code.replace('active','bogus'),code.replace('userId','team')]) {
    assert.ok(findings(raw).every(([,status])=>status==='pending'));
  }
});
test('membership enum values and exact brands are distinct from displayed phrases', () => {
  assert.deepEqual(findings("const ok=['NOTICE_GIVEN'].includes(x); const labels=['NOTICE_GIVEN']; const a=<><b>PropatiBox</b><b>About PropatiBox</b></>"),
    [['NOTICE_GIVEN','enum-membership'],['NOTICE_GIVEN','pending'],['PropatiBox','brand'],['About PropatiBox','pending']]);
});
test('labels must match the catalog and originate in known configuration', () => {
  const code="const item={title:'Tenant',label:'Tenant activity for review'}";
  assert.deepEqual(findings(code,'src/lib/navigation.tsx').map(([,status])=>status),['localized-label','pending']);
  assert.deepEqual(findings(code).map(([,status])=>status),['pending','pending']);
});
