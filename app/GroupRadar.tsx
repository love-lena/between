"use client";

import { useEffect, useRef } from "react";
import type { GroupProfile } from "./group-profile-codec";
import { profileColor } from "./ProfileBird";

const SIZE = 620;
const CENTER = SIZE / 2;
const INNER_RADIUS = 42;
const OUTER_RADIUS = 205;

function point(index: number, radius: number) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / 7;
  return {
    x: CENTER + Math.cos(angle) * radius,
    y: CENTER + Math.sin(angle) * radius,
  };
}

function drawPolygon(context: CanvasRenderingContext2D, values: number[], color: string, selected: boolean) {
  context.beginPath();
  values.forEach((value, index) => {
    const position = point(index, INNER_RADIUS + ((value - 1) / 6) * OUTER_RADIUS);
    if (index === 0) context.moveTo(position.x, position.y);
    else context.lineTo(position.x, position.y);
  });
  context.closePath();
  context.globalAlpha = selected ? .2 : .05;
  context.fillStyle = color;
  context.fill();
  context.globalAlpha = selected ? 1 : .42;
  context.strokeStyle = color;
  context.lineWidth = selected ? 7 : 3;
  context.stroke();
  context.globalAlpha = 1;
}

function drawRadar(context: CanvasRenderingContext2D, labels: string[], profiles: GroupProfile[], hidden: Set<string>, selectedId: string | null) {
  context.clearRect(0, 0, SIZE, SIZE);
  context.lineJoin = "round";
  context.font = '700 15px "Trebuchet MS", Arial';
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
    context.strokeStyle = ring === 4 ? "#665d78" : "#c2b7d0";
    context.lineWidth = ring === 4 ? 2 : 1;
    context.stroke();
  }

  labels.forEach((label, index) => {
    const axisEnd = point(index, INNER_RADIUS + OUTER_RADIUS);
    const labelPosition = point(index, INNER_RADIUS + OUTER_RADIUS + 36);
    context.beginPath();
    context.moveTo(CENTER, CENTER);
    context.lineTo(axisEnd.x, axisEnd.y);
    context.strokeStyle = "#c2b7d0";
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = "#28213d";
    context.textAlign = labelPosition.x > CENTER + 20 ? "right" : labelPosition.x < CENTER - 20 ? "left" : "center";
    const [firstWord, ...rest] = label.toUpperCase().split(" ");
    context.fillText(firstWord, labelPosition.x, labelPosition.y - 8);
    context.fillText(rest.join(" "), labelPosition.x, labelPosition.y + 8);
  });

  profiles
    .map((profile, index) => ({ profile, index }))
    .sort(({ profile }) => profile.profileId === selectedId ? 1 : -1)
    .forEach(({ profile, index }) => {
      if (!hidden.has(profile.profileId)) {
        drawPolygon(context, profile.values, profileColor(index), profile.profileId === selectedId);
      }
    });
}

export function GroupRadar({
  labels,
  profiles,
  hidden,
  selectedId,
}: {
  labels: string[];
  profiles: GroupProfile[];
  hidden: Set<string>;
  selectedId: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;

    const draw = () => {
      const width = canvas.getBoundingClientRect().width;
      const scale = Math.max(1, window.devicePixelRatio) * width / SIZE;
      canvas.width = Math.round(SIZE * scale);
      canvas.height = Math.round(SIZE * scale);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      drawRadar(context, labels, profiles, hidden, selectedId);
    };

    const observer = new ResizeObserver(draw);
    observer.observe(container);
    draw();
    return () => observer.disconnect();
  }, [hidden, labels, profiles, selectedId]);

  return <canvas ref={canvasRef} role="img" aria-label={`${profiles.length} overlaid seven-dimensional profiles`} />;
}
