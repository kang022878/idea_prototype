import { useMemo, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";
const STORAGE_KEY = "idea-risk-history";

const SAMPLE_RISKS = [
  {
    category: "Affected Stakeholder & Vulnerability",
    status: "Risk found",
    questions: [
      "Is participation voluntary?",
      "Can students refuse without penalty?",
      "Is participation separated from grades?"
    ],
    suggestedRevision: "Clarify voluntary participation and separation from grades."
  },
  {
    category: "Data & Privacy",
    status: "Risk found",
    questions: [
      "What exact data will be collected?",
      "Will user inputs be stored?",
      "Will the data be anonymized?"
    ],
    suggestedRevision: "Use anonymized, voluntary data only."
  },
  {
    category: "Bias & Representation",
    status: "Risk found",
    questions: [
      "Whose definition of quality is used?",
      "Does the evaluation favor English-language norms?",
      "Are different disciplines represented?"
    ],
    suggestedRevision: "Use field-sensitive and explainable evaluation criteria."
  },
  {
    category: "Decision Support & Autonomy",
    status: "No risk found",
    questions: [],
    suggestedRevision: ""
  }
];

const DEFAULT_HISTORY = [
  {
    id: "sample-1",
    title: "Adaptive UI Complexity Reduction for Cognitive Load Management",
    date: "April, 15th",
    statusText: "3 times developed",
    result: null
  },
  {
    id: "sample-2",
    title: "Emotion-Aware Dynamic UI Using Multimodal Signals",
    date: "May, 15th",
    statusText: "2 times developed",
    result: null
  },
  {
    id: "sample-3",
    title: "Context-Aware Dynamic UI for Mobile Environments",
    date: "April, 18th",
    statusText: "Initial Idea",
    result: null
  },
  {
    id: "sample-4",
    title: "AI-Generated Interfaces: Dynamic UI via GenerativeModels",
    date: "April, 15th",
    statusText: "3 times developed",
    result: null
  }
];

function App() {
  const [savedIdeas, setSavedIdeas] = useState(loadSavedIdeas);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [ideaInput, setIdeaInput] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const historyItems = useMemo(() => [...savedIdeas, ...DEFAULT_HISTORY], [savedIdeas]);

  async function handleVerify(event) {
    event.preventDefault();
    const idea = ideaInput.trim();

    if (!idea) {
      setErrorMessage("Please enter an idea to verify.");
      return;
    }

    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/verify-idea`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ idea })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Verification failed.");
      }

      const newItem = {
        id: crypto.randomUUID(),
        title: makeIdeaTitle(data.idea || idea),
        date: formatDisplayDate(new Date()),
        statusText: "Initial Idea",
        result: data
      };

      const nextIdeas = [newItem, ...savedIdeas];
      setSavedIdeas(nextIdeas);
      saveIdeas(nextIdeas);
      setSelectedItem(newItem);
      setIdeaInput("");
      setIsModalOpen(false);
    } catch (error) {
      setErrorMessage(error.message || "Verification failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function openModal() {
    setErrorMessage("");
    setIsModalOpen(true);
  }

  function closeModal() {
    if (isLoading) return;
    setErrorMessage("");
    setIsModalOpen(false);
  }

  function openHistoryItem(item) {
    const result = item.result || {
      idea:
        "A study on a system that uses LLMs to automatically evaluate university students' research ideas",
      detectedRiskCount: 3,
      risks: SAMPLE_RISKS
    };

    setSelectedItem({
      ...item,
      result,
      title: makeIdeaTitle(result.idea || item.title)
    });
  }

  return (
    <div className="app">
      <Header />

      {selectedItem ? (
        <DetailPage item={selectedItem} onBack={() => setSelectedItem(null)} />
      ) : (
        <ListPage items={historyItems} onAdd={openModal} onOpenItem={openHistoryItem} />
      )}

      {isModalOpen && (
        <IdeaModal
          value={ideaInput}
          onChange={setIdeaInput}
          onSubmit={handleVerify}
          onClose={closeModal}
          isLoading={isLoading}
          errorMessage={errorMessage}
        />
      )}
    </div>
  );
}

function Header() {
  return (
    <header className="app-header">
      <HomeIcon />
      <h1>
        <span>Project Title</span>
        <strong>- Ideation</strong>
      </h1>
    </header>
  );
}

function ListPage({ items, onAdd, onOpenItem }) {
  return (
    <main className="page-shell list-shell">
      <div className="table-title">Idea Name</div>

      <section className="idea-list" aria-label="Verified ideas">
        {items.map((item) => (
          <button
            key={item.id}
            className="idea-row"
            type="button"
            onClick={() => onOpenItem(item)}
          >
            <DocumentCheckIcon />
            <span className="idea-title">{item.title}</span>
            <span className="idea-meta">
              <span>{item.date}</span>
              <span>{item.statusText}</span>
            </span>
          </button>
        ))}
      </section>

      <button className="add-button" type="button" onClick={onAdd} aria-label="Add idea">
        <PlusIcon />
      </button>
    </main>
  );
}

function IdeaModal({ value, onChange, onSubmit, onClose, isLoading, errorMessage }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <form className="idea-modal" onSubmit={onSubmit}>
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close">
          <XIcon />
        </button>

        <label htmlFor="idea-input">Enter an idea to verify.</label>
        <textarea
          id="idea-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter here"
          autoFocus
        />

        {errorMessage && <p className="modal-error">{errorMessage}</p>}

        <button className="verify-button" type="submit" disabled={isLoading}>
          {isLoading ? "Verifying..." : "Verify"}
        </button>
      </form>
    </div>
  );
}

function DetailPage({ item, onBack }) {
  const result = item.result;
  const risks = (Array.isArray(result?.risks) ? result.risks : SAMPLE_RISKS).map(normalizeRiskForUi);
  const detectedRiskCount =
    typeof result?.detectedRiskCount === "number"
      ? result.detectedRiskCount
      : typeof result?.criticalIssueCount === "number"
        ? result.criticalIssueCount
        : risks.filter((risk) => risk.status === "Risk found").length;

  return (
    <main className="detail-page">
      <button className="back-button" type="button" onClick={onBack} aria-label="Back">
        <ArrowLeftIcon />
      </button>

      <section className="detail-content">
        <div className="history-label">&lt;&lt; history</div>
        <h2 className="detail-title">{makeIdeaTitle(result?.idea || item.title, 120)}</h2>

        <div className="risk-heading">
          <WarningIcon />
          <h3>Detected Risks</h3>
          <span className="issue-badge">
            {detectedRiskCount} risk{detectedRiskCount === 1 ? "" : "s"} found
          </span>
        </div>

        <div className="risk-grid">
          {risks.map((risk) => (
            <RiskCard key={risk.category} risk={risk} />
          ))}
        </div>
      </section>
    </main>
  );
}

function RiskCard({ risk }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasRisk = risk.status === "Risk found";
  const questions = Array.isArray(risk.questions) ? risk.questions.slice(0, 4) : [];
  const cardBodyId = `risk-card-${slugify(risk.category)}`;

  return (
    <article className={`risk-card ${hasRisk ? "has-risk" : "no-risk"} ${isExpanded ? "expanded" : ""}`}>
      <div className="card-topline">
        <h4>{risk.category}</h4>
        <span className={`status-chip ${hasRisk ? "risk-found" : "no-risk-found"}`}>
          {hasRisk ? "Risk found" : "No risk found"}
        </span>
      </div>

      {hasRisk ? (
        <>
          {risk.suggestedRevision && (
            <div className="revision-cue">
              <span>Revision cue</span>
              <p>{risk.suggestedRevision}</p>
            </div>
          )}
          <button
            className="expand-card-button"
            type="button"
            aria-expanded={isExpanded}
            aria-controls={cardBodyId}
            onClick={() => setIsExpanded((current) => !current)}
          >
            <span>{isExpanded ? "Hide checklist" : "Show checklist"}</span>
            <ChevronIcon isExpanded={isExpanded} />
          </button>
          {isExpanded && (
            <div className="checklist-block" id={cardBodyId}>
              <div className="checklist-label">Review checklist</div>
              <ul className="checklist">
                {questions.map((question) => (
                  <li key={question}>
                    <span className="check-bullet" aria-hidden="true">✓</span>
                    <span>{question}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <div className="empty-checklist">
          <span aria-hidden="true">✓</span>
          <p>No checklist items triggered.</p>
        </div>
      )}
    </article>
  );
}

function normalizeRiskForUi(risk) {
  const oldRiskStatuses = new Set(["High concern", "Needs attention", "Unclear"]);
  const hasRisk = risk?.status === "Risk found" || oldRiskStatuses.has(risk?.status);

  return {
    category: risk?.category || "Unknown category",
    status: hasRisk ? "Risk found" : "No risk found",
    questions: Array.isArray(risk?.questions) ? risk.questions : [],
    suggestedRevision: typeof risk?.suggestedRevision === "string" ? risk.suggestedRevision : ""
  };
}

function loadSavedIdeas() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveIdeas(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function makeIdeaTitle(text, maxLength = 92) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "Untitled idea";
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3).trim()}...`;
}

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatDisplayDate(date) {
  const month = date.toLocaleString("en-US", { month: "long" });
  const day = date.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
        ? "nd"
        : day % 10 === 3 && day !== 13
          ? "rd"
          : "th";

  return `${month}, ${day}${suffix}`;
}

function HomeIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V21h5v-6h3v6h5V9.5" />
    </svg>
  );
}

function DocumentCheckIcon() {
  return (
    <svg className="row-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3.5h7l3 3v12A2.5 2.5 0 0 1 14.5 21h-7A2.5 2.5 0 0 1 5 18.5v-13A2 2 0 0 1 7 3.5Z" />
      <path d="m9 15 2 2 4-5" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="button-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg className="modal-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 5l14 14" />
      <path d="M19 5 5 19" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg className="back-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg className="warning-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.3 3.6 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.6a2 2 0 0 0-3.4 0Z" />
      <path d="M12 8v5" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function ChevronIcon({ isExpanded }) {
  return (
    <svg className={`chevron-icon ${isExpanded ? "expanded" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export default App;
