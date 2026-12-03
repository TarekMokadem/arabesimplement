"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type FormationFilterOption = {
  id: string;
  titre: string;
};

export function FormationFilterMenu({
  options,
  selected,
  onChange,
}: {
  options: FormationFilterOption[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const visible = options.filter((option) =>
    option.titre.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr"))
  );

  const toggle = (id: string) => {
    onChange(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id]
    );
  };

  const label =
    selected.length === 0
      ? "Formations"
      : selected.length === 1
        ? "1 formation"
        : `${selected.length} formations`;

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        size="sm"
        variant={selected.length > 0 ? "secondary" : "outline"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>
      {open ? (
        <div
          id={panelId}
          className="absolute z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-2 shadow-lg"
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une formation"
            aria-label="Rechercher une formation"
            className="mb-2 h-8 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {visible.length === 0 ? (
              <p className="px-2 py-3 text-sm text-gray-500">Aucune formation.</p>
            ) : (
              visible.map((option) => (
                <label
                  key={option.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-sm text-primary hover:bg-gray-50"
                  )}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={selected.includes(option.id)}
                    onChange={() => toggle(option.id)}
                  />
                  <span>{option.titre}</span>
                </label>
              ))
            )}
          </div>
          {selected.length > 0 ? (
            <button
              type="button"
              className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-xs text-gray-500 hover:bg-gray-50"
              onClick={() => onChange([])}
            >
              Effacer la sélection
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
