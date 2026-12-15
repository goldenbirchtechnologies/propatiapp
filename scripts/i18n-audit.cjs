// Run with node scripts/i18n-audit.cjs [--inventory path] [--strict]
const fs = require('node:fs');
const ts = require('typescript');
const files = fs.readdirSync('src', {recursive:true}).map(p=>'src/'+p.replaceAll('\\','/'))
  .filter(p=>/\.tsx?$/.test(p) && !/\.d\.ts$|\/i18n\/|\.test\./.test(p)).sort();

function normalize(value) {
  return value.replace(/\s+/g,' ').trim().replace(/&(?:amp|apos|quot|gt|lt|nbsp|#39);/g,
    s=>({'&amp;':'&','&apos;':"'",'&quot;':'"','&gt;':'>','&lt;':'<','&nbsp;':' ','&#39;':"'"}[s]));
}
function area(file) {
  return file.match(/\/(onboarding|support|admin|tenant|landlord|agent|estate-manager|sign-in|sign-up|forgot-password|reset-password|auth|verification|payment|notifications|email|sms|messaging|short-let)(?=[./-])/i)?.[1]
    ?? (file.includes('(public)')?'public':file.includes('/api/')?'api':file.includes('/dashboard/')?'dashboard':'shared');
}
function classify(n,src) {
  if(ts.isJsxText(n)) return 'jsx';
  if(!ts.isStringLiteralLike(n) && !ts.isTemplateExpression(n)) return;
  let a=n;
  while (ts.isConditionalExpression(a.parent) && a.parent.condition!==a ||
    ts.isBinaryExpression(a.parent) && a.parent.right===a && ['||','??','&&'].includes(a.parent.operatorToken.getText(src)) ||
    ts.isParenthesizedExpression(a.parent)) a=a.parent;
  if(ts.isJsxExpression(a.parent)) a=a.parent;
  const p=a.parent;
  if(ts.isJsxAttribute(p)) return /^(aria-(label|description|valuetext)|alt|title|placeholder|label|caption|description|heading|subtitle|subheading|badge|footerLeft|footerRight|valueSuffix|empty(Text|Message|Title|Description)|helpText|helperText|hint|eyebrow|tooltip|buttonText|actionLabel|confirmLabel|cancelLabel|searchPlaceholder|loadingText|message|text)$/.test(p.name.getText(src))?'attribute':null;
  if(ts.isJsxExpression(a))return 'inline';
  if(ts.isPropertyAssignment(p)&&p.initializer===a && /^(heading|title|subtitle|label|mobileLabel|shortTitle|description|placeholder|emptyText|actionLabel|tooltip|helperText|message|error|hint|subject|text|body|summary|caption|question|answer|eyebrow|detail|reason|successMessage|errorMessage|cta)$/.test(p.name.getText(src)))return 'config';
  if((ts.isCallExpression(p)||ts.isNewExpression(p)) && /^(toast(\.\w+)?|alert|confirm|window\.(confirm|alert)|set\w*(Error|Message|Warning|Success|Feedback|Notice|Toast)|Error|.*\.(min|max|nonempty|refine|regex|email))$/.test(p.expression.getText(src)))return 'feedback';
  if(ts.isArrayLiteralExpression(p) && (src.fileName.endsWith('.tsx')||src.fileName.includes('nav')))return 'array';
  if(ts.isReturnStatement(p)||ts.isArrowFunction(p))return 'return';
  if(ts.isTemplateExpression(n) && /<\w+[\s>]/.test(n.getText(src)))return 'template';
}

const catalog = require('../messages/en.json');
const labelFiles = new Set(['src/lib/comparison.ts','src/lib/listing-actions.ts','src/lib/navigation.tsx','src/lib/workspace-navigation.ts','src/lib/dashboard-titles.ts']);
const setupFiles = new Set(['src/lib/onboarding/steps.ts','src/lib/estate-manager/onboarding.ts','src/components/onboarding/dossier/role-meta.ts']);
const knownLabels = new Set(['comparisonFields', 'propertyTools', 'workflow', 'discovery', 'listingActions', 'setupSteps','navigation','common','authentication','public','onboarding','dashboard','account','events','workspace','sections']
  .flatMap(ns => Object.values(catalog[ns])).filter(text => !text.includes('{')).map(text => text.toLowerCase()));

function field(object,name) {
  if (!object || !ts.isObjectLiteralExpression(object)) return;
  return object.properties.find(prop => ts.isPropertyAssignment(prop) && prop.name.text === name)?.initializer;
}
function disposition({kind,n,value,src}) {
  if (value === 'PropatiBox' || value === 'PropatiBox Technologies Ltd') return 'brand';
  if (kind === 'array' && /^[A-Z][A-Z0-9_]+$/.test(value)) {
    const member = n.parent.parent;
    if (ts.isPropertyAccessExpression(member) && member.name.text === 'includes' &&
        ts.isCallExpression(member.parent) && member.parent.expression === member) return 'enum-membership';
  }
  if (kind !== 'config') return;
  let p = n.parent;
  while (ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || ts.isBinaryExpression(p)) p = p.parent;
  if (!ts.isPropertyAssignment(p)) return;
  const key = p.name.getText(src);
  if (knownLabels.has(value.toLowerCase()) &&
    ((labelFiles.has(src.fileName) && ['label','title','mobileLabel'].includes(key)) ||
     (setupFiles.has(src.fileName) && ['title','shortTitle','subtitle','label'].includes(key)))) return 'localized-label';
  if (!['body','title'].includes(key) || !field(p.parent,'userId')) return;
  const alert = field(field(p.parent,'data'),'alert');
  if (!alert || !ts.isCallExpression(alert) || alert.expression.getText(src) !== 'alertData') return;
  const [event] = alert.arguments;
  if (event && ts.isStringLiteral(event) && Object.hasOwn(catalog.alerts,event.text)
      && Object.hasOwn(catalog.alerts,event.text + 'Body')) return 'notification-fallback';
}

function scan(file,cb,content=fs.readFileSync(file,'utf8')) {
  const src=ts.createSourceFile(file,content,ts.ScriptTarget.Latest,true);
  function visit(n) {
    const kind=classify(n,src);
    if(kind) {
      const raw=ts.isTemplateExpression(n)?n.head.text+n.templateSpans.map((s,i)=>'{'+i+'}'+s.literal.text).join(''):n.text;
      const value=normalize(raw);
      if((['jsx','attribute'].includes(kind) && /^[a-z]{2,}$/.test(value)) || /[A-Za-z]{2}/.test(value) && !/^(?:https?:|\/|#|[a-z][a-z_0-9.-]*$|[A-Z]{1,5}$|.*@[\w.-]+\.\w+$)/.test(value) &&
        !/(?:^|\s)(?:bg-|text-|flex |grid |rounded-|border-|hover:|px-|py-|dark:|sm:|md:)/.test(value))cb({value,kind,n,src});
    }
    ts.forEachChild(n,visit);
  }
  visit(src);
  return src;
}
module.exports={files,scan,area,normalize,disposition};
if(require.main===module) {
  if(process.argv.includes('--require-review')) require('./i18n-check.cjs');

  const rows=[], classified=[], counts=Object.create(null), inventory={};
  for(const file of files) {
    const group=area(file);
    const item=inventory[file]={group,remaining:0,visible:0,classified:0,keys:0};
    const src=scan(file,({value,kind,n,src})=>{
      const reason=disposition({value,kind,n,src});
      if (reason) {
        classified.push([file,src.getLineAndCharacterOfPosition(n.getStart(src)).line+1,kind,value,reason]);
        item.classified++;
        return;
      }
      item.remaining++;
      if (kind === 'jsx' || kind === 'attribute') item.visible++;
      counts[value]=(counts[value]??0)+1;
      rows.push([file,src.getLineAndCharacterOfPosition(n.getStart(src)).line+1,kind,value]);
    });
    item.keys=(src.text.match(/\b(?:copyText|translate)\(['"]/g)||[]).length;
  }
  const index=process.argv.indexOf('--inventory');
  if(index!==-1)fs.writeFileSync(process.argv[index+1],JSON.stringify({inventory,rows,classified,frequency:Object.entries(counts).sort((a,b)=>b[1]-a[1])}));
  if(process.argv.includes('--strict') && rows.length) process.exitCode=1;
  if(process.argv.includes('--report')) {
    const header='file,area,staticCalls,candidates,jsxOrAttribute,classified,review\n';
    fs.writeFileSync('docs/language-inventory.csv',header+Object.entries(inventory).map(([file,r])=>[file,r.group,r.keys,r.remaining,r.visible,r.classified,'pending'].join(',')).join('\n')+'\n');
  }
  console.log(files.length,'files,',files.filter(f=>f.endsWith('/page.tsx')).length,'pages,',classified.length,'classified occurrences,',rows.length,'candidate occurrences,',Object.keys(counts).length,'distinct candidates');
}
