"use client";

import { useState } from "react";

export default function ByokForm() {
  const [key, setKey] = useState("");
  const [result, setResult] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/byok", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: key }),
    });
    const data = await res.json();
    setResult(data.message ?? data.error);
    setKey("");
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        type="password"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        placeholder="sk-..."
        className="flex-1 rounded-lg border border-line bg-panel px-3 py-2 text-sm"
      />
      <button type="submit" className="rounded-lg border border-accent text-accent px-4 py-2 text-sm hover:bg-accent hover:text-background">
        등록
      </button>
      {result && <p className="text-xs text-dim self-center normal-case">{result}</p>}
    </form>
  );
}
