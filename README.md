# Idea Risk Checking Prototype

Minimal full-stack prototype for an HCI ideation risk-check workflow.

## Structure

```text
.
├── client/   # React + Vite frontend
└── server/   # Node.js + Express backend
```

## Setup

Install dependencies from the project root:

```bash
npm install
```

Create the backend environment file:

```bash
cp server/.env.example server/.env
```

Edit `server/.env` and set:

```bash
OPENAI_API_KEY=your_api_key_here
```

Optional:

```bash
OPENAI_MODEL=gpt-5.4-mini
PORT=3001
HOST=127.0.0.1
CLIENT_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
```

## Run Locally

Run both frontend and backend:

```bash
npm run dev
```

The app will be available at:

```text
http://localhost:5173
```

If your browser prefers an explicit loopback address, use:

```text
http://127.0.0.1:5173
```

The backend API runs at:

```text
http://localhost:3001
```

## API

`POST /api/verify-idea`

Request:

```json
{
  "idea": "A study on a system that uses LLMs to evaluate student research ideas"
}
```

Response:

```json
{
  "idea": "...",
  "detectedRiskCount": 3,
  "risks": [
    {
      "category": "Affected Stakeholder & Vulnerability",
      "status": "Risk found",
      "questions": [
        "Is participation voluntary?"
      ],
      "suggestedRevision": "Clarify voluntary participation and safeguards."
    }
  ]
}
```

## Notes

- Saved verified ideas are stored in `localStorage`.
- No database is required.
- Results are reflective risk checks, not ground truth judgments.
