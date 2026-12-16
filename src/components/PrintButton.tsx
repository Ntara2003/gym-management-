// src/components/PrintButton.tsx
"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-brand-gradient inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
    >
      <Printer className="h-4 w-4" />
      <span>Print Receipt</span>
    </button>
  );
}