/**
 * 2FA email template.
 *
 * Matches the existing Halaty email style from supabase/templates/confirmation.html.
 */

export function render2FAEmail(code: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Verification Code</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
      background: #f1f5f9;
    }
    .container {
      background: #ffffff;
      border-radius: 12px;
      padding: 40px 32px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    }
    .logo {
      font-size: 28px;
      font-weight: bold;
      color: #0f172a;
      margin-bottom: 32px;
      text-align: center;
    }
    h1 {
      font-size: 22px;
      color: #0f172a;
      margin-bottom: 16px;
      text-align: center;
    }
    p {
      color: #64748b;
      margin-bottom: 16px;
      text-align: center;
    }
    .otp-container {
      text-align: center;
      margin: 32px 0;
    }
    .otp-code {
      display: inline-block;
      background: #f1f5f9;
      border: 2px dashed #cbd5e1;
      border-radius: 8px;
      padding: 16px 32px;
      font-size: 32px;
      font-weight: bold;
      letter-spacing: 8px;
      color: #0f172a;
      font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Fira Mono', 'Droid Sans Mono', monospace;
    }
    .otp-label {
      font-size: 13px;
      color: #94a3b8;
      margin-top: 8px;
    }
    .expire-note {
      font-size: 13px;
      color: #94a3b8;
      text-align: center;
      margin-top: 24px;
    }
    .footer {
      margin-top: 40px;
      padding-top: 24px;
      border-top: 1px solid #e2e8f0;
      font-size: 12px;
      color: #94a3b8;
      text-align: center;
    }
    .footer p {
      margin-bottom: 8px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">Halaty</div>

    <h1>Your Verification Code</h1>

    <p>Enter this code to complete your sign-in.</p>

    <div class="otp-container">
      <div class="otp-code">${code}</div>
      <p class="otp-label">Enter this code in the app</p>
    </div>

    <p class="expire-note">This code will expire in 10 minutes.</p>

    <div class="footer">
      <p>If you didn't try to sign in, someone may be trying to access your account. You can safely ignore this email.</p>
      <p>&copy; Halaty - Your Family Health Records</p>
    </div>
  </div>
</body>
</html>`;
}
