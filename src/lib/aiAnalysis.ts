/**
 * Client-side AI analysis service.
 *
 * Converts a File to base64 and calls the `analyze-civic-issue` Supabase
 * Edge Function. The Gemini API key is NEVER accessed here — it lives
 * exclusively in the Edge Function environment.
 */

import { supabase } from './supabase';

export type AISeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export interface AIAnalysisResult {
  is_civic_issue: boolean;
  category: string;
  subcategory: string;
  title: string;
  description: string;
  severity: AISeverity;
  confidence: number;
  suggested_department: string;
  recommended_action: string;
  citizen_confirmation_required: boolean;
}

export interface AIAnalysisResponse {
  ok: true;
  analysis: AIAnalysisResult;
}

export type AIAnalysisError =
  | 'UNAUTHENTICATED'
  | 'CONFIG_ERROR'
  | 'RATE_LIMITED'
  | 'INVALID_IMAGE'
  | 'IMAGE_TOO_LARGE'
  | 'AI_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export interface AIAnalysisFailure {
  ok: false;
  code: AIAnalysisError;
  message: string;
}

export type AIAnalysisOutcome = AIAnalysisResponse | AIAnalysisFailure;

/** Convert a File to a base64 string (data URI stripped). */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the "data:image/...;base64," prefix
      const base64 = result.split(',')[1];
      if (!base64) {
        reject(new Error('Could not read file'));
      } else {
        resolve(base64);
      }
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

/** User-friendly messages for each error code. */
const ERROR_MESSAGES: Record<AIAnalysisError, string> = {
  UNAUTHENTICATED: 'Please sign in to use AI analysis.',
  CONFIG_ERROR: 'AI analysis is not configured on this server.',
  RATE_LIMITED: 'The AI service is temporarily busy. Please try again in a moment.',
  INVALID_IMAGE: 'The image could not be processed. Please try a different photograph.',
  IMAGE_TOO_LARGE: 'The image is too large. Please use a photo under 10 MB.',
  AI_UNAVAILABLE: 'AI analysis is temporarily unavailable. You can still submit your report manually.',
  NETWORK_ERROR: 'Could not reach the AI service. Please check your connection and try again.',
  UNKNOWN: 'AI analysis failed unexpectedly. You can still submit your report manually.',
};

/**
 * Analyse a civic issue photograph using the Gemini-powered Edge Function.
 *
 * Always returns a typed result — never throws. The caller decides how to
 * handle failures (show a message, fall back to manual entry, etc.).
 */
export async function analysePhoto(file: File): Promise<AIAnalysisOutcome> {
  try {
    // 1. Get current session token
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      return {
        ok: false,
        code: 'UNAUTHENTICATED',
        message: ERROR_MESSAGES.UNAUTHENTICATED,
      };
    }

    // 2. Convert image to base64
    let base64: string;
    try {
      base64 = await fileToBase64(file);
    } catch {
      return {
        ok: false,
        code: 'INVALID_IMAGE',
        message: ERROR_MESSAGES.INVALID_IMAGE,
      };
    }

    // 3. Call the Edge Function
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const functionUrl = `${supabaseUrl}/functions/v1/analyze-civic-issue`;

    let response: Response;
    try {
      response = await fetch(functionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          image_base64: base64,
          mime_type: file.type || 'image/jpeg',
        }),
      });
    } catch {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: ERROR_MESSAGES.NETWORK_ERROR,
      };
    }

    // 4. Parse the response
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return {
        ok: false,
        code: 'AI_UNAVAILABLE',
        message: ERROR_MESSAGES.AI_UNAVAILABLE,
      };
    }

    if (!response.ok) {
      const errData = data as { code?: string; error?: string };
      const code = (errData.code ?? 'UNKNOWN') as AIAnalysisError;
      return {
        ok: false,
        code,
        message: ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN,
      };
    }

    const result = data as AIAnalysisResponse;
    return result;
  } catch {
    return {
      ok: false,
      code: 'UNKNOWN',
      message: ERROR_MESSAGES.UNKNOWN,
    };
  }
}

/** Severity colour tokens for UI rendering. */
export const SEVERITY_COLORS: Record<AISeverity, { bg: string; text: string; border: string }> = {
  Low: { bg: 'rgba(22,132,91,0.10)', text: '#16845B', border: 'rgba(22,132,91,0.3)' },
  Medium: { bg: 'rgba(255,181,71,0.15)', text: '#B66A08', border: 'rgba(255,181,71,0.4)' },
  High: { bg: 'rgba(25,118,210,0.10)', text: '#1565C0', border: 'rgba(25,118,210,0.3)' },
  Critical: { bg: 'rgba(201,67,67,0.12)', text: '#C94343', border: 'rgba(201,67,67,0.35)' },
};
