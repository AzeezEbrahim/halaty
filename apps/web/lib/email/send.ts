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
    // Local dev: log to console
    console.log('\n========== EMAIL (dev mode) ==========');
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    // Extract the code from HTML for easy reading
    const codeMatch = html.match(/class="otp-code">(\d{6})</);
    if (codeMatch) {
      console.log(`2FA Code: ${codeMatch[1]}`);
    }
    console.log('=======================================\n');
    return { success: true };
  }

  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);

    const { error } = await resend.emails.send({
      from: 'Halaty <noreply@halaty.com>',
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
