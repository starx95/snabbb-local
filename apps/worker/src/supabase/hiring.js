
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

async function sbFetch(env, url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: {
            ...sbHeaders(env),
            ...(options.headers || {}),
        },
    });
    const text = await res.text();
    if (!res.ok) {
        throw new Error(text || `Supabase error ${res.status}`);
    }
    return text ? JSON.parse(text) : null;
}

function json(body, status = 200, headers = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ...headers },
    });
}

function isUUID(str) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
}

function parseId(pathname) {
    const parts = pathname.split("/").filter(Boolean);
    const lastPart = parts[parts.length - 1] || null;
    // Only return if it looks like a UUID, otherwise return null
    return lastPart && isUUID(lastPart) ? lastPart : null;
}

function generateShortCode(length = 6) {
    const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    const randomValues = new Uint32Array(length);
    crypto.getRandomValues(randomValues);
    for (let i = 0; i < length; i++) {
        result += chars.charAt(randomValues[i] % chars.length);
    }
    return result;
}

export async function handleHiringApi({
    request,
    env,
    corsHeaders,
    getTokenFromRequest,
    decodeAndValidateToken,
    getProfileByEmail,
}) {
    try {
        const url = new URL(request.url);
        const pathname = url.pathname;

        if (!pathname.startsWith("/api/jobs") &&
            !pathname.startsWith("/api/applications") &&
            !pathname.startsWith("/api/organizations") &&
            !pathname.startsWith("/api/profiles") &&
            !pathname.startsWith("/api/seeker-profiles") &&
            !pathname.startsWith("/api/seekers") &&
            !pathname.startsWith("/api/work-experience") &&
            !pathname.startsWith("/api/education") &&
            !pathname.startsWith("/api/chat") &&
            !pathname.startsWith("/api/documents") &&
            !pathname.startsWith("/api/admin") &&
            !pathname.startsWith("/api/hiring")) {
            return null;
        }


        let profile = null;
        const token = getTokenFromRequest(request);

        if (token) {
            const decoded = decodeAndValidateToken(token);
            if (decoded.ok) {
                profile = await getProfileByEmail(env, decoded.email);
            }
        }

        if (token && !profile) {
            return json({ error: "Not authenticated: Profile record not found." }, 401, corsHeaders);
        }

        const supabaseBase = baseUrl(env);

        /* ==============================
           Jobs
           ============================== */
        if (pathname.startsWith("/api/jobs")) {
            const isSaved = pathname.endsWith("/save");
            const isHidden = pathname.endsWith("/hide");
            const isSavedList = pathname === "/api/jobs/saved";
            const isHiddenList = pathname === "/api/jobs/hidden";
            const isSlug = pathname.startsWith("/api/jobs/slug/");
            const isCreate = pathname === "/api/jobs" && request.method === "POST";
            const isStatusUpdate = pathname.endsWith("/status");
            const isDelete = request.method === "DELETE" && !isSaved && !isHidden;
            const jobId = !isSavedList && !isHiddenList && !isSlug && !isCreate ? parseId(pathname.replace(/\/save$|\/hide$|\/status$/, "")) : null;

            // PUBLIC ACCESS: List Jobs & Get Job by Slug/ID
            // NO AUTH REQUIRED for these specific GET requests

            // List Saved Jobs (Requires Auth)
            if (isSavedList) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                if (request.method === "GET") {
                    const q = `${supabaseBase}/rest/v1/job_saves?select=job_id,jobs(*,organizations(id,org_name,city,country,logo_url))&user_id=eq.${profile.user_id}&order=created_at.desc`;
                    const data = await sbFetch(env, q, { method: "GET" });
                    return json({ ok: true, data }, 200, corsHeaders);
                }
            }

            // List Hidden Jobs (Requires Auth)
            if (isHiddenList) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                if (request.method === "GET") {
                    const q = `${supabaseBase}/rest/v1/job_hides?select=job_id&user_id=eq.${profile.user_id}`;
                    const data = await sbFetch(env, q, { method: "GET" });
                    return json({ ok: true, data: data.map(d => d.job_id) }, 200, corsHeaders);
                }
            }

            // Save/Unsave Job (Requires Auth)
            if (isSaved) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                // ... logic to follow in next chunks if needed, but the auth check is what determines flow
            }


            // Hide/Unhide Job (Requires Auth)
            if (isHidden) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
            }

            // Save Job
            if (isSaved && request.method === "POST" && jobId) {
                const q = `${supabaseBase}/rest/v1/job_saves`;
                try {
                    await sbFetch(env, q, {
                        method: "POST",
                        body: JSON.stringify({ user_id: profile.user_id, job_id: jobId }),
                    });
                } catch (e) {
                    // Ignore duplicate
                    if (!e.message?.includes("duplicate") && !e.message?.includes("23505")) throw e;
                }
                return json({ ok: true }, 200, corsHeaders);
            }

            // Unsave Job
            if (isSaved && request.method === "DELETE" && jobId) {
                const q = `${supabaseBase}/rest/v1/job_saves?user_id=eq.${profile.user_id}&job_id=eq.${jobId}`;
                await sbFetch(env, q, { method: "DELETE" });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Hide Job
            if (isHidden && request.method === "POST" && jobId) {
                const q = `${supabaseBase}/rest/v1/job_hides`;
                try {
                    await sbFetch(env, q, {
                        method: "POST",
                        body: JSON.stringify({ user_id: profile.user_id, job_id: jobId }),
                    });
                } catch (e) {
                    // Ignore duplicate
                    if (!e.message?.includes("duplicate") && !e.message?.includes("23505")) throw e;
                }
                return json({ ok: true }, 200, corsHeaders);
            }

            // Unhide Job
            if (isHidden && request.method === "DELETE" && jobId) {
                const q = `${supabaseBase}/rest/v1/job_hides?user_id=eq.${profile.user_id}&job_id=eq.${jobId}`;
                await sbFetch(env, q, { method: "DELETE" });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Get Job By Slug
            if (isSlug && request.method === "GET") {
                const slug = pathname.replace("/api/jobs/slug/", "");
                // First try by slug
                let q = `${supabaseBase}/rest/v1/jobs?slug=eq.${encodeURIComponent(slug)}&select=*,organizations(id,org_name,city,country,logo_url)`;
                let data = await sbFetch(env, q, { method: "GET" });
                let job = Array.isArray(data) && data.length > 0 ? data[0] : null;

                // If not found, try as UUID (legacy support)
                if (!job) {
                    const uuidRegex = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                    const potentialId = slug.match(uuidRegex)?.[0];
                    if (potentialId) {
                        q = `${supabaseBase}/rest/v1/jobs?id=eq.${potentialId}&select=*,organizations(id,org_name,city,country,logo_url)`;
                        data = await sbFetch(env, q, { method: "GET" });
                        job = Array.isArray(data) && data.length > 0 ? data[0] : null;
                    }
                }
                return json({ ok: true, job }, 200, corsHeaders);
            }

            // Create Job
            if (isCreate) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                const body = await request.json();

                // Enforce org verification — only verified orgs can post jobs
                const orgVerifyQ = `${supabaseBase}/rest/v1/organizations?id=eq.${body.org_id}&select=verified_status`;
                const orgVerifyData = await sbFetch(env, orgVerifyQ, { method: "GET" });
                if (!orgVerifyData || orgVerifyData.length === 0) {
                    return json({ error: "Organization not found" }, 404, corsHeaders);
                }
                if (orgVerifyData[0].verified_status !== 'verified') {
                    return json({ error: "Your organization must be verified before posting jobs." }, 403, corsHeaders);
                }
                const q = `${supabaseBase}/rest/v1/jobs?select=*`;
                const status = body.status || 'draft';
                const newJob = {
                    ...body,
                    status,
                    specialty_tags: body.specialty_tags || [],
                    benefits: body.benefits || {},
                };

                if (status === 'published') {
                    const now = new Date();
                    newJob.published_at = now.toISOString();
                    const expiresAt = new Date(now);
                    expiresAt.setDate(now.getDate() + 30);
                    newJob.expires_at = expiresAt.toISOString();
                }

                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(newJob)
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Update Job (general)
            if (jobId && request.method === "PUT" && !isStatusUpdate) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                const body = await request.json();
                const updateData = {
                    ...body,
                    updated_at: new Date().toISOString()
                };
                const q = `${supabaseBase}/rest/v1/jobs?id=eq.${jobId}&select=*`;
                const data = await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(updateData)
                });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }

            // Update Job Status
            if (isStatusUpdate && request.method === "PUT") {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);
                const realJobId = parseId(pathname.replace("/status", ""));
                const body = await request.json();
                const updateData = {
                    status: body.status,
                    updated_at: new Date().toISOString()
                };
                if (body.status === 'published') {
                    const now = new Date();
                    updateData.published_at = now.toISOString();
                    const expiresAt = new Date(now);
                    expiresAt.setDate(now.getDate() + 30);
                    updateData.expires_at = expiresAt.toISOString();
                }
                if (body.status === 'closed') {
                    updateData.closed_at = new Date().toISOString();
                }
                const q = `${supabaseBase}/rest/v1/jobs?id=eq.${realJobId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(updateData)
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Delete Job
            if (isDelete && jobId) {
                if (!profile) return json({ error: "Unauthorized" }, 401, corsHeaders);

                try {
                    // 1. Preserve conversations but remove job link
                    await sbFetch(env, `${supabaseBase}/rest/v1/conversations?job_id=eq.${jobId}`, {
                        method: "PATCH",
                        body: JSON.stringify({ job_id: null })
                    }).catch(() => { });

                    // 2. Fetch applications for this job and delete their events
                    const apps = await sbFetch(env, `${supabaseBase}/rest/v1/applications?job_id=eq.${jobId}&select=id`, { method: "GET" });
                    if (Array.isArray(apps) && apps.length > 0) {
                        for (const app of apps) {
                            await sbFetch(env, `${supabaseBase}/rest/v1/application_events?application_id=eq.${app.id}`, { method: "DELETE" }).catch(() => { });
                        }
                        await sbFetch(env, `${supabaseBase}/rest/v1/applications?job_id=eq.${jobId}`, { method: "DELETE" }).catch(() => { });
                    }

                    // 3. Delete job_hides and job_saves
                    await sbFetch(env, `${supabaseBase}/rest/v1/job_hides?job_id=eq.${jobId}`, { method: "DELETE" }).catch(() => { });
                    await sbFetch(env, `${supabaseBase}/rest/v1/job_saves?job_id=eq.${jobId}`, { method: "DELETE" }).catch(() => { });

                    // 4. Finally delete the job
                    const q = `${supabaseBase}/rest/v1/jobs?id=eq.${jobId}`;
                    await sbFetch(env, q, { method: "DELETE" });

                    return json({ ok: true }, 200, corsHeaders);
                } catch (error) {
                    console.error("Error creating cascading delete for job:", error);
                    return json({ error: error.message || "Failed to delete job dependencies" }, 500, corsHeaders);
                }
            }

            // Get Job Details by ID
            if (jobId && request.method === "GET") {
                const q = `${supabaseBase}/rest/v1/jobs?id=eq.${jobId}&select=*,organizations(id,org_name,city,country,logo_url)`;
                const data = await sbFetch(env, q, { method: "GET" });
                const job = Array.isArray(data) ? data[0] : data;
                return json({ ok: true, job }, 200, corsHeaders);
            }

            // List Jobs
            if (!jobId && request.method === "GET") {
                const searchParams = url.searchParams;
                let query = `${supabaseBase}/rest/v1/jobs?select=*,organizations(id,org_name,city,country,logo_url)&order=created_at.desc`;

                // Add expiration Filter: only show if expires_at is in the future or null
                // Note: We don't filter if looking for a specific org (employer view)
                if (!searchParams.get("orgId") && searchParams.get("expired") !== "true") {
                    const now = new Date().toISOString();
                    query += `&or=(expires_at.is.null,expires_at.gt.${now})`;
                }

                // If expired filter is explicitly requested
                if (searchParams.get("expired") === "true") {
                    const now = new Date().toISOString();
                    query += `&expires_at=lte.${now}`;
                }

                // Basic Filters
                if (searchParams.get("status")) query += `&status=eq.${searchParams.get("status")}`;
                if (searchParams.get("orgId")) query += `&org_id=eq.${searchParams.get("orgId")}`;
                if (searchParams.get("employmentType")) {
                    const empTypeMap = {
                        'Full-time': 'full_time',
                        'Part-time': 'part_time',
                        'Internship': 'internship',
                        'Contract': 'contract',
                        'Temporary': 'temporary',
                    };
                    const empType = empTypeMap[searchParams.get("employmentType")] || searchParams.get("employmentType");
                    query += `&employment_type=eq.${empType}`;
                }
                if (searchParams.get("experienceLevel")) {
                    const expLevelMap = {
                        'New Grad': 'entry',
                        'Junior': 'junior',
                        'Mid': 'mid',
                        'Senior': 'senior',
                    };
                    const expLevel = expLevelMap[searchParams.get("experienceLevel")] || searchParams.get("experienceLevel");
                    query += `&experience_level=eq.${expLevel}`;
                }
                if (searchParams.get("newGrad") === "true") query += `&new_grad_welcome=eq.true`;
                if (searchParams.get("training") === "true") query += `&training_provided=eq.true`;
                if (searchParams.get("internship") === "true") query += `&internship_available=eq.true`;

                // Keyword search
                if (searchParams.get("keyword")) {
                    const kw = encodeURIComponent(searchParams.get("keyword")).replace(/%20/g, '*');
                    query += `&or=(title.ilike.*${kw}*,description.ilike.*${kw}*)`;
                }

                // Location search
                if (searchParams.get("location")) {
                    const loc = encodeURIComponent(searchParams.get("location")).replace(/%20/g, '*');
                    query += `&or=(city.ilike.*${loc}*,country.ilike.*${loc}*)`;
                }

                if (searchParams.get("country") && searchParams.get("country").trim() !== "") {
                    // Use ilike with wildcards to be robust against spacing or casing issues
                    const country = encodeURIComponent(searchParams.get("country").trim());
                    query += `&country=ilike.*${country}*`;
                }

                // Specialty filter
                if (searchParams.get("specialty")) {
                    query += `&specialty_tags=cs.{${encodeURIComponent(searchParams.get("specialty"))}}`;
                }

                // Salary minimum filter
                if (searchParams.get("salaryMin")) {
                    query += `&salary_max=gte.${searchParams.get("salaryMin")}`;
                }

                // Pagination
                const page = parseInt(searchParams.get("page") || "1");
                const limit = parseInt(searchParams.get("limit") || "6");
                const offset = (page - 1) * limit;

                const data = await sbFetch(env, query, {
                    method: "GET",
                    headers: {
                        "Range": `${offset}-${offset + limit - 1}`,
                        "Prefer": "count=exact"
                    }
                });

                return json({ ok: true, data }, 200, corsHeaders);
            }
        }

        /* ==============================
           Applications
           ============================== */
        if (pathname.startsWith("/api/applications")) {
            const isFavorite = pathname.endsWith("/favorite");
            const isNotes = pathname.endsWith("/notes");
            const isCandidates = pathname === "/api/applications/candidates";
            const appId = parseId(pathname.replace(/\/favorite$|\/notes$/, ""));
            const isGenericList = pathname === "/api/applications";

            // List Candidates for Org
            if (isCandidates && request.method === "GET") {
                const orgId = url.searchParams.get("orgId");
                if (!orgId) return json({ error: "orgId required" }, 400, corsHeaders);

                // Fetch applications with jobs and resumes - include screening_questions
                const appQuery = `${supabaseBase}/rest/v1/applications?select=*,is_favorite,jobs!applications_job_id_fkey(title,screening_questions),seeker_documents!applications_resume_doc_id_fkey(storage_path)&org_id=eq.${orgId}`;
                const applications = await sbFetch(env, appQuery, { method: "GET" });

                if (!applications || applications.length === 0) {
                    return json({ ok: true, data: [] }, 200, corsHeaders);
                }

                // Get unique seeker IDs
                const seekerIds = [...new Set(applications.map(app => app.seeker_user_id))];

                // Fetch profiles with seeker_profiles
                const profileQuery = `${supabaseBase}/rest/v1/profiles?select=user_id,name,seeker_profiles(school_name,expected_graduation_date)&user_id=in.(${seekerIds.join(",")})`;
                const profiles = await sbFetch(env, profileQuery, { method: "GET" });

                // Create profile map
                const profileMap = {};
                (profiles || []).forEach(p => { profileMap[p.user_id] = p; });

                // Map to candidates
                const candidates = applications.map(app => {
                    const profile = profileMap[app.seeker_user_id];
                    const seekerProfile = profile?.seeker_profiles?.[0] || profile?.seeker_profiles || null;
                    const job = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs;
                    const resume = Array.isArray(app.seeker_documents) ? app.seeker_documents[0] : app.seeker_documents;

                    const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

                    return {
                        id: app.id,
                        name: profile?.name || 'Unknown',
                        school: seekerProfile?.school_name || 'Unknown',
                        gradDate: seekerProfile?.expected_graduation_date?.substring(0, 7) || '',
                        skills: [],
                        status: capitalize(app.status),
                        rating: 4.0,
                        city: '',
                        notes: app.employer_notes || undefined,
                        jobId: app.job_id,
                        jobTitle: job?.title || 'Unknown Role',
                        isFavorite: app.is_favorite,
                        resumePath: resume?.storage_path,
                        seekerId: profile?.user_id,
                        screeningAnswers: app.screening_answers,
                        screeningQuestions: job?.screening_questions
                    };
                });

                return json({ ok: true, data: candidates }, 200, corsHeaders);
            }

            // List Applications
            if (isGenericList && request.method === "GET") {
                const orgId = url.searchParams.get("orgId");
                const jobId = url.searchParams.get("jobId");
                const seekerUserId = url.searchParams.get("seekerUserId");
                const status = url.searchParams.get("status");

                // If no filters provided, we need a logged-in user to default to their applications
                if (!orgId && !jobId && !seekerUserId && !profile) {
                    return json({ error: "Unauthorized" }, 401, corsHeaders);
                }

                let q = `${supabaseBase}/rest/v1/applications?select=*,profiles!applications_seeker_user_id_fkey(user_id,name),jobs!applications_job_id_fkey(title,city,org_id,organizations(id,org_name,city,state))&order=created_at.desc`;

                if (orgId) q += `&org_id=eq.${orgId}`;
                if (jobId) q += `&job_id=eq.${jobId}`;
                if (seekerUserId) q += `&seeker_user_id=eq.${seekerUserId}`;
                if (status) q += `&status=eq.${status}`;

                // If no filters, default to seeker's own applications
                if (!orgId && !jobId && !seekerUserId) {
                    q += `&seeker_user_id=eq.${profile.user_id}`;
                }

                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Submit Application
            if (isGenericList && request.method === "POST") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/applications`;
                const submission = {
                    ...body,
                    seeker_user_id: profile.user_id,
                    status: body.status || "applied",
                    screening_answers: body.screening_answers || {},
                };

                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(submission)
                });

                // Create application event
                const eventQ = `${supabaseBase}/rest/v1/application_events`;
                await sbFetch(env, eventQ, {
                    method: "POST",
                    body: JSON.stringify({
                        application_id: data[0].id,
                        actor_user_id: profile.user_id,
                        event_type: 'status_change',
                        payload: { status: data[0].status }
                    })
                });

                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Toggle Favorite
            if (isFavorite && request.method === "PUT") {
                const realAppId = parseId(pathname.replace("/favorite", ""));
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/applications?id=eq.${realAppId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify({ is_favorite: body.isFavorite })
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Update Notes
            if (isNotes && request.method === "PUT") {
                const realAppId = parseId(pathname.replace("/notes", ""));
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/applications?id=eq.${realAppId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify({
                        employer_notes: body.notes,
                        updated_at: new Date().toISOString()
                    })
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Get Application
            if (appId && request.method === "GET" && !isFavorite && !isNotes) {
                const q = `${supabaseBase}/rest/v1/applications?id=eq.${appId}&select=*,jobs!applications_job_id_fkey(*),profiles!applications_seeker_user_id_fkey(*),seeker_documents!applications_resume_doc_id_fkey(*)`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }

            // Update Application Status
            if (appId && request.method === "PUT" && !isFavorite && !isNotes) {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/applications?id=eq.${appId}`;
                const updateData = {
                    ...body,
                    updated_at: new Date().toISOString()
                };
                const data = await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(updateData)
                });

                // Create application event for status change
                if (body.status) {
                    const eventQ = `${supabaseBase}/rest/v1/application_events`;
                    await sbFetch(env, eventQ, {
                        method: "POST",
                        body: JSON.stringify({
                            application_id: appId,
                            actor_user_id: profile.user_id,
                            event_type: 'status_change',
                            payload: { status: body.status }
                        })
                    });
                }

                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }
        }

        /* ==============================
           Organizations
           ============================== */
        if (pathname.startsWith("/api/organizations")) {
            // ---- Direct member operations by member ID ----
            const isMemberDirectOp = pathname.startsWith("/api/organizations/members/");
            if (isMemberDirectOp) {
                const memberParts = pathname.split("/");
                const isAcceptMember = pathname.endsWith("/accept");
                const memberId = isAcceptMember ? memberParts[memberParts.length - 2] : memberParts[memberParts.length - 1];

                // Accept Invitation
                if (isAcceptMember && request.method === "POST") {
                    const q = `${supabaseBase}/rest/v1/organization_members?id=eq.${memberId}`;
                    await sbFetch(env, q, {
                        method: "PATCH",
                        body: JSON.stringify({ status: 'active' })
                    });
                    return json({ ok: true }, 200, corsHeaders);
                }

                // Remove Member
                if (request.method === "DELETE") {
                    // Check if requester is owner
                    // First get the member record to know the org_id
                    const memberQ = `${supabaseBase}/rest/v1/organization_members?id=eq.${memberId}&select=org_id`;
                    const memberData = await sbFetch(env, memberQ, { method: "GET" });

                    if (!memberData || memberData.length === 0) {
                        return json({ error: "Member not found" }, 404, corsHeaders);
                    }

                    const orgId = memberData[0].org_id;

                    // Get org owner
                    const orgQ = `${supabaseBase}/rest/v1/organizations?id=eq.${orgId}&select=owner_user_id`;
                    const orgData = await sbFetch(env, orgQ, { method: "GET" });

                    if (!orgData || orgData.length === 0) {
                        return json({ error: "Organization not found" }, 404, corsHeaders);
                    }

                    if (orgData[0].owner_user_id !== profile.user_id) {
                        return json({ error: "Only the organization owner can remove members." }, 403, corsHeaders);
                    }

                    const q = `${supabaseBase}/rest/v1/organization_members?id=eq.${memberId}`;
                    await sbFetch(env, q, { method: "DELETE" });
                    return json({ ok: true }, 200, corsHeaders);
                }

                // Update Member Role
                if (request.method === "PATCH") {
                    const body = await request.json();
                    const q = `${supabaseBase}/rest/v1/organization_members?id=eq.${memberId}`;
                    await sbFetch(env, q, {
                        method: "PATCH",
                        body: JSON.stringify({ member_role: body.role })
                    });
                    return json({ ok: true }, 200, corsHeaders);
                }
            }

            // ---- Invite link creation ----
            const isInviteLinkCreate = pathname.endsWith("/invite-link");
            if (isInviteLinkCreate && request.method === "POST") {
                const realOrgId = parseId(pathname.replace("/invite-link", ""));
                const body = await request.json();
                const expiresAt = new Date();
                expiresAt.setDate(expiresAt.getDate() + (body.expiresInDays || 7));

                const shortCode = generateShortCode();

                const q = `${supabaseBase}/rest/v1/organization_invites`;
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify({
                        org_id: realOrgId,
                        created_by: profile.user_id,
                        role: body.role || 'hr',
                        expires_at: expiresAt.toISOString(),
                        short_code: shortCode
                    })
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // ---- Short Invite Code Resolution ----
            const isShortInvite = pathname.startsWith("/api/organizations/invites/short/");
            if (isShortInvite && request.method === "GET") {
                const code = pathname.split("/").pop();
                const q = `${supabaseBase}/rest/v1/organization_invites?short_code=eq.${code}&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });

                if (!data || data.length === 0) {
                    return json({ error: "Invalid short code" }, 404, corsHeaders);
                }

                // Check expiry
                const invite = data[0];
                if (new Date(invite.expires_at) < new Date()) {
                    return json({ error: "Invite expired" }, 410, corsHeaders);
                }

                // Call get_invite_details to return enriched data compatible with frontend
                const detailsQ = `${supabaseBase}/rest/v1/rpc/get_invite_details`;
                const detailsData = await sbFetch(env, detailsQ, {
                    method: "POST",
                    body: JSON.stringify({ invite_token: invite.token })
                });
                const result = detailsData && detailsData.length > 0 ? detailsData[0] : null;

                if (result && result.org_id) {
                    const orgQ = `${supabaseBase}/rest/v1/organizations?id=eq.${result.org_id}&select=logo_url`;
                    const orgData = await sbFetch(env, orgQ, { method: "GET" });
                    if (orgData && orgData.length > 0) {
                        result.logo_url = orgData[0].logo_url;
                    }
                }

                // Return both the raw invite (with token) and the enriched details
                return json({ ok: true, data: { ...result, token: invite.token } }, 200, corsHeaders);
            }

            // ---- Invite token operations ----
            const isInviteToken = pathname.startsWith("/api/organizations/invites/");
            if (isInviteToken) {
                const inviteParts = pathname.split("/");
                const isAcceptInviteLink = pathname.endsWith("/accept");
                const inviteToken = isAcceptInviteLink ? inviteParts[inviteParts.length - 2] : inviteParts[inviteParts.length - 1];

                // Get Invite Details
                if (!isAcceptInviteLink && request.method === "GET") {
                    const q = `${supabaseBase}/rest/v1/rpc/get_invite_details`;
                    const data = await sbFetch(env, q, {
                        method: "POST",
                        body: JSON.stringify({ invite_token: inviteToken })
                    });
                    const result = data && data.length > 0 ? data[0] : null;

                    if (result && result.org_id) {
                        const orgQ = `${supabaseBase}/rest/v1/organizations?id=eq.${result.org_id}&select=logo_url`;
                        const orgData = await sbFetch(env, orgQ, { method: "GET" });
                        if (orgData && orgData.length > 0) {
                            result.logo_url = orgData[0].logo_url;
                        }
                    }

                    return json({ ok: true, data: result }, 200, corsHeaders);
                }

                // Accept Invite Link
                if (isAcceptInviteLink && request.method === "POST") {
                    const q = `${supabaseBase}/rest/v1/rpc/accept_invite`;
                    const data = await sbFetch(env, q, {
                        method: "POST",
                        body: JSON.stringify({ invite_token: inviteToken, p_user_id: profile.user_id })
                    });

                    // Check if the RPC call succeeded
                    if (data && data.success === false) {
                        return json({ ok: false, error: data.error || 'Failed to accept invite' }, 400, corsHeaders);
                    }

                    return json({ ok: true, data }, 200, corsHeaders);
                }
            }

            const isMe = pathname === "/api/organizations/me";
            const isMembers = pathname.endsWith("/members");
            const isInvite = pathname.endsWith("/invite");
            const isLeave = pathname.endsWith("/leave");
            const isVerification = pathname.endsWith("/request-verification");
            const isUpdateVerification = pathname.includes("/verification/");
            const orgId = parseId(pathname.replace(/\/members$|\/invite$|\/leave$|\/request-verification$/, ""));
            const isGenericList = pathname === "/api/organizations";

            // Get My Organizations (owned + member)
            if (isMe && request.method === "GET") {
                // Fetch owned orgs
                const ownedQ = `${supabaseBase}/rest/v1/organizations?select=*&owner_user_id=eq.${profile.user_id}`;
                const ownedOrgs = await sbFetch(env, ownedQ, { method: "GET" });

                // Fetch member orgs
                const memberQ = `${supabaseBase}/rest/v1/organization_members?select=*,organization:organizations(*)&user_id=eq.${profile.user_id}`;
                const memberOrgsData = await sbFetch(env, memberQ, { method: "GET" });

                const result = [
                    ...(ownedOrgs || []).map(org => ({ ...org, membership_type: 'owner', member_status: 'active', member_role: 'owner' })),
                    ...(memberOrgsData || []).map(m => ({ ...m.organization, membership_type: 'member', member_status: m.status, member_record_id: m.id, member_role: m.member_role }))
                ];

                return json({ ok: true, data: result }, 200, corsHeaders);
            }

            // List All Organizations (supports ?name= filter)
            if (isGenericList && request.method === "GET") {
                const nameFilter = url.searchParams.get("name");

                // PUBLIC ACCESS: Fetch by name
                if (nameFilter) {
                    const q = `${supabaseBase}/rest/v1/organizations?org_name=ilike.${encodeURIComponent(nameFilter)}&select=*`;
                    const data = await sbFetch(env, q, { method: "GET" });
                    return json({ ok: true, data: data?.[0] || null }, 200, corsHeaders);
                }

                // AUTH REQUIRED for following operations
                if (!profile) return json({ ok: true, data: [] }, 200, corsHeaders);

                // ADMIN OVERRIDE: Admins can see all organizations
                if (profile.account_type === 'admin') {
                    let q = `${supabaseBase}/rest/v1/organizations?select=*&order=created_at.desc`;
                    const data = await sbFetch(env, q, { method: "GET" });
                    return json({ ok: true, data }, 200, corsHeaders);
                }

                // Fetch via organization_members for current user
                const q = `${supabaseBase}/rest/v1/organization_members?user_id=eq.${profile.user_id}&select=id,member_role,status,organization:organizations(*)`;
                const membersData = await sbFetch(env, q, { method: "GET" });

                // Transform to flatten structure
                const data = (membersData || []).map(m => {
                    if (!m.organization) return null;
                    return {
                        ...m.organization,
                        member_role: m.member_role,
                        member_status: m.status,
                        member_record_id: m.id
                    };
                }).filter(Boolean);

                // Sort by created_at desc (if available in org)
                data.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Create Organization
            if (isGenericList && request.method === "POST") {
                // Enforce single org limit
                const existingQ = `${supabaseBase}/rest/v1/organizations?select=id&owner_user_id=eq.${profile.user_id}`;
                const existingOrgs = await sbFetch(env, existingQ, { method: "GET" });

                const memberQ = `${supabaseBase}/rest/v1/organization_members?select=id&user_id=eq.${profile.user_id}`;
                const memberOrgs = await sbFetch(env, memberQ, { method: "GET" });

                if ((existingOrgs && existingOrgs.length > 0) || (memberOrgs && memberOrgs.length > 0)) {
                    return json({ error: "You are already a member or owner of an organization" }, 400, corsHeaders);
                }

                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/organizations`;
                const newOrg = { ...body, owner_user_id: profile.user_id };
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(newOrg)
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Update Organization
            if (orgId && request.method === "PUT" && !isMembers && !isInvite && !isLeave && !isVerification && !isUpdateVerification) {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/organizations?id=eq.${orgId}`;
                const data = await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(body)
                });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }

            // Organization Members
            if (isMembers && orgId && request.method === "GET") {
                const realOrgId = parseId(pathname.replace("/members", ""));
                const q = `${supabaseBase}/rest/v1/organization_members?org_id=eq.${realOrgId}&select=*,profile:profiles!organization_members_user_id_fkey(name,email)`;
                const data = await sbFetch(env, q, { method: "GET" });

                // Fetch owner to ensure they are in the list
                const orgQ = `${supabaseBase}/rest/v1/organizations?id=eq.${realOrgId}&select=owner_user_id,created_at`;
                const orgData = await sbFetch(env, orgQ, { method: "GET" });

                if (orgData && orgData.length > 0) {
                    const ownerId = orgData[0].owner_user_id;
                    // Check if owner is already in the list (in case they added themselves as a member somehow)
                    const isOwnerInList = data.some(m => m.user_id === ownerId);

                    if (!isOwnerInList) {
                        // Fetch owner profile
                        const profileQ = `${supabaseBase}/rest/v1/profiles?user_id=eq.${ownerId}&select=name,email`;
                        const profileData = await sbFetch(env, profileQ, { method: "GET" });

                        if (profileData && profileData.length > 0) {
                            // Add owner to the top of the list
                            data.unshift({
                                id: `owner-${ownerId}`,
                                org_id: realOrgId,
                                user_id: ownerId,
                                member_role: 'owner',
                                status: 'active',
                                invited_email: null,
                                created_at: orgData[0].created_at,
                                profile: profileData[0]
                            });
                        }
                    }
                }

                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Invite Member
            if (isInvite && request.method === "POST") {
                const realOrgId = parseId(pathname.replace("/invite", ""));
                const body = await request.json();

                // Look up user by email
                const aliasQ = `${supabaseBase}/rest/v1/profiles?select=user_id&email=eq.${encodeURIComponent(body.email)}`;
                const aliasData = await sbFetch(env, aliasQ, { method: "GET" });

                if (!aliasData || aliasData.length === 0) {
                    return json({ error: "User not found. Please ensure the user has an existing account with this email." }, 404, corsHeaders);
                }

                // Check if already a member
                const existingQ = `${supabaseBase}/rest/v1/organization_members?org_id=eq.${realOrgId}&user_id=eq.${aliasData[0].user_id}`;
                const existing = await sbFetch(env, existingQ, { method: "GET" });

                if (existing && existing.length > 0) {
                    return json({ error: "User is already a member of this organization" }, 400, corsHeaders);
                }

                // Insert membership
                const q = `${supabaseBase}/rest/v1/organization_members`;
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify({
                        org_id: realOrgId,
                        user_id: aliasData[0].user_id,
                        member_role: body.role || 'hr',
                        status: 'invited',
                        invited_email: body.email
                    })
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Leave Organization
            if (isLeave && request.method === "POST") {
                const realOrgId = parseId(pathname.replace("/leave", ""));

                // Check if owner
                const orgQ = `${supabaseBase}/rest/v1/organizations?id=eq.${realOrgId}&select=owner_user_id`;
                const orgData = await sbFetch(env, orgQ, { method: "GET" });

                if (orgData && orgData[0]?.owner_user_id === profile.user_id) {
                    return json({ error: "Owners cannot leave their organization. You must delete the organization or transfer ownership." }, 400, corsHeaders);
                }

                // Delete from organization_members
                const q = `${supabaseBase}/rest/v1/organization_members?org_id=eq.${realOrgId}&user_id=eq.${profile.user_id}`;
                await sbFetch(env, q, { method: "DELETE" });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Request Verification
            if (isVerification && request.method === "POST") {
                const realOrgId = parseId(pathname.replace("/request-verification", ""));
                const q = `${supabaseBase}/rest/v1/organizations?id=eq.${realOrgId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify({ verified_status: 'pending' })
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Update Verification Status (admin)
            if (isUpdateVerification && request.method === "PUT") {
                const parts = pathname.split("/");
                const realOrgId = parts[parts.indexOf("organizations") + 1];
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/organizations?id=eq.${realOrgId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify({ verified_status: body.status })
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Get Single Organization
            if (orgId && request.method === "GET" && !isMembers) {
                const q = `${supabaseBase}/rest/v1/organizations?id=eq.${orgId}&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }
        }

        /* ==============================
           Profiles / Seekers
           ============================== */
        if (pathname.startsWith("/api/profiles/me")) {
            if (request.method === "GET") {
                return json({ ok: true, profile }, 200, corsHeaders);
            }
            if (request.method === "PUT") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/profiles?user_id=eq.${profile.user_id}`;
                const data = await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(body)
                });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }
        }

        if (pathname.startsWith("/api/seekers")) {
            const seekerId = parseId(pathname);
            if (seekerId && request.method === "GET") {
                // Get public seeker profile info
                const profileQ = `${supabaseBase}/rest/v1/profiles?user_id=eq.${seekerId}&select=*`;
                const profileData = await sbFetch(env, profileQ, { method: "GET" });

                const seekerQ = `${supabaseBase}/rest/v1/seeker_profiles?user_id=eq.${seekerId}&select=*`;
                const seekerData = await sbFetch(env, seekerQ, { method: "GET" });

                return json({
                    ok: true,
                    data: {
                        profile: profileData?.[0] || null,
                        seekerProfile: seekerData?.[0] || null
                    }
                }, 200, corsHeaders);
            }
        }

        /* ==============================
           Seeker Profiles
           ============================== */
        if (pathname.startsWith("/api/seeker-profiles")) {
            // Upsert seeker profile
            if (request.method === "PUT") {
                const body = await request.json();
                const upsertData = {
                    user_id: profile.user_id,
                    ...(body.school_name !== undefined && { school_name: body.school_name }),
                    ...(body.expected_graduation_date !== undefined && { expected_graduation_date: body.expected_graduation_date }),
                    ...(body.clinical_exposures !== undefined && { clinical_exposures: body.clinical_exposures }),
                    ...(body.seeker_type !== undefined && { seeker_type: body.seeker_type }),
                };

                // Check if exists
                const checkQ = `${supabaseBase}/rest/v1/seeker_profiles?user_id=eq.${profile.user_id}&select=user_id`;
                const existing = await sbFetch(env, checkQ, { method: "GET" });

                let data;
                if (existing && existing.length > 0) {
                    // Update
                    const q = `${supabaseBase}/rest/v1/seeker_profiles?user_id=eq.${profile.user_id}`;
                    data = await sbFetch(env, q, {
                        method: "PATCH",
                        headers: { "Prefer": "return=representation" },
                        body: JSON.stringify(upsertData)
                    });
                } else {
                    // Insert
                    const q = `${supabaseBase}/rest/v1/seeker_profiles`;
                    data = await sbFetch(env, q, {
                        method: "POST",
                        headers: { "Prefer": "return=representation" },
                        body: JSON.stringify(upsertData)
                    });
                }

                return json({ ok: true, data: data?.[0] || null }, 200, corsHeaders);
            }
        }

        /* ==============================
           Work Experience
           ============================== */
        if (pathname.startsWith("/api/work-experience")) {
            const expId = parseId(pathname);
            const isGenericList = pathname === "/api/work-experience";

            // List Work Experience
            if (isGenericList && request.method === "GET") {
                const userId = url.searchParams.get("userId") || profile.user_id;
                const q = `${supabaseBase}/rest/v1/work_experience?job_seeker_id=eq.${userId}&order=start_date.desc&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Add Work Experience
            if (isGenericList && request.method === "POST") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/work_experience`;
                const newExp = {
                    job_seeker_id: profile.user_id,
                    company_name: body.companyName,
                    job_title: body.jobTitle,
                    location: body.location,
                    start_date: body.startDate,
                    end_date: body.endDate,
                    is_current: body.isCurrent,
                    description: body.description
                };
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(newExp)
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Update Work Experience
            if (expId && request.method === "PUT") {
                const body = await request.json();
                const updates = {};
                if (body.companyName !== undefined) updates.company_name = body.companyName;
                if (body.jobTitle !== undefined) updates.job_title = body.jobTitle;
                if (body.location !== undefined) updates.location = body.location;
                if (body.startDate !== undefined) updates.start_date = body.startDate;
                if (body.endDate !== undefined) updates.end_date = body.endDate;
                if (body.isCurrent !== undefined) updates.is_current = body.isCurrent;
                if (body.description !== undefined) updates.description = body.description;

                const q = `${supabaseBase}/rest/v1/work_experience?id=eq.${expId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify(updates)
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Delete Work Experience
            if (expId && request.method === "DELETE") {
                const q = `${supabaseBase}/rest/v1/work_experience?id=eq.${expId}`;
                await sbFetch(env, q, { method: "DELETE" });
                return json({ ok: true }, 200, corsHeaders);
            }
        }

        /* ==============================
           Education
           ============================== */
        if (pathname.startsWith("/api/education")) {
            const eduId = parseId(pathname);
            const isGenericList = pathname === "/api/education";

            // List Education
            if (isGenericList && request.method === "GET") {
                const userId = url.searchParams.get("userId") || profile.user_id;
                const q = `${supabaseBase}/rest/v1/education?job_seeker_id=eq.${userId}&order=start_date.desc&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Add Education
            if (isGenericList && request.method === "POST") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/education`;
                const newEdu = {
                    job_seeker_id: profile.user_id,
                    institution_name: body.institutionName,
                    degree: body.degree,
                    field_of_study: body.fieldOfStudy,
                    start_date: body.startDate,
                    end_date: body.endDate,
                    is_current: body.isCurrent,
                    description: body.description
                };
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(newEdu)
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Update Education
            if (eduId && request.method === "PUT") {
                const body = await request.json();
                const updates = {};
                if (body.institutionName !== undefined) updates.institution_name = body.institutionName;
                if (body.degree !== undefined) updates.degree = body.degree;
                if (body.fieldOfStudy !== undefined) updates.field_of_study = body.fieldOfStudy;
                if (body.startDate !== undefined) updates.start_date = body.startDate;
                if (body.endDate !== undefined) updates.end_date = body.endDate;
                if (body.isCurrent !== undefined) updates.is_current = body.isCurrent;
                if (body.description !== undefined) updates.description = body.description;

                const q = `${supabaseBase}/rest/v1/education?id=eq.${eduId}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify(updates)
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Delete Education
            if (eduId && request.method === "DELETE") {
                const q = `${supabaseBase}/rest/v1/education?id=eq.${eduId}`;
                await sbFetch(env, q, { method: "DELETE" });
                return json({ ok: true }, 200, corsHeaders);
            }
        }

        /* ==============================
           Documents (Resume/Certificates)
           ============================== */
        if (pathname.startsWith("/api/documents")) {
            const isUpload = pathname === "/api/documents/upload";
            const isGenericList = pathname === "/api/documents";

            // Upload Resume File
            if (isUpload && request.method === "POST") {
                const formData = await request.formData();
                const file = formData.get("file");
                const userId = formData.get("userId") || profile.user_id;

                if (!file) return json({ error: "No file provided" }, 400, corsHeaders);

                const fileExt = file.name.split('.').pop();
                const fileName = `${userId}/${Date.now()}.${fileExt}`;

                const storageUrl = `${supabaseBase}/storage/v1/object/resumes/${fileName}`;
                const uploadRes = await fetch(storageUrl, {
                    method: "POST",
                    headers: {
                        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
                        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                        "Content-Type": file.type || "application/octet-stream",
                    },
                    body: file,
                });

                if (!uploadRes.ok) {
                    const errText = await uploadRes.text();
                    throw new Error(`Storage upload failed: ${errText}`);
                }

                return json({ ok: true, data: { filePath: fileName } }, 200, corsHeaders);
            }

            // List Documents
            if (isGenericList && request.method === "GET") {
                const userId = url.searchParams.get("userId") || profile.user_id;
                const q = `${supabaseBase}/rest/v1/seeker_documents?user_id=eq.${userId}&order=created_at.desc&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Create Document
            if (isGenericList && request.method === "POST") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/seeker_documents`;
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(body)
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }
        }

        /* ==============================
           Chat
           ============================== */

        // Debug Endpoint
        if (pathname === "/api/chat/debug-check" && request.method === "GET") {
            let q = `${supabaseBase}/rest/v1/conversations?select=*,organizations:org_id(org_name,logo_url),seeker:seeker_id(name,avatar_url),job:job_id(title)&order=last_message_at.desc`;
            let debugInfo = { profile_id: profile.user_id, account_type: profile.account_type, email: profile.email };

            // Filter based on user role
            if (profile.account_type === 'seeker') {
                q += `&seeker_id=eq.${profile.user_id}`;
                debugInfo.role = 'seeker';
            } else {
                const ownedQ = `${supabaseBase}/rest/v1/organizations?owner_user_id=eq.${profile.user_id}&select=id`;
                const ownedData = await sbFetch(env, ownedQ, { method: "GET" });
                const ownedIds = (ownedData || []).map(o => o.id);

                const memberQ = `${supabaseBase}/rest/v1/organization_members?user_id=eq.${profile.user_id}&select=org_id`;
                const memberData = await sbFetch(env, memberQ, { method: "GET" });
                const memberIds = (memberData || []).map(m => m.org_id);

                const allOrgIds = [...new Set([...ownedIds, ...memberIds])];
                debugInfo.role = 'employer';
                debugInfo.orgs = allOrgIds;

                if (allOrgIds.length > 0) {
                    q += `&org_id=in.(${allOrgIds.join(',')})`;
                }
            }

            const data = await sbFetch(env, q, { method: "GET" });
            return json({ ok: true, debug: debugInfo, data, query: q }, 200, corsHeaders);
        }

        // Simplified message delete by message ID (no conversationId needed)
        if (pathname.startsWith("/api/chat/messages/") && request.method === "DELETE") {
            const parts = pathname.split("/");
            const messageId = parts[parts.length - 1];

            // Verify ownership
            const msgQ = `${supabaseBase}/rest/v1/messages?id=eq.${messageId}&select=sender_id,attachment_url`;
            const msgData = await sbFetch(env, msgQ, { method: "GET" });

            if (!msgData || msgData.length === 0) {
                return json({ error: "Message not found" }, 404, corsHeaders);
            }

            if (msgData[0].sender_id !== profile.user_id) {
                return json({ error: "You can only delete your own messages" }, 403, corsHeaders);
            }

            // Delete attachment from storage if exists
            if (msgData[0].attachment_url) {
                try {
                    const urlParts = msgData[0].attachment_url.split('/');
                    const fileName = urlParts.slice(-2).join('/');
                    const storageUrl = `${supabaseBase}/storage/v1/object/chat-attachments/${fileName}`;
                    await fetch(storageUrl, {
                        method: "DELETE",
                        headers: {
                            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
                            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
                        },
                    });
                } catch (e) {
                    // Don't fail if attachment cleanup fails
                }
            }

            // Delete the message
            const deleteQ = `${supabaseBase}/rest/v1/messages?id=eq.${messageId}`;
            await sbFetch(env, deleteQ, { method: "DELETE" });

            return json({ ok: true }, 200, corsHeaders);
        }

        if (pathname.startsWith("/api/chat/conversations")) {
            const isMessages = pathname.includes("/messages");
            const isMarkRead = pathname.endsWith("/read");
            const isDeleteMessage = pathname.includes("/messages/") && request.method === "DELETE";
            const conversationId = parseId(pathname.replace("/messages", "").replace("/read", ""));
            const isGenericList = pathname === "/api/chat/conversations";

            // List Conversations
            if (isGenericList && request.method === "GET") {
                console.log("[DEBUG] Fetching conversations for:", profile.email, profile.account_type, profile.user_id);
                let q = `${supabaseBase}/rest/v1/conversations?select=*,organizations:org_id(org_name,logo_url),seeker:seeker_id(name,avatar_url),job:job_id(title)&order=last_message_at.desc`;

                // Filter based on user role
                if (profile.account_type === 'seeker' || profile.account_type === 'individual') {
                    q += `&seeker_id=eq.${profile.user_id}`;
                } else {
                    // Employer: Get orgs this user is part of (owner or member)
                    // 1. Owned orgs
                    const ownedQ = `${supabaseBase}/rest/v1/organizations?owner_user_id=eq.${profile.user_id}&select=id`;
                    const ownedData = await sbFetch(env, ownedQ, { method: "GET" });
                    const ownedIds = (ownedData || []).map(o => o.id);

                    // 2. Member orgs
                    const memberQ = `${supabaseBase}/rest/v1/organization_members?user_id=eq.${profile.user_id}&select=org_id`;
                    const memberData = await sbFetch(env, memberQ, { method: "GET" });
                    const memberIds = (memberData || []).map(m => m.org_id);

                    const allOrgIds = [...new Set([...ownedIds, ...memberIds])];

                    if (allOrgIds.length === 0) {
                        return json({ ok: true, data: [] }, 200, corsHeaders);
                    }

                    q += `&org_id=in.(${allOrgIds.join(',')})`;
                }

                console.log("[DEBUG] Conversations Query:", q);
                const data = await sbFetch(env, q, { method: "GET" });
                console.log("[DEBUG] Conversations Found:", data?.length);

                // Fetch last message and unread count for each conversation
                const conversationsWithDetails = await Promise.all(
                    (data || []).map(async (conv) => {
                        // Get last message
                        const msgQ = `${supabaseBase}/rest/v1/messages?conversation_id=eq.${conv.id}&order=created_at.desc&limit=1`;
                        const messages = await sbFetch(env, msgQ, { method: "GET" });

                        // Get unread count
                        const unreadQ = `${supabaseBase}/rest/v1/messages?conversation_id=eq.${conv.id}&read_at=is.null&sender_id=neq.${profile.user_id}&select=id`;
                        const unreadMessages = await sbFetch(env, unreadQ, { method: "GET", headers: { "Prefer": "count=exact" } });

                        return {
                            ...conv,
                            lastMessage: messages?.[0] || null,
                            unreadCount: unreadMessages?.length || 0
                        };
                    })
                );

                return json({ ok: true, data: conversationsWithDetails }, 200, corsHeaders);
            }

            // Create or Get Conversation
            if (isGenericList && request.method === "POST") {
                const body = await request.json();

                // Check if conversation exists
                let existingQ = `${supabaseBase}/rest/v1/conversations?org_id=eq.${body.orgId}&seeker_id=eq.${body.seekerId}`;
                const existing = await sbFetch(env, existingQ, { method: "GET" });

                if (existing && existing.length > 0) {
                    // Return existing conversation
                    const convQ = `${supabaseBase}/rest/v1/conversations?id=eq.${existing[0].id}&select=*,organizations:org_id(org_name,logo_url),seeker:seeker_id(name,avatar_url),job:job_id(title)`;
                    const convData = await sbFetch(env, convQ, { method: "GET" });
                    return json({ ok: true, data: convData[0] }, 200, corsHeaders);
                }

                // Create new conversation
                const q = `${supabaseBase}/rest/v1/conversations`;
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify({
                        org_id: body.orgId,
                        seeker_id: body.seekerId,
                        job_id: body.jobId || null
                    })
                });

                // Fetch full conversation data
                const convQ = `${supabaseBase}/rest/v1/conversations?id=eq.${data[0].id}&select=*,organizations:org_id(org_name,logo_url),seeker:seeker_id(name,avatar_url),job:job_id(title)`;
                const convData = await sbFetch(env, convQ, { method: "GET" });

                return json({ ok: true, data: convData[0] }, 201, corsHeaders);
            }

            // Mark Messages as Read
            if (isMarkRead && request.method === "POST") {
                const realConvId = parseId(pathname.replace("/read", ""));
                const q = `${supabaseBase}/rest/v1/messages?conversation_id=eq.${realConvId}&read_at=is.null&sender_id=neq.${profile.user_id}`;
                await sbFetch(env, q, {
                    method: "PATCH",
                    body: JSON.stringify({ read_at: new Date().toISOString() })
                });
                return json({ ok: true }, 200, corsHeaders);
            }

            // Delete Message
            if (isDeleteMessage) {
                const parts = pathname.split("/");
                const messageId = parts[parts.length - 1];
                const realConvId = parts[parts.indexOf("conversations") + 1];

                // Verify ownership
                const msgQ = `${supabaseBase}/rest/v1/messages?id=eq.${messageId}&select=sender_id,attachment_url`;
                const msgData = await sbFetch(env, msgQ, { method: "GET" });

                if (!msgData || msgData.length === 0) {
                    return json({ error: "Message not found" }, 404, corsHeaders);
                }

                if (msgData[0].sender_id !== profile.user_id) {
                    return json({ error: "You can only delete your own messages" }, 403, corsHeaders);
                }

                // Delete the message
                const deleteQ = `${supabaseBase}/rest/v1/messages?id=eq.${messageId}`;
                await sbFetch(env, deleteQ, { method: "DELETE" });

                return json({ ok: true }, 200, corsHeaders);
            }

            // Get Messages
            if (isMessages && conversationId && request.method === "GET" && !isMarkRead) {
                const realConvId = parseId(pathname.replace("/messages", ""));
                const q = `${supabaseBase}/rest/v1/messages?conversation_id=eq.${realConvId}&order=created_at.asc&select=*`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // Send Message
            if (isMessages && conversationId && request.method === "POST" && !isMarkRead) {
                const realConvId = parseId(pathname.replace("/messages", ""));
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/messages`;
                const msg = {
                    conversation_id: realConvId,
                    sender_id: profile.user_id,
                    content: body.content,
                    attachment_url: body.attachmentUrl || null,
                    attachment_name: body.attachmentName || null,
                    attachment_size: body.attachmentSize || null
                };
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify(msg)
                });

                // Update conversation last_message_at
                const updateConvQ = `${supabaseBase}/rest/v1/conversations?id=eq.${realConvId}`;
                await sbFetch(env, updateConvQ, {
                    method: "PATCH",
                    body: JSON.stringify({ last_message_at: new Date().toISOString() })
                });

                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // Get Single Conversation
            if (conversationId && request.method === "GET" && !isMessages && !isMarkRead) {
                const q = `${supabaseBase}/rest/v1/conversations?id=eq.${conversationId}&select=*,organizations:org_id(org_name,logo_url),seeker:seeker_id(name,avatar_url),job:job_id(title)`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }
        }

        /* ==============================
           Admin
           ============================== */
        if (pathname.startsWith("/api/admin")) {
            if (!profile || profile.account_type !== 'admin') {
                return json({ error: "Unauthorized" }, 401, corsHeaders);
            }

            // GET /api/admin/stats
            if (pathname === "/api/admin/stats" && request.method === "GET") {
                const now = new Date();
                const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

                // Helper for count queries via Range header
                const getCount = async (table, filter = "") => {
                    const q = `${supabaseBase}/rest/v1/${table}?select=id${filter}`;
                    const res = await fetch(q, {
                        method: "GET",
                        headers: { ...sbHeaders(env), "Prefer": "count=exact", "Range": "0-0" }
                    });
                    return parseInt(res.headers.get("Content-Range")?.split("/")?.[1] || "0");
                };

                const [totalJobs, jobsThisWeek, totalSeekers, totalEmployers] = await Promise.all([
                    getCount("jobs"),
                    getCount("jobs", `&created_at=gt.${sevenDaysAgo}`),
                    getCount("user_roles", `&role=eq.seeker`),
                    getCount("user_roles", `&role=eq.employer`)
                ]);

                return json({
                    ok: true,
                    data: {
                        totalJobs,
                        jobsThisWeek,
                        totalSeekers,
                        totalEmployers
                    }
                }, 200, corsHeaders);
            }

            // GET /api/admin/notes
            if (pathname === "/api/admin/notes" && request.method === "GET") {
                const q = `${supabaseBase}/rest/v1/platform_notes?select=*,profiles(name)&order=created_at.desc`;
                const data = await sbFetch(env, q, { method: "GET" });
                return json({ ok: true, data }, 200, corsHeaders);
            }

            // POST /api/admin/notes
            if (pathname === "/api/admin/notes" && request.method === "POST") {
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/platform_notes`;
                const data = await sbFetch(env, q, {
                    method: "POST",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify({
                        content: body.content,
                        created_by: profile.user_id
                    })
                });
                return json({ ok: true, data: data[0] }, 201, corsHeaders);
            }

            // PATCH /api/admin/notes/:id
            if (pathname.startsWith("/api/admin/notes/") && request.method === "PATCH") {
                const noteId = pathname.split("/").pop();
                const body = await request.json();
                const q = `${supabaseBase}/rest/v1/platform_notes?id=eq.${noteId}`;
                const data = await sbFetch(env, q, {
                    method: "PATCH",
                    headers: { "Prefer": "return=representation" },
                    body: JSON.stringify({
                        is_done: body.is_done
                    })
                });
                return json({ ok: true, data: data[0] }, 200, corsHeaders);
            }
        }

        return json({ error: "Not found" }, 404, corsHeaders);

    } catch (e) {
        return json({ error: e.message || "Internal Server Error" }, 500, corsHeaders);
    }
}
