"use client";

import { CreditCard, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export type CheckoutPayChoice = "card" | "paypal";

const OPTIONS: {
  id: CheckoutPayChoice;
  label: string;
  hint: string;
}[] = [
  { id: "card", label: "Carte bancaire", hint: "Visa, Mastercard" },
  { id: "paypal", label: "PayPal", hint: "Compte PayPal" },
];

export function CheckoutPaymentChoice({
  value,
  onChange,
}: {
  value: CheckoutPayChoice | null;
  onChange: (value: CheckoutPayChoice) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-primary">
        Comment souhaitez-vous payer ?
      </legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.id)}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                selected
                  ? "border-secondary bg-secondary/10 ring-1 ring-secondary"
                  : "border-gray-200 bg-white hover:border-secondary/50"
              )}
            >
              {option.id === "card" ? (
                <CreditCard className="h-5 w-5 shrink-0 text-primary" />
              ) : (
                <Wallet className="h-5 w-5 shrink-0 text-[#003087]" />
              )}
              <span className="min-w-0">
                <span className="block text-sm font-medium text-primary">
                  {option.label}
                </span>
                <span className="block text-xs text-gray-500">{option.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
