"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  STUDENT_FOLLOW_UP_OPTIONS,
  type StudentFollowUpId,
} from "@/lib/students/follow-up";
import { setStudentFollowUps } from "@/app/admin/utilisateurs/follow-up-actions";

export function StudentFollowUpTags({
  userId,
  suivis,
}: {
  userId: string;
  suivis: readonly StudentFollowUpId[];
}) {
  const router = useRouter();
  const [tags, setTags] = useState<StudentFollowUpId[]>([...suivis]);
  const [pending, startTransition] = useTransition();

  const toggle = (id: StudentFollowUpId) => {
    if (pending) return;
    const next = tags.includes(id)
      ? tags.filter((tag) => tag !== id)
      : [...tags, id];
    if (next.length === 0) {
      toast.error("Gardez au moins un tag.");
      return;
    }
    const previous = tags;
    setTags(next);
    startTransition(async () => {
      const result = await setStudentFollowUps(userId, next);
      if (!result.success) {
        setTags(previous);
        toast.error(result.error);
        return;
      }
      toast.success("Tags mis à jour.");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Tags de l’élève">
      {STUDENT_FOLLOW_UP_OPTIONS.map((option) => {
        const selected = tags.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            disabled={pending}
            onClick={() => toggle(option.id)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition-colors",
              selected
                ? "border-secondary bg-secondary/15 text-primary"
                : "border-gray-200 bg-white text-gray-600 hover:border-secondary/40"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
