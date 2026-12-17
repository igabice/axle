/**
 * The house style for every email the system sends.
 *
 * Mail clients are not browsers: this sticks to tables, inline styles and a
 * single column, which is what Outlook, Gmail and a phone all render the same.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '');
}

export function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#2b2b28">${escapeHtml(text)}</p>`;
}

export function button(label: string, href: string): string {
  const url = escapeAttribute(href);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px">
  <tr>
    <td style="background:#1f2a24;border-radius:2px">
      <a href="${url}" style="display:inline-block;padding:12px 22px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;letter-spacing:0.02em;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;
}

export function details(rows: { label: string; value: string }[]): string {
  const cells = rows
    .map(
      (row) => `<tr>
      <td style="padding:6px 16px 6px 0;font-size:12px;line-height:1.4;color:#6b6b63;white-space:nowrap;vertical-align:top">${escapeHtml(row.label)}</td>
      <td style="padding:6px 0;font-size:13px;line-height:1.4;color:#2b2b28">${escapeHtml(row.value)}</td>
    </tr>`,
    )
    .join('\n');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid #e2e0d8;border-bottom:1px solid #e2e0d8;padding:6px 0">
${cells}
</table>`;
}

export function fallbackLink(href: string): string {
  const url = escapeAttribute(href);
  return `<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#6b6b63">If the button does not work, open this link:</p>
<p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all"><a href="${url}" style="color:#1f4d3a">${escapeHtml(href)}</a></p>`;
}

export interface EmailLayoutInput {
  /** Shown in the inbox preview line, before the body is opened. */
  preheader: string;
  heading: string;
  /** Trusted HTML built from the helpers above — not raw user input. */
  body: string;
  footer: string;
}

export function emailLayout({ preheader, heading, body, footer }: EmailLayoutInput): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f2ec">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ec;padding:28px 12px">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e0d8;border-top:3px solid #1f2a24">
        <tr>
          <td style="padding:24px 28px 0">
            <p style="margin:0 0 18px;font-family:Helvetica,Arial,sans-serif;font-size:10px;letter-spacing:0.14em;text-transform:uppercase;color:#6b6b63">Ronsco Inc. · Axle Manager</p>
            <h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;font-weight:600;color:#1f2a24">${escapeHtml(heading)}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:0 28px;font-family:Helvetica,Arial,sans-serif">
            ${body}
          </td>
        </tr>
        <tr>
          <td style="padding:18px 28px 24px;border-top:1px solid #e2e0d8">
            <p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.55;color:#6b6b63">${escapeHtml(footer)}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
