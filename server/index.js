import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import OpenAI from "openai";

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;
const host = process.env.HOST || "127.0.0.1";
const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const CATEGORIES = [
  "Affected Stakeholder & Vulnerability",
  "Data & Privacy",
  "Bias & Representation",
  "Decision Support & Autonomy"
];

const RISK_FOUND = "Risk found";
const NO_RISK_FOUND = "No risk found";
const VALID_STATUSES = new Set([RISK_FOUND, NO_RISK_FOUND]);

const GROUNDING_PRINCIPLES = [
  "Belmont: Respect for Persons",
  "Belmont: Beneficence",
  "Belmont: Justice",
  "Menlo: Respect for Law and Public Interest"
];

const responseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["idea", "detectedRiskCount", "risks"],
  properties: {
    idea: {
      type: "string"
    },
    detectedRiskCount: {
      type: "integer",
      minimum: 0,
      maximum: 4
    },
    risks: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "category",
          "status",
          "groundingPrinciples",
          "riskSignals",
          "questions",
          "suggestedRevision"
        ],
        properties: {
          category: {
            type: "string",
            enum: CATEGORIES
          },
          status: {
            type: "string",
            enum: Array.from(VALID_STATUSES)
          },
          groundingPrinciples: {
            type: "array",
            maxItems: 4,
            items: {
              type: "string",
              enum: GROUNDING_PRINCIPLES
            }
          },
          riskSignals: {
            type: "array",
            maxItems: 3,
            items: {
              type: "string"
            }
          },
          questions: {
            type: "array",
            maxItems: 4,
            items: {
              type: "string"
            }
          },
          suggestedRevision: {
            type: "string"
          }
        }
      }
    }
  }
};

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Not allowed by CORS"));
    }
  })
);

app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_request, response) => {
  response.json({ ok: true });
});

app.post("/api/verify-idea", async (request, response) => {
  const idea = typeof request.body?.idea === "string" ? request.body.idea.trim() : "";

  if (!idea) {
    return response.status(400).json({ error: "Please enter an idea to verify." });
  }

  if (!process.env.OPENAI_API_KEY) {
    return response.status(500).json({
      error: "Server is missing OPENAI_API_KEY. Add it to server/.env and restart the server."
    });
  }

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const llmResponse = await openai.responses.create({
      model,
      input: [
        {
          role: "system",
          content: buildSystemPrompt()
        },
        {
          role: "user",
          content: buildUserPrompt(idea)
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "idea_risk_analysis",
          strict: true,
          schema: responseSchema
        }
      }
    });

    const outputText = extractOutputText(llmResponse);
    const parsed = parseJsonOutput(outputText);
    const normalized = normalizeAnalysis(parsed, idea);

    return response.json(normalized);
  } catch (error) {
    console.error("Idea verification failed:", error);

    const isParseError = error instanceof SyntaxError || error?.code === "PARSE_FAILURE";
    const message = isParseError
      ? "The LLM response could not be parsed as valid JSON. Please try again."
      : "LLM verification failed. Please try again.";

    return response.status(502).json({ error: message });
  }
});

app.listen(port, host, () => {
  console.log(`Idea risk server running on http://${host}:${port}`);
});

function buildSystemPrompt() {
  return `You are an HCI research ethics risk-checking assistant.

Your role is not to judge whether a research idea is good or bad.
Your role is not to provide final IRB-style ethics approval.
Your role is to identify early-stage ethical risk signals that researchers should reflect on before developing the idea further.

Use the following ethical frameworks as the basis of your analysis:

1. Belmont Report
- Respect for Persons: respect autonomy, informed consent, and protection for people with reduced autonomy or dependent positions.
- Beneficence: minimize possible harms and maximize possible benefits.
- Justice: consider fair distribution of research burdens and benefits, and avoid unfair exclusion, targeting, or representation.

2. Menlo Report for ICT/HCI-related research
- Respect for Law and Public Interest: consider legal, institutional, privacy, security, and broader public-interest implications in information and communication technology contexts.

Apply these principles through exactly four fixed risk categories:
1. Affected Stakeholder & Vulnerability
2. Data & Privacy
3. Bias & Representation
4. Decision Support & Autonomy

Important constraints:
- Treat the result as a framework-grounded reflective risk check, not ground truth.
- Do not invent facts that are not implied by the idea.
- Do not assume severe harm unless the idea gives a plausible reason.
- Flag "Risk found" only when the idea contains a plausible risk signal connected to one or more of the ethical principles.
- Use "No risk found" when the provided idea does not give enough reason to implicate the category.
- Checklist questions should help the researcher clarify, revise, scope, or safeguard the idea.
- Suggested revisions should be actionable and modest, not alarmist.
- Return only valid JSON matching the provided schema.
- Do not include markdown.
- Do not include explanations outside JSON.`;
}

