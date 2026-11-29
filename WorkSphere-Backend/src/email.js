const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function validateEmailMessageInput({ toEmail, subject, message } = {}) {
  const errors = {};
  const cleanRecipient = String(toEmail || "").trim();
  const cleanSubject = String(subject || "").trim();
  const rawMessage = typeof message === "string" ? message : "";

  if (!cleanRecipient) {
    errors.toEmail = "Recipient email address is required.";
  } else if (!EMAIL_RE.test(cleanRecipient) || cleanRecipient.length > 160) {
    errors.toEmail = "Please enter a valid recipient email address.";
  }

  if (!cleanSubject) {
    errors.subject = "Email subject is required.";
  } else if (cleanSubject.length > 180) {
    errors.subject = "Email subject must be 180 characters or fewer.";
  }

  if (!rawMessage.trim()) {
    errors.message = "Message body is required.";
  } else if (rawMessage.length > 5000) {
    errors.message = "Message body must be 5000 characters or fewer.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      toEmail: cleanRecipient,
      subject: cleanSubject,
      message: rawMessage
    }
  };
}

function renderWorkSphereEmailHtml({
  subject,
  message,
  senderName = "WorkSphere Member",
  senderEmail = "",
  upiLink = "",
  invoiceId = null
}) {
  const safeSubject = escapeHtml(subject);
  const safeSenderName = escapeHtml(senderName);
  const safeSenderEmail = senderEmail ? ` &lt;${escapeHtml(senderEmail)}&gt;` : "";
  const safeMessageHtml = escapeHtml(message).replace(/\r?\n/g, "<br>");
  const invoiceBadge = invoiceId
    ? `<div style="display:inline-block;margin-bottom:12px;padding:4px 10px;border-radius:999px;background:#eef2ff;color:#4f46e5;font-size:12px;font-weight:600;">Invoice #WS-${escapeHtml(String(invoiceId))}</div>`
    : "";
  const upiBlock = upiLink
    ? `<div style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;">
        <div style="font-size:12px;font-weight:600;color:#475569;margin-bottom:6px;">UPI Payment Link</div>
        <div style="font-size:13px;word-break:break-all;color:#334155;">${escapeHtml(upiLink)}</div>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>${safeSubject}</title></head>
<body style="margin:0;padding:24px;background:#f4f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="padding:20px 24px;background:linear-gradient(135deg,#4f46e5,#6d28d9);color:#ffffff;">
      <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">WorkSphere</div>
      <div style="font-size:12px;opacity:0.88;margin-top:2px;">Career &amp; Freelance Command Center</div>
    </div>
    <div style="padding:24px;">
      ${invoiceBadge}
      <h2 style="margin:0 0 8px;font-size:18px;color:#0f172a;">${safeSubject}</h2>
      <p style="margin:0 0 18px;font-size:13px;color:#64748b;">Sent by <strong>${safeSenderName}</strong>${safeSenderEmail}</p>
      <div style="font-size:15px;line-height:1.65;color:#1e293b;padding:16px;border-radius:10px;background:#f8fafc;border:1px solid #eef2f7;">
        ${safeMessageHtml}
      </div>
      ${upiBlock}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      Sent via WorkSphere · Please reply directly to ${safeSenderName} if you have questions.
    </div>
  </div>
</body>
</html>`;
}

function getEmailProviderConfig() {
  const resendKey = String(process.env.RESEND_API_KEY || "").trim();
  const resendFrom = String(
    process.env.RESEND_FROM_EMAIL || process.env.EMAIL_FROM || "WorkSphere <onboarding@resend.dev>"
  ).trim();

  const smtpHost = String(process.env.SMTP_HOST || "").trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = String(process.env.SMTP_USER || "").trim();
  const smtpPass = String(process.env.SMTP_PASS || "").trim();
  const smtpFrom = String(process.env.EMAIL_FROM || smtpUser || "").trim();

  if (resendKey) {
    return { configured: true, provider: "Resend API", resendKey, resendFrom };
  }
  if (smtpHost && smtpUser && smtpPass && smtpFrom) {
    return {
      configured: true,
      provider: "SMTP",
      smtp: {
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass }
      },
      from: smtpFrom
    };
  }
  return { configured: false, provider: null };
}

