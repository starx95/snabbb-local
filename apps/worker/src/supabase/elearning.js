
function baseUrl(env) {
    const url = env.SUPABASE_URL?.replace(/\/$/, "");
    if (!url) throw new Error("Missing SUPABASE_URL");
    return url;
}

function sbHeaders(env) {
    if (!env.SUPABASE_SERVICE_ROLE_KEY) {
        throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    }
    return {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
    };
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ...extraHeaders },
    });
}

export async function handleElearningApi({
    request,
    env,
    corsHeaders,
    getTokenFromRequest,
    decodeAndValidateToken,
    getProfileByEmail,
}) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Only handle e-learning routes
    if (
        pathname !== "/api/dental-videos" &&
        pathname !== "/api/dental-categories" &&
        pathname !== "/api/fetch-dental-videos" &&
        pathname !== "/api/categorize-dental-videos"
    ) {
        return null;
    }

    function json(body, status = 200) {
        return jsonResponse(body, status, corsHeaders);
    }

    // Helper to check for admin profile
    async function enforceAdmin() {
        if (!getTokenFromRequest || !decodeAndValidateToken || !getProfileByEmail) {
            return { error: "Authentication helpers not provided" };
        }
        
        const token = getTokenFromRequest(request);
        if (!token) return { error: "Unauthorized: Missing token" };

        const decoded = decodeAndValidateToken(token);
        if (!decoded.ok) return { error: "Unauthorized: Invalid token" };

        const profile = await getProfileByEmail(env, decoded.email);
        if (!profile) return { error: "Unauthorized: Profile not found" };

        if (profile.account_type !== "admin") {
            return { error: "Forbidden: Admin access required" };
        }

        return null; // All good
    }

    const supabaseBase = baseUrl(env);
    const headers = sbHeaders(env);

    /* ==============================
       GET /api/dental-videos
       Paginated list or single video by ID
    ============================== */
    if (pathname === "/api/dental-videos" && request.method === "GET") {
        const idParam = url.searchParams.get("id");

        try {
            // ── Single video by ID ──
            if (idParam) {
                const singleUrl = `${supabaseBase}/rest/v1/dental_videos?select=*&id=eq.${encodeURIComponent(idParam)}&limit=1`;
                const singleRes = await fetch(singleUrl, { headers });
                const singleData = await singleRes.json().catch(() => null);
                if (!singleRes.ok) return json({ error: "Database error" }, 500);
                if (!Array.isArray(singleData) || singleData.length === 0) return json({ error: "Video not found" }, 404);
                return json(singleData[0], 200);
            }

            // ── Paginated list ──
            const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
            const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "12", 10)));
            const sort = url.searchParams.get("sort") || "newest";
            const category = url.searchParams.get("category") || null;
            const q = url.searchParams.get("q") || null;

            const offset = (page - 1) * limit;
            let sortColumn = "published_at";
            let sortDir = "desc";
            if (sort === "oldest") { sortColumn = "published_at"; sortDir = "asc"; }
            else if (sort === "confidence") { sortColumn = "confidence_score"; sortDir = "desc"; }

            let supabaseUrl = `${supabaseBase}/rest/v1/dental_videos?select=*&needs_review=eq.false&order=${sortColumn}.${sortDir}&limit=${limit}&offset=${offset}`;

            if (category && category !== "all") {
                supabaseUrl += `&category=eq.${encodeURIComponent(category)}`;
            }
            if (q) {
                supabaseUrl += `&or=(title.ilike.*${encodeURIComponent(q)}*,description.ilike.*${encodeURIComponent(q)}*)`;
            }

            const res = await fetch(supabaseUrl, {
                headers: {
                    ...headers,
                    "Prefer": "count=exact",
                    "Range-Unit": "items",
                },
            });

            const data = await res.json().catch(() => null);
            if (!res.ok) return json({ error: "Database error", details: data }, 500);

            // PostgREST returns total in Content-Range header: "0-23/150"
            const contentRange = res.headers.get("content-range") || "";
            const totalMatch = contentRange.match(/\/(\d+)/);
            const total = totalMatch ? parseInt(totalMatch[1], 10) : (Array.isArray(data) ? data.length : 0);

            return json({
                data: data || [],
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            }, 200);
        } catch (e) {
            return json({ error: e?.message || "fetch_failed" }, 500);
        }
    }

    /* ==============================
       GET /api/dental-categories
       Returns distinct categories with video counts
    ============================== */
    if (pathname === "/api/dental-categories" && request.method === "GET") {
        try {
            // Try the RPC function first
            const rpcRes = await fetch(`${supabaseBase}/rest/v1/rpc/get_dental_categories`, {
                method: "POST",
                headers,
                body: "{}",
            });

            if (rpcRes.ok) {
                const rpcData = await rpcRes.json().catch(() => null);
                return json(rpcData || [], 200);
            }

            // Fallback: manual aggregation
            const fallbackUrl = `${supabaseBase}/rest/v1/dental_videos?select=category&needs_review=eq.false&category=not.is.null`;
            const fallbackRes = await fetch(fallbackUrl, { headers });

            const rows = await fallbackRes.json().catch(() => []);
            if (!fallbackRes.ok) return json({ error: "Database error" }, 500);

            const counts = {};
            for (const row of rows) {
                if (row.category) {
                    counts[row.category] = (counts[row.category] || 0) + 1;
                }
            }
            const result = Object.entries(counts)
                .map(([category, count]) => ({ category, count }))
                .sort((a, b) => b.count - a.count);

            return json(result, 200);
        } catch (e) {
            return json({ error: e?.message || "categories_fetch_failed" }, 500);
        }
    }

    /* ==============================
       POST /api/fetch-dental-videos
       POST /api/categorize-dental-videos
       Proxied to Cloudflare Pages Functions so they can access
       Pages-level env vars (YOUTUBE_API_KEY, GEMINI_API_KEY).
    ============================== */
    if (
        (pathname === "/api/fetch-dental-videos" || pathname === "/api/categorize-dental-videos") &&
        request.method === "POST"
    ) {
        const pagesUrl = new URL(request.url);
        pagesUrl.hostname = "e-learning-ddw.pages.dev";
        pagesUrl.port = "";
        pagesUrl.protocol = "https:";

        const proxyRes = await fetch(pagesUrl.toString(), {
            method: request.method,
            headers: request.headers,
            body: request.body,
        });

        const responseBody = await proxyRes.text();
        return new Response(responseBody, {
            status: proxyRes.status,
            headers: {
                "Content-Type": proxyRes.headers.get("Content-Type") || "application/json",
                ...corsHeaders,
            },
        });
    }

    // Route matched prefix but no specific handler — shouldn't happen
    return null;
}
