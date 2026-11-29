import { Info } from "lucide-react";

export type WarningItem = {
  id: string;
  message: string;
};

type ValidationWarningsProps = {
  issues: readonly WarningItem[];
};

// The live region is always rendered so screen readers announce warnings when
// they appear (AC5). Each message has an id that its time field points to.
export function ValidationWarnings({ issues }: ValidationWarningsProps) {
  return (
    <div aria-live="polite">
      {issues.length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-amber-800">
            <Info className="h-4 w-4" /> Please fix these before checking
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-700">
            {issues.map((issue) => (
              <li key={issue.id} id={issue.id}>
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
