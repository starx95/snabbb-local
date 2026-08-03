async function sbCreateAuthUser(env, payload) {
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Supabase auth create failed: ${errorText}`);
  }

  return await res.json();
}

export async function handleCreateAuthUser(request, env) {
  try {
    const body = await request.json();

    const {
      email,
      password,
      name,
      account_type = "",
      phone,
      dob,
      position,
      company_name = "",
    } = body;

    if (!email || !password) {
      return Response.json(
        { ok: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const result = await sbCreateAuthUser(env, {
      email,
      password,
      email_confirm: true, // or true if you want auto-confirm
      user_metadata: {
        name,
        account_type,
        phone,
        dob,
        position,
        company_name,
      },
    });

    return Response.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err.message || "Failed to create user",
      },
      { status: 500 }
    );
  }
}