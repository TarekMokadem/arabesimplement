"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  STUDENT_FOLLOW_UP_GROUPS,
  orderedStudentFollowUps,
  studentFollowUpLabel,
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
    if (pending || id === "A_CLASSER") return;
    const withoutDefault = tags.filter((tag) => tag !== "A_CLASSER");
    const next = orderedStudentFollowUps(
      withoutDefault.includes(id)
        ? withoutDefault.filter((tag) => tag !== id)
        : [...withoutDefault, id]
    );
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
    <div className="space-y-4">
      {STUDENT_FOLLOW_UP_GROUPS.map((group) => (
        <div key={group.id}>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
            {group.label}
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={group.label}>
            {group.ids.map((id) => {
              const selected = tags.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  disabled={pending}
                  onClick={() => toggle(id)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm transition-colors",
                    selected
                      ? "border-secondary bg-secondary/15 text-primary"
                      : "border-gray-200 bg-white text-gray-600 hover:border-secondary/40"
                  )}
                >
                  {studentFollowUpLabel(id)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
