"use server";

import { z } from "zod";
import { sendEmail } from "@/lib/email/send";
import { checkRateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

const contactSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  email: z.string().email("Invalid email address"),
  subject: z.string().min(1, "Subject is required").max(200),
  message: z.string().min(1, "Message is required").max(5000),
});

interface ContactResult {
  success: boolean;
  error?: string;
}

export async function contactAction(formData: FormData): Promise<ContactResult> {
  // Rate limit by IP — 5 submissions per 15 minutes
  const headersList = await headers();
  const ip = headersList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed } = checkRateLimit(`contact:${ip}`, { max: 5, windowSec: 900 });
  if (!allowed) {
    return { success: false, error: "Too many submissions. Please try again later." };
  }

  // Validate input
  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    subject: formData.get("subject"),
    message: formData.get("message"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0]?.message || "Invalid input" };
  }

  const { name, email, subject, message } = parsed.data;

  // Build email HTML
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #f5f5f5; padding: 20px; border-radius: 8px 8px 0 0; }
        .header h1 { margin: 0; font-size: 20px; color: #111; }
        .content { padding: 20px; background: #fff; border: 1px solid #e5e5e5; border-top: none; border-radius: 0 0 8px 8px; }
        .field { margin-bottom: 16px; }
        .field-label { font-weight: 600; color: #666; font-size: 12px; text-transform: uppercase; margin-bottom: 4px; }
        .field-value { color: #111; }
        .message-content { white-space: pre-wrap; }
        .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e5e5; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>New Contact Form Submission</h1>
        </div>
        <div class="content">
          <div class="field">
            <div class="field-label">Name</div>
            <div class="field-value">${escapeHtml(name)}</div>
          </div>
          <div class="field">
            <div class="field-label">Email</div>
            <div class="field-value"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></div>
          </div>
          <div class="field">
            <div class="field-label">Subject</div>
            <div class="field-value">${escapeHtml(subject)}</div>
          </div>
          <div class="field">
            <div class="field-label">Message</div>
            <div class="field-value message-content">${escapeHtml(message)}</div>
          </div>
        </div>
        <div class="footer">
          This message was sent via the Halaty contact form.
        </div>
      </div>
    </body>
    </html>
  `;

  // Send email
  const contactEmail = process.env.CONTACT_EMAIL;
  if (!contactEmail) {
    return { success: false, error: "Contact email not configured" };
  }

  const result = await sendEmail({
    to: contactEmail,
    subject: `[Contact] ${subject}`,
    html,
  });

  if (!result.success) {
    return { success: false, error: result.error || "Failed to send message" };
  }

  return { success: true };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}