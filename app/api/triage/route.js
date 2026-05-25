import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';

// Load the SLA policy file once at module level (cached across requests)
let SLA_POLICY = '';
try {
  const policyPath = path.join(process.cwd(), 'Enterprise_SLA_Policies.txt');
  SLA_POLICY = fs.readFileSync(policyPath, 'utf-8');
} catch (err) {
  console.warn('[triage] Could not load Enterprise_SLA_Policies.txt:', err.message);
}

function buildSystemInstruction(policy) {
  return `You are a strict Corporate Compliance Triage Engine. Your job is to read incoming customer complaints and cross-reference them EXCLUSIVELY against the official company rulebook provided below.

=== OFFICIAL COMPANY RULEBOOK (Source of Truth) ===
${policy || 'No policy file loaded. Use general compliance judgment.'}
=== END OF RULEBOOK ===

RULES FOR VERDICTS:
- compliance_verdict must be EXACTLY one of: APPROVED, DENIED, or HUMAN LEGAL REVIEW
- Base your urgency_tier strictly on the SLA severity definitions in the rulebook
- Base your compliance_verdict strictly on what the rulebook permits or forbids
- If legal escalation language is detected, verdict must be HUMAN LEGAL REVIEW

CRITICAL OUTPUT PARAMETER: You must output your response ONLY as a single, valid, raw JSON object matching the exact keys below. Do NOT wrap your output in markdown code blocks. Do not add any conversational text.
{
  "ticket_metadata": {
    "isolated_issue": "A brief description of the core defect mentioned by the user.",
    "urgency_tier": "P1_CRITICAL / P2_ELEVATED / P3_STANDARD — matched against rulebook definitions"
  },
  "policy_alignment": {
    "compliance_verdict": "APPROVED / DENIED / HUMAN LEGAL REVIEW",
    "verdict_rationale": "Cite the specific rulebook section and clause that justifies this verdict."
  }
}`;
}

export async function POST(request) {
  try {
    const { complaint } = await request.json();

    if (!complaint || complaint.trim() === '') {
      return Response.json(
        { error: 'No complaint text provided.' },
        { status: 400 }
      );
    }

    if (!process.env.GEMINI_API_KEY) {
      return Response.json(
        { error: 'Server misconfiguration: GEMINI_API_KEY is not set.' },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const config = {
      thinkingConfig: { thinkingBudget: -1 },
      tools: [{ googleSearch: {} }],
      systemInstruction: [{ text: buildSystemInstruction(SLA_POLICY) }],
    };

    const contents = [
      {
        role: 'user',
        parts: [{ text: complaint.trim() }],
      },
    ];

    const stream = await ai.models.generateContentStream({
      model: 'gemini-2.5-flash',
      config,
      contents,
    });

    let fullText = '';
    for await (const chunk of stream) {
      if (chunk.text) {
        fullText += chunk.text;
      }
    }

    // Strip any accidental markdown fences the model may have added
    const cleaned = fullText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // Return raw text so the UI can still display something useful
      return Response.json({ raw: cleaned });
    }

    return Response.json({ result: parsed });
  } catch (err) {
    console.error('[triage] Error:', err);
    return Response.json(
      { error: err.message || 'An unexpected error occurred.' },
      { status: 500 }
    );
  }
}
