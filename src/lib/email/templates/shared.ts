// All fields are plain text. Escape them only at the HTML boundary so the
// text alternative, including token URLs, remains readable and copyable.
interface EmailContent {
  subject: string;
  title?: string;
  section?: string;
  lang?: string;
  greeting?: string;
  paragraphs?: (string | undefined)[];
  facts?: [string, string | undefined][];
  quote?: string;
  note?: string;
  action?: { label: string; url: string; showUrl?: boolean };
}

function escape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!
  );
}

function emailOrigin() {
  const domain = process.env.VERCEL_URL;
  return new URL(
    process.env.NEXT_PUBLIC_APP_URL || (domain && `https://${domain}`) || 'https://propati.ng'
  ).origin;
}

function webUrl(value: string, origin: string) {
  try {
    const url = new URL(value, origin);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function renderBrandedEmail(content: EmailContent) {
  const origin = emailOrigin();
  const title = content.title ?? content.subject;
  const paragraphs = [content.greeting, ...(content.paragraphs ?? [])].filter(
    (line): line is string => !!line
  );
  const facts = (content.facts ?? []).filter((row): row is [string, string] => !!row[1]);
  const { action, quote, note, section } = content;
  const href = action && webUrl(action.url, origin);
  const copyright = `© ${new Date().getFullYear()} PropatiBox Technologies Limited`;
  const paragraph = (line: string) =>
    `<p style="margin:0 0 14px;white-space:pre-line">${escape(line)}</p>`;
  const text = [
    title,
    ...paragraphs,
    facts.map(([label, value]) => `${label}: ${value}`).join('\n'),
    quote,
    action && href && `${action.label}: ${href}`,
    note,
    copyright,
    'support@propati.ng',
  ]
    .filter(Boolean)
    .join('\n\n');

  const html = `<!doctype html>
<html lang="${escape(content.lang ?? 'en')}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(content.subject)}</title></head>
<body style="margin:0;background:#eef2ef;color:#172a36;font:16px/1.55 Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef2ef"><tr><td align="center" style="padding:24px 10px">
<!--[if mso]><table role="presentation" width="580" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:580px;border:1px solid #d5dfda;border-radius:8px;overflow:hidden">
<tr><td style="padding:0 16px;border-top:5px solid #8cc63f;border-bottom:1px solid #dbe3df">
<a href="${escape(origin)}"><img src="${escape(origin)}/brand/propatibox-logo-light.png" width="188" height="94" alt="PropatiBox" style="display:block;border:0;color:#0e4da0;font:bold 22px Arial"></a></td></tr>
<tr><td style="padding:30px 28px 24px;overflow-wrap:anywhere;word-break:break-word">
${section ? `<p style="margin:0 0 12px;font:bold 12px/1.5 Arial;letter-spacing:.1em;text-transform:uppercase;color:#365d30">${escape(section)}</p>` : ''}
<h1 style="margin:0 0 20px;font:normal 34px/1.15 Georgia,'Times New Roman',serif;color:#142d39">${escape(title)}</h1>
${paragraphs.map(paragraph).join('')}
${facts.length ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-collapse:collapse;background:#f4f7f3;font:14px/1.45 Arial">${facts.map(([label, value]) => `<tr><th scope="row" align="left" valign="top" style="padding:10px 14px;border-bottom:1px solid #dbe3df;color:#435a50">${escape(label)}</th><td style="padding:10px 14px;border-bottom:1px solid #dbe3df">${escape(value)}</td></tr>`).join('')}</table>` : ''}
${quote ? `<blockquote style="margin:16px 0;padding:10px 16px;border-left:3px solid #8cc63f;background:#f4f7f3;white-space:pre-wrap">${escape(quote)}</blockquote>` : ''}
${action && href ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td bgcolor="#0e4da0" style="border-radius:6px;mso-padding-alt:12px 20px"><a href="${escape(href)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font:bold 15px/1.4 Arial;text-decoration:none">${escape(action.label)}</a></td></tr></table>${action.showUrl ? `<p style="font:13px/1.5 Arial;word-break:break-all">${escape(href)}</p>` : ''}` : ''}
${note ? `<p style="margin:16px 0 0;font:14px/1.5 Arial;color:#4c6159">${escape(note)}</p>` : ''}
</td></tr><tr><td bgcolor="#152f37" style="padding:16px 28px;color:#e5eee8;font:12px/1.7 Arial">
${copyright}<br><a href="mailto:support@propati.ng" style="color:#c9e9a0">support@propati.ng</a></td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return { subject: content.subject, html, text };
}
