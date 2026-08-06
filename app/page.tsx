"use client";

import { useMemo, useState } from "react";

type Question = {
  id: string;
  number: string;
  prompt: string;
  left: string;
  right: string;
  shortLeft: string;
  shortRight: string;
};

const QUESTIONS: Question[] = [
  {
    id: "decisions",
    number: "01",
    prompt: "A good group decision should prioritize…",
    left: "Broad agreement",
    right: "A clear decider",
    shortLeft: "Consensus",
    shortRight: "Decider",
  },
  {
    id: "planning",
    number: "02",
    prompt: "When starting something uncertain, it is better to…",
    left: "Plan the route",
    right: "Learn by moving",
    shortLeft: "Plan",
    shortRight: "Explore",
  },
  {
    id: "rules",
    number: "03",
    prompt: "Rules work best when they are…",
    left: "Consistent for everyone",
    right: "Adapted to context",
    shortLeft: "Consistent",
    shortRight: "Contextual",
  },
  {
    id: "work",
    number: "04",
    prompt: "Your best focused work happens with…",
    left: "Shared momentum",
    right: "Protected solitude",
    shortLeft: "Together",
    shortRight: "Solo",
  },
  {
    id: "change",
    number: "05",
    prompt: "Lasting change is more often created through…",
    left: "Steady refinement",
    right: "Decisive breaks",
    shortLeft: "Refine",
    shortRight: "Reinvent",
  },
  {
    id: "ideas",
    number: "06",
    prompt: "A promising idea should first be tested for…",
    left: "Practical usefulness",
    right: "Original ambition",
    shortLeft: "Useful",
    shortRight: "Original",
  },
];

const VALUE_LABELS = [
  "Strongly A",
  "Mostly A",
  "Slightly A",
  "Neutral",
  "Slightly B",
  "Mostly B",
  "Strongly B",
];

function makeShareText(answers: Record<string, number>) {
  const rows = QUESTIONS.map((question) => {
    const value = answers[question.id] ?? 4;
    const filled = Math.max(1, Math.min(5, Math.round(((value - 1) / 6) * 4) + 1));
    return `${question.shortLeft.padEnd(10, " ")} ${"◼️".repeat(filled)}${"◻️".repeat(5 - filled)} ${question.shortRight}`;
  });

  return [
    "BETWEEN / My spectrum profile",
    ...rows,
    "",
    "◼️ leans left  ·  ◻️ leans right",
    "Five bands show direction, not individual answers.",
  ].join("\n");
}

