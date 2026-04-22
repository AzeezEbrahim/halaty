/**
 * Email sending utility.
 *
 * Uses Resend SDK when RESEND_API_KEY is configured (production).
 * Falls back to console logging in local dev (codes visible in server logs).
 */

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: SendEmailOptions): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    // Production: fail hard — missing RESEND_API_KEY means emails won't send
    if (process.env.NODE_ENV === 'production') {
      console.error('[sendEmail] RESEND_API_KEY is required in production');
      return { success: false, error: 'Email service not configured' };
    }
    // Local dev: log subject only (never log OTP codes, even in dev)
    console.log(`\n[dev email] To: ${to} | Subject: ${subject}\n`);
    return { success: true };
  }

  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!fromEmail) {
    console.error('[sendEmail] RESEND_FROM_EMAIL is required when RESEND_API_KEY is set');
    return { success: false, error: 'Email FROM address not configured' };
  }

  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);

    const { error } = await resend.emails.send({
      from: `Halaty <${fromEmail}>`,
      to,
      subject,
      html,
    });

    if (error) {
      console.error('[sendEmail] Resend error:', error);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    console.error('[sendEmail] Error:', err);
    return { success: false, error: 'Failed to send email' };
  }
}