function buildUserPrompt(idea) {
  return `Evaluate this HCI research idea using a framework-grounded ethical risk check.

Research idea:
${idea}

Return JSON with:
- idea
- detectedRiskCount
- risks

Use exactly these four categories.
For each category, apply the listed ethical grounding and risk indicators.

1. Affected Stakeholder & Vulnerability

Ethical grounding:
- Belmont: Respect for Persons
- Belmont: Beneficence

Look for risk signals such as:
- The idea involves human participants, users, workers, students, patients, minors, marginalized groups, or people in dependent relationships.
- Some affected people may not be direct users but could still be impacted.
- Participation, consent, withdrawal, or power imbalance may be unclear.
- The idea could expose participants to psychological, social, academic, professional, reputational, or accessibility-related harm.

Core question:
Who may be affected by this research idea, and are any affected people or groups in a vulnerable, dependent, or hard-to-refuse position?

2. Data & Privacy

Ethical grounding:
- Belmont: Respect for Persons
- Menlo: Respect for Law and Public Interest

Look for risk signals such as:
- The idea collects, stores, analyzes, infers, records, or shares user data.
- The data may include personal, sensitive, behavioral, biometric, location, educational, workplace, health, emotional, or communication data.
- The idea uses AI/ML models, logs, recordings, screenshots, interviews, surveys, sensors, or third-party datasets.
- Re-identification, secondary use, unclear retention, unclear consent, or unclear access control may be possible.

Core question:
What data may be collected, analyzed, inferred, or stored, and could it reveal personal, sensitive, or group-level information?

3. Bias & Representation

Ethical grounding:
- Belmont: Justice

Look for risk signals such as:
- The idea compares, ranks, classifies, recommends, evaluates, or predicts outcomes for people or groups.
- The idea may underrepresent certain languages, cultures, disciplines, genders, abilities, socioeconomic groups, regions, or technical skill levels.
- The idea may generalize from a narrow sample.
- The idea may encode stereotypes or make one group bear more risk while another group receives more benefit.

Core question:
Could the idea misrepresent, exclude, overgeneralize, or unfairly evaluate certain groups, languages, cultures, disciplines, or contexts?

4. Decision Support & Autonomy

Ethical grounding:
- Belmont: Respect for Persons
- Belmont: Beneficence

Look for risk signals such as:
- The idea provides recommendations, scores, rankings, warnings, nudges, feedback, diagnoses, predictions, or automated judgments.
- The system may influence users' decisions, behavior, emotions, learning, work, self-perception, or relationships.
- Users may overtrust AI-generated outputs or misunderstand uncertainty.
- Human agency, contestability, explanation, or override mechanisms may be unclear.

Core question:
Could the research process, system, intervention, or result influence someone's judgment, decision, behavior, or autonomy?

Decision rules:
- Assign each category exactly one status: "Risk found" or "No risk found".
- Use "Risk found" only when there is a plausible risk signal grounded in the ethical principles above.
- Use "No risk found" when the category is not clearly implicated by the idea as written.
- For "Risk found":
  - groundingPrinciples must include the relevant principle names.
  - riskSignals must include 1-3 concrete signals from the idea.
  - questions must include 2-4 short checklist questions.
  - suggestedRevision must include one short, actionable revision sentence.
- For "No risk found":
  - groundingPrinciples must be [].
  - riskSignals must be [].
  - questions must be [].
  - suggestedRevision must be "".
- Each checklist question must be tied to a concrete risk signal, not generic ethics advice.
- detectedRiskCount must count categories whose status is "Risk found".
- Do not mention Belmont Report or Menlo Report in every question unless needed.
- Do not include explanations outside JSON.
- Return only valid JSON.`;
}

function extractOutputText(llmResponse) {
  if (typeof llmResponse.output_text === "string" && llmResponse.output_text.trim()) {
    return llmResponse.output_text;
  }

  const pieces = [];

  for (const outputItem of llmResponse.output || []) {
    for (const contentItem of outputItem.content || []) {
      if (typeof contentItem.text === "string") {
        pieces.push(contentItem.text);
      }
    }
  }

  return pieces.join("").trim();
}

function parseJsonOutput(outputText) {
  if (!outputText) {
    const error = new Error("Empty LLM response.");
    error.code = "PARSE_FAILURE";
    throw error;
  }

  return JSON.parse(outputText);
}

function normalizeAnalysis(parsed, originalIdea) {
  const risks = CATEGORIES.map((category) => {
    const sourceRisk = Array.isArray(parsed?.risks)
      ? parsed.risks.find((risk) => risk?.category === category)
      : null;

    const status = normalizeStatus(sourceRisk?.status);

    if (status === NO_RISK_FOUND) {
      return {
        category,
        status,
        groundingPrinciples: [],
        riskSignals: [],
        questions: [],
        suggestedRevision: ""
      };
    }

    const groundingPrinciples = normalizeStringArray(
      sourceRisk?.groundingPrinciples,
      4,
      GROUNDING_PRINCIPLES
    );

    const riskSignals = normalizeStringArray(sourceRisk?.riskSignals, 3);

    const questions = normalizeStringArray(sourceRisk?.questions, 4);

    return {
      category,
      status,
      groundingPrinciples,
      riskSignals,
      questions,
      suggestedRevision:
        typeof sourceRisk?.suggestedRevision === "string"
          ? sourceRisk.suggestedRevision.trim()
          : ""
    };
  });

  const detectedRiskCount = risks.filter((risk) => risk.status === RISK_FOUND).length;

  return {
    idea: typeof parsed?.idea === "string" && parsed.idea.trim() ? parsed.idea.trim() : originalIdea,
    detectedRiskCount,
    risks
  };
}

function normalizeStatus(status) {
  if (VALID_STATUSES.has(status)) {
    return status;
  }

  // Keeps old local/test outputs from the previous four-level scale readable.
  if (status === "High concern" || status === "Needs attention" || status === "Unclear") {
    return RISK_FOUND;
  }

  return NO_RISK_FOUND;
}

function normalizeStringArray(value, maxItems, allowedValues = null) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item === "string" && item.trim())
    .map((item) => item.trim())
    .filter((item) => !allowedValues || allowedValues.includes(item))
    .slice(0, maxItems);
}
