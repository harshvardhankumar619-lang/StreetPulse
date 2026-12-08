/**
 * Supabase Edge Function: analyze-civic-issue
 *
 * Receives a base64-encoded image from an authenticated citizen,
 * sends it to the Google Gemini API, validates the structured response,
 * and returns a sanitised analysis result.
 *
 * Security guarantees:
 * - GEMINI_API_KEY is read exclusively from Deno.env — never from the request.
 * - The raw Gemini response is never forwarded to the client.
 * - Only a validated, schema-checked object is returned.
 * - The JWT from the Authorization header is verified against Supabase before processing.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GeminiAnalysisResult {
  is_civic_issue: boolean;
  category: string;
  subcategory: string;
  title: string;
  description: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  confidence: number;
  suggested_department: string;
  recommended_action: string;
  citizen_confirmation_required: boolean;
}

// ─── Valid category slugs (mirror src/lib/categories.ts) ──────────────────────

const VALID_CATEGORIES = new Set([
  "roads",
  "garbage",
  "water",
  "drainage",
  "streetlight",
  "public_property",
  "parks",
  "public_toilets",
  "environment",
  "stray_animals",
  "encroachment",
  "public_safety",
  "other",
]);

const VALID_SEVERITIES = new Set(["Low", "Medium", "High", "Critical"]);

// ─── Category label map for the AI prompt ────────────────────────────────────

const CATEGORY_LABELS: Record<string, string> = {
  roads: "Roads & Infrastructure (potholes, damaged roads, broken footpaths, damaged dividers)",
  garbage: "Garbage & Sanitation (accumulation, overflowing dustbins, illegal dumping, unclean areas)",
  water: "Water Supply (leakage, broken pipelines, water wastage)",
  drainage: "Drainage & Sewage (blocked drainage, sewage overflow, open drains)",
  streetlight: "Streetlights & Electricity (non-working lights, damaged poles, exposed wiring)",
  public_property: "Public Property (damaged bus stops, benches, public facilities)",
  parks: "Parks & Gardens (poorly maintained parks, damaged playground equipment)",
  public_toilets: "Public Toilets (unclean toilets, damaged facilities)",
  environment: "Environmental Issues (illegal dumping, pollution, burning waste)",
  stray_animals: "Stray Animals (animal concerns, animal-related sanitation)",
  encroachment: "Encroachment (footpath obstructions, public-space obstructions)",
  public_safety: "Public Safety (open manholes, damaged barriers, unsafe infrastructure)",
  other: "Other (does not fit any above category)",
};

const SUBCATEGORY_MAP: Record<string, string[]> = {
  roads: ["pothole", "damaged_road", "broken_footpath", "damaged_divider", "damaged_public_infra"],
  garbage: ["garbage_accumulation", "overflowing_dustbin", "illegal_dumping", "unclean_area"],
  water: ["water_leakage", "broken_pipeline", "water_wastage", "water_infra_damage"],
  drainage: ["blocked_drainage", "sewage_overflow", "open_drain", "damaged_drainage"],
  streetlight: ["light_not_working", "flickering_light", "damaged_pole", "exposed_electrical", "light_on_daytime"],
  public_property: ["damaged_bus_stop", "damaged_bench", "damaged_public_facility"],
  parks: ["poorly_maintained_park", "damaged_playground", "broken_garden_infra"],
  public_toilets: ["unclean_toilet", "damaged_toilet_facility", "toilet_water_problem"],
  environment: ["illegal_waste_dump", "public_pollution", "waste_burning"],
  stray_animals: ["stray_animal_concern", "animal_sanitation"],
  encroachment: ["footpath_obstruction", "public_space_obstruction", "unauthorized_occupation"],
  public_safety: ["open_manhole", "damaged_barrier", "unsafe_infra"],
  other: ["other"],
};

// ─── Prompt builder ───────────────────────────────────────────────────────────

function buildPrompt(): string {
  const categoryList = Object.entries(CATEGORY_LABELS)
    .map(([slug, desc]) => `  - "${slug}": ${desc}`)
    .join("\n");

  return `You are a civic infrastructure issue classification system for Indian municipalities.

Analyse the provided image and determine whether it shows a civic infrastructure problem.

Respond with ONLY a valid JSON object — no markdown, no code fences, no explanation.

Required JSON structure:
{
  "is_civic_issue": <boolean>,
  "category": <one of the category slugs below>,
  "subcategory": <subcategory slug string>,
  "title": <short title, max 80 characters>,
  "description": <clear factual description of the visible issue, max 300 characters>,
  "severity": <"Low" | "Medium" | "High" | "Critical">,
  "confidence": <float 0.0 to 1.0>,
  "suggested_department": <responsible municipal department name>,
  "recommended_action": <brief recommended action, max 150 characters>,
  "citizen_confirmation_required": <boolean>
}

Severity guidelines:
- Low: Minor issue, limited impact
- Medium: Affects a small area or limited number of people
- High: Affects public movement, sanitation, or essential services
- Critical: Immediate danger to public safety

Valid category slugs:
${categoryList}

Rules:
1. Only classify issues that are genuinely visible in the image.
2. Do not invent details not visible in the image.
3. If the image is unclear or does not show a civic issue, set "is_civic_issue" to false and "category" to "other".
4. Set "citizen_confirmation_required" to true when confidence is below 0.75 or the category is ambiguous.
5. Keep all text fields factual and concise.
6. The subcategory must be a valid slug — use underscores, no spaces.`;
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateAndSanitise(raw: unknown): GeminiAnalysisResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("AI response is not an object");
  }

  const r = raw as Record<string, unknown>;

  const is_civic_issue = Boolean(r.is_civic_issue);

  // Category — must be one of our valid slugs
  let category = typeof r.category === "string" ? r.category.toLowerCase().trim() : "other";
  if (!VALID_CATEGORIES.has(category)) category = "other";

  // Subcategory — must exist in the category's list, or fall back
  let subcategory = typeof r.subcategory === "string" ? r.subcategory.toLowerCase().trim() : "";
  const validSubs = SUBCATEGORY_MAP[category] ?? [];
  if (!validSubs.includes(subcategory)) {
    subcategory = validSubs[0] ?? "other";
  }

  // Title — string, max 80 chars
  const title = typeof r.title === "string"
    ? r.title.slice(0, 80).trim()
    : "Civic issue detected";

  // Description — string, max 300 chars
  const description = typeof r.description === "string"
    ? r.description.slice(0, 300).trim()
    : "";

  // Severity
  let severity = typeof r.severity === "string" ? r.severity.trim() : "Medium";
  if (!VALID_SEVERITIES.has(severity)) severity = "Medium";

  // Confidence — clamp to [0, 1]
  let confidence = typeof r.confidence === "number" ? r.confidence : 0.5;
  if (confidence < 0) confidence = 0;
  if (confidence > 1) confidence = 1;

  // Department
  const suggested_department = typeof r.suggested_department === "string"
    ? r.suggested_department.slice(0, 100).trim()
    : "Municipal Corporation";

  // Recommended action
  const recommended_action = typeof r.recommended_action === "string"
    ? r.recommended_action.slice(0, 150).trim()
    : "";

  // Confirmation required
  const citizen_confirmation_required = confidence < 0.75
    ? true
    : Boolean(r.citizen_confirmation_required);

  return {
    is_civic_issue,
    category,
    subcategory,
    title,
    description,
    severity: severity as GeminiAnalysisResult["severity"],
    confidence,
    suggested_department,
    recommended_action,
    citizen_confirmation_required,
  };
}

// ─── Gemini API call ──────────────────────────────────────────────────────────

const MAX_GEMINI_ATTEMPTS = 3;
const GEMINI_RETRY_BASE_DELAY_MS = 250;
const RETRYABLE_GEMINI_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

async function fetchGeminiWithRetries(url: string, requestInit: RequestInit): Promise<Response> {
  let attempt = 1;

  while (true) {
    const response = await fetch(url, requestInit);
    if (response.ok) return response;

    const retrying = RETRYABLE_GEMINI_STATUS_CODES.has(response.status)
      && attempt < MAX_GEMINI_ATTEMPTS;
    console.error(
      `Gemini API error ${response.status} on attempt ${attempt}/${MAX_GEMINI_ATTEMPTS}${retrying ? "; retrying" : ""}`,
    );
    await response.body?.cancel();

    if (!retrying) {
      if (response.status === 429) {
        throw new Error("RATE_LIMITED");
      }
      if (response.status === 400) {
        throw new Error("INVALID_IMAGE");
      }
      throw new Error(`GEMINI_ERROR_${response.status}`);
    }

    await new Promise((resolve) => {
      setTimeout(resolve, GEMINI_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
    });
    attempt += 1;
  }
}

async function callGemini(
  base64Image: string,
  mimeType: string,
  apiKey: string,
): Promise<GeminiAnalysisResult> {
  const MODEL = "gemini-3.6-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;

  const body = {
    contents: [
      {
        parts: [
          { text: buildPrompt() },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Image,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      topK: 1,
      topP: 1,
      maxOutputTokens: 1024,
    },
  };

  const response = await fetchGeminiWithRetries(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await response.json() as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("EMPTY_RESPONSE");
  }

  // Strip possible markdown code fences
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error("Failed to parse Gemini JSON:", cleaned.slice(0, 200));
    throw new Error("INVALID_JSON");
  }

  return validateAndSanitise(parsed);
}

// ─── Main handler ─────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
      },
    });
  }

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  try {
    // ── 1. Verify authentication ────────────────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Unauthorised", code: "UNAUTHENTICATED" }),
        { status: 401, headers: corsHeaders },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorised", code: "UNAUTHENTICATED" }),
        { status: 401, headers: corsHeaders },
      );
    }

    // ── 2. Read Gemini API key ──────────────────────────────────────────────
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      console.error("GEMINI_API_KEY secret is not configured");
      return new Response(
        JSON.stringify({
          error: "AI analysis is not configured on this server.",
          code: "CONFIG_ERROR",
        }),
        { status: 503, headers: corsHeaders },
      );
    }

    // ── 3. Parse request body ───────────────────────────────────────────────
    let body: { image_base64?: string; mime_type?: string };
    try {
      body = await req.json() as { image_base64?: string; mime_type?: string };
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid request body.", code: "BAD_REQUEST" }),
        { status: 400, headers: corsHeaders },
      );
    }

    const { image_base64, mime_type } = body;

    if (!image_base64 || typeof image_base64 !== "string") {
      return new Response(
        JSON.stringify({ error: "image_base64 is required.", code: "BAD_REQUEST" }),
        { status: 400, headers: corsHeaders },
      );
    }

    // Basic size guard: base64 of 10MB image ≈ 13.3MB string
    if (image_base64.length > 14_000_000) {
      return new Response(
        JSON.stringify({ error: "Image is too large.", code: "IMAGE_TOO_LARGE" }),
        { status: 400, headers: corsHeaders },
      );
    }

    const resolvedMimeType = (typeof mime_type === "string" && mime_type.startsWith("image/"))
      ? mime_type
      : "image/jpeg";

    // ── 4. Call Gemini ──────────────────────────────────────────────────────
    const result = await callGemini(image_base64, resolvedMimeType, apiKey);

    return new Response(JSON.stringify({ ok: true, analysis: result }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "UNKNOWN";

    // Map internal error codes to user-friendly responses
    if (message === "RATE_LIMITED") {
      return new Response(
        JSON.stringify({
          error: "The AI service is temporarily busy. Please try again in a moment.",
          code: "RATE_LIMITED",
        }),
        { status: 429, headers: corsHeaders },
      );
    }

    if (message === "INVALID_IMAGE") {
      return new Response(
        JSON.stringify({
          error: "The image could not be processed. Please try a different photograph.",
          code: "INVALID_IMAGE",
        }),
        { status: 422, headers: corsHeaders },
      );
    }

    // All other errors — log server-side, return generic message to client
    console.error("analyze-civic-issue unhandled error:", message);
    return new Response(
      JSON.stringify({
        error: "AI analysis is temporarily unavailable.",
        code: "AI_UNAVAILABLE",
      }),
      { status: 503, headers: corsHeaders },
    );
  }
});
