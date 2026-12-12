const roles = { admin: "Admin", member: "Member", viewer: "Viewer" };
const characters = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => characters[character]);

export function renderInvite({ workspaceName, role, inviteUrl, expiresAt }) {
  const name = workspaceName.replace(/[\u0000-\u001f\u007f]/g, " ").trim() || "your workspace";
  const expires = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata",
  }).format(new Date(expiresAt));
  const roleLabel = roles[role];
  const title = `Join ${name} on PAI`;
  const message = `You've been invited to join ${name} as ${role === "admin" ? "an" : "a"} ${roleLabel}.`;
  const details = "Open the link and confirm your name to accept the invitation.";
  const expiry = `This one-time link expires on ${expires} IST.`;
  return {
    subject: title,
    text: [message, details, inviteUrl, expiry, "If you weren't expecting this invitation, you can ignore this email."].join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#f9f9f9;color:#11283f;font:16px/1.55 Arial,sans-serif">
      <main style="max-width:520px;margin:0 auto;padding:32px 18px">
        <div style="background:#ffffff;border:1px solid #d8e3ed;border-radius:14px;padding:28px">
          <p style="margin:0 0 16px;font-weight:700">PAI <span style="font-weight:400">· Paytm AI</span></p>
          <h1 style="font-size:26px;margin:0 0 12px">You're invited</h1>
          <p>${escapeHtml(message)}</p>
          <p>${details}</p>
          <p style="margin:26px 0"><a href="${escapeHtml(inviteUrl)}" style="display:inline-block;background:#5aa9e6;color:#081d31;border-radius:8px;padding:12px 20px;font-weight:700;text-decoration:none">Accept invitation</a></p>
          <p style="font-size:14px">${escapeHtml(expiry)}</p>
          <p style="font-size:14px">If you weren't expecting this invitation, you can ignore this email.</p>
        </div>
      </main></body></html>`,
  };
}
