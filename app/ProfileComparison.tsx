"use client";

import { useEffect, useRef, useState } from "react";

const CODE_PATTERN = /^B7-([1-7]{7})$/i;
const CANVAS_SIZE = 620;
const CENTER = CANVAS_SIZE / 2;
const INNER_RADIUS = 42;
const OUTER_RADIUS = 205;

function point(index: number, radius: number) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / 7;
  return {
    x: CENTER + Math.cos(angle) * radius,
    y: CENTER + Math.sin(angle) * radius,
  };
}

function decodeProfile(code: string) {
  const match = code.trim().match(CODE_PATTERN);
  return match ? [...match[1]].map(Number) : null;
}

function drawPolygon(
  context: CanvasRenderingContext2D,
  values: number[],
  stroke: string,
  fill: string,
) {
  context.beginPath();
  values.forEach((value, index) => {
    const radius = INNER_RADIUS + ((value - 1) / 6) * OUTER_RADIUS;
    const position = point(index, radius);
    if (index === 0) context.moveTo(position.x, position.y);
    else context.lineTo(position.x, position.y);
  });
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  context.strokeStyle = stroke;
  context.lineWidth = 3;
  context.stroke();
}

function similarity(first: number[], second: number[]) {
  let squaredDistance = 0;
  for (let index = 0; index < first.length; index += 1) {
    squaredDistance += (first[index] - second[index]) ** 2;
  }
  const maximumDistance = Math.sqrt(first.length * 36);
  return Math.round((1 - Math.sqrt(squaredDistance) / maximumDistance) * 100);
}

type ProfileComparisonProps = {
  labels: string[];
  values: number[];
  initialCode?: string;
};

export function ProfileComparison({ labels, values, initialCode = "" }: ProfileComparisonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [comparisonInput, setComparisonInput] = useState(initialCode);
  const [comparison, setComparison] = useState<number[] | null>(null);
  const [error, setError] = useState("");
  const [codeCopied, setCodeCopied] = useState(false);
  const profileCode = `B7-${values.join("")}`;
  const similarityScore = comparison ? similarity(values, comparison) : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    context.lineJoin = "round";
    context.font = "600 11px Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (let ring = 1; ring <= 4; ring += 1) {
      const radius = INNER_RADIUS + (ring / 4) * OUTER_RADIUS;
      context.beginPath();
      for (let index = 0; index < 7; index += 1) {
        const position = point(index, radius);
        if (index === 0) context.moveTo(position.x, position.y);
        else context.lineTo(position.x, position.y);
      }
      context.closePath();
      context.strokeStyle = ring === 4 ? "#a8a69f" : "#d1cec5";
      context.lineWidth = 1;
      context.stroke();
    }

    labels.forEach((label, index) => {
      const axisEnd = point(index, INNER_RADIUS + OUTER_RADIUS);
      const labelPosition = point(index, INNER_RADIUS + OUTER_RADIUS + 36);
      context.beginPath();
      context.moveTo(CENTER, CENTER);
      context.lineTo(axisEnd.x, axisEnd.y);
      context.strokeStyle = "#d1cec5";
      context.lineWidth = 1;
      context.stroke();
      context.fillStyle = "#4f514d";
      context.textAlign = labelPosition.x > CENTER + 20 ? "right" : labelPosition.x < CENTER - 20 ? "left" : "center";
      context.fillText(label.toUpperCase(), labelPosition.x, labelPosition.y);
    });

    if (comparison) {
      drawPolygon(context, comparison, "#9a633b", "rgba(154, 99, 59, .12)");
    }
    drawPolygon(context, values, "#243b34", "rgba(36, 59, 52, .16)");
  }, [comparison, labels, values]);

  const compare = () => {
    const decoded = decodeProfile(comparisonInput);
    if (!decoded) {
      setError("Enter a code in the format B7-1234567.");
      return;
    }
    setComparison(decoded);
    setError("");
  };

  const copyCode = async () => {
    await navigator.clipboard.writeText(profileCode);
    setCodeCopied(true);
  };

  return (
    <section className="comparison-section" aria-labelledby="comparison-title">
      <div className="comparison-copy">
        <p className="eyebrow">SEVEN-DIMENSION COMPARISON</p>
        <h2 id="comparison-title">Compare the shape.</h2>
        <p>
          Each answer becomes one coordinate. Paste another profile code to overlay both shapes
          and estimate their geometric similarity.
        </p>

        <div className="comparison-code">
          <span>PRIVATE COMPARISON CODE</span>
          <code>{profileCode}</code>
          <button type="button" onClick={copyCode}>{codeCopied ? "Copied" : "Copy code"}</button>
        </div>
        <p className="privacy-note">Unlike the public share card, this code contains all seven exact choices.</p>

        <div className="compare-input">
          <label htmlFor="comparison-code">Another profile code</label>
          <div>
            <input
              id="comparison-code"
              type="text"
              value={comparisonInput}
              onChange={(event) => setComparisonInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") compare();
              }}
              placeholder="B7-1234567"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <button type="button" onClick={compare}>Compare</button>
          </div>
          <span className="comparison-error" role="status">{error}</span>
        </div>

        {similarityScore !== null ? (
          <div className="similarity-result" aria-live="polite">
            <strong>{similarityScore}%</strong>
            <span>geometric similarity</span>
          </div>
        ) : (
          <div className="comparison-legend" aria-hidden="true">
            <span><i className="self-key" />This profile</span>
            <span><i className="other-key" />Comparison</span>
          </div>
        )}
        <p className="method-note">A visual proximity estimate, not a compatibility score.</p>
      </div>

      <div className="comparison-chart">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          aria-label={comparison ? `Two overlaid seven-dimensional profiles with ${similarityScore}% similarity` : "Seven-dimensional profile shape"}
          role="img"
        />
      </div>
    </section>
  );
}
