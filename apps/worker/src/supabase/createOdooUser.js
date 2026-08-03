async function createOdooUser(env, { email, name, password, phone, account_type, position, company_name }) {
  const upstreamUrl = `${env.ODOO_API_URL}/api/v1/users`;

  const requestData = {
    jsonrpc: "2.0",
    method: "call",
    params: {
      email,
      name,
      password,
      phone,
      account_type,
      job_position: position,
      company_name,
      company_id: 2, // adjust if needed
    },
    id: 1,
  };

  const res = await fetch(upstreamUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-SSO-API-KEY": env.ODOO_SSO_API_KEY,
    },
    body: JSON.stringify(requestData),
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }

  // Handle Odoo jsonrpc errors OR business errors
  if (!res.ok) throw new Error(`Odoo HTTP ${res.status}`);
  if (data?.error) throw new Error(data.error?.message || "Odoo error");
  if (data?.result?.ok === false) throw new Error(data.result?.error || "Odoo create user failed");

  // IMPORTANT: you should return odoo_user_id (make your Odoo endpoint include it)
  // Example expected: data.result.user_id
  return data?.result;
}