class EmailDeliveryError extends Error {
  constructor(message, { status = 502, code = "EMAIL_DELIVERY_FAILED", fieldErrors = {} } = {}) {
    super(message);
    this.name = "EmailDeliveryError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

async function sendTransactionalEmail(payload, deps = {}) {
  const validation = validateEmailMessageInput(payload);
  if (!validation.valid) {
    throw new EmailDeliveryError("Please provide a valid recipient email, subject, and message.", {
      status: 400,
      code: "INVALID_EMAIL_INPUT",
      fieldErrors: validation.errors
    });
  }

  const { toEmail, subject, message } = validation.data;
  const senderName = String(payload.senderName || "WorkSphere Member").trim() || "WorkSphere Member";
  const senderEmail = EMAIL_RE.test(String(payload.senderEmail || "").trim())
    ? String(payload.senderEmail).trim()
    : "";
  const upiLink = typeof payload.upiLink === "string" ? payload.upiLink : "";
  const invoiceId = payload.invoiceId ?? null;

  const config = getEmailProviderConfig();
  if (!config.configured) {
    throw new EmailDeliveryError(
      "Email service is not configured on the server. Configure RESEND_API_KEY or SMTP environment variables.",
      { status: 503, code: "EMAIL_NOT_CONFIGURED" }
    );
  }

  const html = renderWorkSphereEmailHtml({
    subject,
    message,
    senderName,
    senderEmail,
    upiLink,
    invoiceId
  });
  const text = upiLink
    ? `${message}\n\nUPI Payment Link: ${upiLink}\n\n--\nSent by ${senderName} via WorkSphere`
    : `${message}\n\n--\nSent by ${senderName} via WorkSphere`;

  if (config.provider === "Resend API") {
    const fetchFn = deps.fetch || globalThis.fetch;
    const bodyPayload = {
      from: config.resendFrom,
      to: [toEmail],
      subject,
      text,
      html,
      ...(senderEmail ? { reply_to: senderEmail } : {})
    };
    let res;
    try {
      res = await fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.resendKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(8000)
      });
    } catch (err) {
      throw new EmailDeliveryError(`Resend request failed: ${err?.message || "Network error"}`, {
        status: 502,
        code: "RESEND_NETWORK_ERROR"
      });
    }
    const raw = await res.text();
    let parsed = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const providerMsg = parsed?.message || parsed?.error || `Email provider returned HTTP ${res.status}`;
      throw new EmailDeliveryError(`Email delivery failed: ${providerMsg}`, {
        status: 502,
        code: "PROVIDER_REJECTED"
      });
    }
    return {
      sent: true,
      provider: "Resend API",
      messageId: parsed?.id || "",
      toEmail,
      subject
    };
  }

  try {
    const nodemailerMod = deps.nodemailer || require("nodemailer");
    const transporter = nodemailerMod.createTransport(config.smtp);
    const info = await transporter.sendMail({
      from: `"${senderName} via WorkSphere" <${config.from}>`,
      to: toEmail,
      subject,
      text,
      html,
      ...(senderEmail ? { replyTo: senderEmail } : {})
    });
    return {
      sent: true,
      provider: "SMTP",
      messageId: info?.messageId || "",
      toEmail,
      subject
    };
  } catch (err) {
    throw new EmailDeliveryError(`SMTP delivery failed: ${err.message || "Could not send email"}`, {
      status: 502,
      code: "SMTP_FAILED"
    });
  }
}

module.exports = {
  EmailDeliveryError,
  getEmailProviderConfig,
  renderWorkSphereEmailHtml,
  sendTransactionalEmail,
  validateEmailMessageInput
};
