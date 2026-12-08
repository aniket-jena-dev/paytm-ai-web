"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function OrganizationSwitcher() {
  const { data: organizations } = authClient.useListOrganizations();
  const { data: active } = authClient.useActiveOrganization();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  async function create(form: FormData) {
    const value = String(form.get("organization")).trim();
    if (!value) return;
    const slug = `${value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${crypto.randomUUID().slice(0, 8)}`;
    const result = await authClient.organization.create({ name: value, slug });
    if (result.error) { setError(result.error.message ?? "Could not create organization."); return; }
    if (result.data) await authClient.organization.setActive({ organizationId: result.data.id });
    setName(""); setError(""); router.refresh();
  }
  return <div className="organization-switcher"><label htmlFor="organization-select">Organization</label><select id="organization-select" value={active?.id ?? ""} onChange={async event => { if (event.target.value) { await authClient.organization.setActive({ organizationId: event.target.value }); router.refresh(); } }}><option value="">Select organization</option>{organizations?.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select><form action={create}><input name="organization" value={name} onChange={event => setName(event.target.value)} placeholder="New organization" aria-label="New organization name" required /><button type="submit">Create</button></form>{error && <p role="alert">{error}</p>}</div>;
}