export default function Home() {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [view, setView] = useState<"quiz" | "results">("quiz");
  const [copied, setCopied] = useState(false);
  const answeredCount = Object.keys(answers).length;
  const complete = answeredCount === QUESTIONS.length;
  const shareText = useMemo(() => makeShareText(answers), [answers]);

  const updateAnswer = (id: string, value: number) => {
    setAnswers((current) => ({ ...current, [id]: value }));
    setCopied(false);
  };

  const copyResults = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      const area = document.querySelector<HTMLTextAreaElement>("#share-preview");
      area?.select();
      document.execCommand("copy");
      setCopied(true);
    }
  };

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Between, home">
          <span className="brand-mark" aria-hidden="true">B</span>
          <span>BETWEEN</span>
        </a>
        <div className="header-meta">
          <span>{view === "quiz" ? "6 questions" : "Your profile"}</span>
          <span className="hairline" aria-hidden="true" />
          <span>No account</span>
        </div>
      </header>

      {view === "quiz" ? (
        <>
          <section className="intro" id="top">
            <p className="eyebrow">A SMALL EXERCISE IN NUANCE</p>
            <h1>Where do you fall<br />between two ideas?</h1>
            <div className="intro-copy">
              <p>
                Choose the position that feels closest—not a mathematically precise point.
                Seven clear options make differences legible, comparable, and easy to revisit.
              </p>
              <p className="quiet">
                Discrete choices avoid the false precision of sliders while preserving useful nuance.
              </p>
            </div>
          </section>

          <form className="quiz" onSubmit={(event) => { event.preventDefault(); if (complete) setView("results"); }}>
            {QUESTIONS.map((question) => {
              const selected = answers[question.id];
              return (
                <fieldset className={`question ${selected ? "answered" : ""}`} key={question.id}>
                  <legend>
                    <span className="question-number">{question.number}</span>
                    <span>{question.prompt}</span>
                  </legend>
                  <div className="scale-wrap">
                    <div className="scale-labels" aria-hidden="true">
                      <span>{question.left}</span>
                      <span>Neutral</span>
                      <span>{question.right}</span>
                    </div>
                    <div className="scale" role="radiogroup" aria-label={`${question.left} to ${question.right}`}>
                      {VALUE_LABELS.map((label, index) => {
                        const value = index + 1;
                        return (
                          <label className="choice" key={value}>
                            <input
                              type="radio"
                              name={question.id}
                              value={value}
                              checked={selected === value}
                              onChange={() => updateAnswer(question.id, value)}
                              aria-label={`${label}: ${index < 3 ? question.left : index > 3 ? question.right : "Neutral"}`}
                            />
                            <span aria-hidden="true">{value}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="mobile-anchors" aria-hidden="true">
                      <span>A</span><span>Neutral</span><span>B</span>
                    </div>
                  </div>
                </fieldset>
              );
            })}

            <div className="submit-row">
              <div>
                <p className="progress-label">{answeredCount} of {QUESTIONS.length} answered</p>
                <div className="progress-track" aria-hidden="true">
                  <span style={{ width: `${(answeredCount / QUESTIONS.length) * 100}%` }} />
                </div>
              </div>
              <button className="primary" type="submit" disabled={!complete}>
                See my profile <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </>
      ) : (
        <section className="results" id="top">
          <div className="results-heading">
            <p className="eyebrow">YOUR SPECTRUM PROFILE</p>
            <h1>Not a type.<br />A set of tendencies.</h1>
            <p>Each marker shows where your response sits between two useful instincts. There is no ideal shape.</p>
          </div>

          <div className="profile-card" aria-label="Your result profile">
            {QUESTIONS.map((question) => {
              const value = answers[question.id];
              return (
                <div className="profile-row" key={question.id}>
                  <div className="profile-label"><span>{question.shortLeft}</span><span>{question.shortRight}</span></div>
                  <div className="profile-line">
                    <span className="line-center" aria-hidden="true" />
                    <span className="profile-dot" style={{ left: `${((value - 1) / 6) * 100}%` }}>
                      <span className="sr-only">{VALUE_LABELS[value - 1]}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="result-actions">
            <button className="text-button" type="button" onClick={() => setView("quiz")}>← Revise answers</button>
            <p>Your answers stay in this browser tab only.</p>
          </div>

          <div className="share-section">
            <div className="share-copy">
              <p className="eyebrow">SHARE THE SHAPE, NOT THE DETAIL</p>
              <h2>Made to copy.<br />Readable anywhere.</h2>
              <p>The five-band summary keeps the direction of your profile without publishing every exact response.</p>
              <button className="primary copy-button" type="button" onClick={copyResults}>
                {copied ? "Copied" : "Copy results"} <span aria-hidden="true">{copied ? "✓" : "⧉"}</span>
              </button>
              <span className="copy-status" role="status" aria-live="polite">{copied ? "Ready to paste." : ""}</span>
            </div>
            <div className="preview-wrap">
              <div className="preview-bar"><span>LIVE COPY PREVIEW</span><span>PLAIN TEXT</span></div>
              <textarea id="share-preview" readOnly value={shareText} aria-label="Copy results preview" />
            </div>
          </div>
        </section>
      )}

      <footer>
        <span>BETWEEN / A spectrum exercise</span>
        <span>Nuance without false precision.</span>
      </footer>
    </main>
  );
}
