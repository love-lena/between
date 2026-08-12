"use client";

import { useEffect, useRef } from "react";
import type { GroupProfile } from "./group-profile-codec";

const BIRD_STRETCH = 2.4;
const LOGICAL_WIDTH = 180;
const LOGICAL_HEIGHT = 150;

export function profileColor(index: number) {
  const hue = (345 + index * 137.508) % 360;
  const saturation = 62 + (index % 3) * 4;
  const lightness = 44 + (index % 2) * 9;
  return `hsl(${hue.toFixed(1)} ${saturation}% ${lightness}%)`;
}

function birdPath(context: CanvasRenderingContext2D, values: number[], color: string) {
  const dimensions = values.map((value) => (value - 4) / 3);
  const [identity, expression, orientation, drive, romance, relationship, exploration] = dimensions;
  const bodyWidth = 24 + Math.abs(drive) * 12;
  const bodyHeight = 34 + drive * 14;
  const leftWing = 27 + Math.abs(romance) * 36 * BIRD_STRETCH;
  const rightWing = 27 + Math.abs(relationship) * 36 * BIRD_STRETCH;
  const tailLength = 20 + Math.abs(exploration) * 24 * BIRD_STRETCH;

  context.save();
  context.translate(90, 45);
  context.scale(.68, .68);
  context.rotate(identity * .38);
  context.fillStyle = color;
  context.strokeStyle = "#28213d";
  context.lineJoin = "round";
  context.lineCap = "round";

  context.globalAlpha = .72;
  context.beginPath();
  context.ellipse(0, 12, bodyWidth, bodyHeight, 0, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  context.lineWidth = 3.5;
  context.stroke();

  const beakSide = orientation < 0 ? -1 : 1;
  const beakLength = 17 + Math.abs(orientation) * 29 * BIRD_STRETCH;
  context.globalAlpha = 1;
  context.beginPath();
  context.moveTo(beakSide * bodyWidth * .8, -12);
  context.lineTo(beakSide * (bodyWidth + beakLength), -5);
  context.lineTo(beakSide * bodyWidth * .8, 2);
  context.closePath();
  context.fill();
  context.stroke();

  context.globalAlpha = .56;
  context.beginPath();
  context.moveTo(-bodyWidth * .65, 0);
  context.quadraticCurveTo(-leftWing, -romance * 23, -leftWing - 8, 31 + romance * 18);
  context.quadraticCurveTo(-bodyWidth, 34, -bodyWidth * .35, 17);
  context.closePath();
  context.fill();
  context.stroke();

  context.beginPath();
  context.moveTo(bodyWidth * .65, 0);
  context.quadraticCurveTo(rightWing, -relationship * 23, rightWing + 8, 31 + relationship * 18);
  context.quadraticCurveTo(bodyWidth, 34, bodyWidth * .35, 17);
  context.closePath();
  context.fill();
  context.stroke();

  context.globalAlpha = 1;
  const tailSpread = 12 + Math.abs(expression) * 15 * BIRD_STRETCH;
  [-1, 0, 1].forEach((offset) => {
    context.beginPath();
    context.moveTo(offset * 7, bodyHeight * .72);
    context.lineTo(offset * tailSpread + expression * 7, bodyHeight + tailLength + Math.abs(offset) * 5);
    context.stroke();
  });

  context.fillStyle = "#28213d";
  context.beginPath();
  context.arc(beakSide * 9, -17, 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export function ProfileBird({
  profile,
  color,
  muted = false,
  selected = false,
  onSelect,
}: {
  profile: GroupProfile;
  color: string;
  muted?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const width = canvas.getBoundingClientRect().width;
      const scale = Math.max(1, window.devicePixelRatio) * width / LOGICAL_WIDTH;
      canvas.width = Math.round(LOGICAL_WIDTH * scale);
      canvas.height = Math.round(LOGICAL_HEIGHT * scale);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      birdPath(context, profile.values, color);
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas.parentElement!);
    draw();
    return () => observer.disconnect();
  }, [color, profile.values]);

  return (
    <figure className={`profile-bird${muted ? " muted" : ""}${selected ? " selected" : ""}`}>
      <button type="button" onClick={onSelect} aria-pressed={selected} aria-label={`View ${profile.nickname}'s profile`}>
        <canvas ref={canvasRef} role="img" aria-label={`${profile.nickname}'s seven-dimensional profile bird`} />
        <figcaption>{profile.nickname}</figcaption>
      </button>
    </figure>
  );
}
