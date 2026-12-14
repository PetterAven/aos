import React from "react";
import { safeAssistantText } from "../lib/format";

export function AssistantAnswer({ text }) {
  const lines = safeAssistantText(text).split("\n").map((line) => line.trim()).filter(Boolean);
  return (
    <div className="assistant-answer" aria-live="polite">
      {lines.map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}
    </div>
  );
}
