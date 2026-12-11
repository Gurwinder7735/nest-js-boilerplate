function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildVerificationEmailTemplate(params: { name: string; verificationUrl: string }) {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.verificationUrl);
  return {
    subject: 'Verify your email address',
    text: `Hello ${params.name},\n\nVerify your email by opening: ${params.verificationUrl}\n`,
    html: `<p>Hello ${safeName},</p><p>Verify your email by clicking <a href="${safeUrl}">here</a>.</p>`,
  };
}

export function buildPasswordResetEmailTemplate(params: { name: string; resetUrl: string }) {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.resetUrl);
  return {
    subject: 'Reset your password',
    text: `Hello ${params.name},\n\nReset your password using: ${params.resetUrl}\n`,
    html: `<p>Hello ${safeName},</p><p>Reset your password using <a href="${safeUrl}">this link</a>.</p>`,
  };
}
