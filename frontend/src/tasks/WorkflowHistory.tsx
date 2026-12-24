import { ErrorBox, Skeleton } from "../components/ui";
import { api } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { useData } from "../lib/useData";
import type { TaskDetail, TaskEvent } from "../lib/types";

const APPROVAL: Record<string, string> = { approval_1: "1st approval", approval_2: "2nd approval", approval_3: "3rd approval" };
const PEOPLE_ACTIONS = ["assign", "reassign"];

/** Name of the step an event finished, its result, and whether work was sent back. null = not a workflow step. */
function stepOf(e: TaskEvent): { step: string; result: string; bad?: boolean } | null {
  switch (e.action) {
    case "create": return { step: "Created", result: "Done" };
    case "import": return { step: "Imported from calendar", result: "Done" };
    case "assign": return { step: "Assigned", result: "Done" };
    case "reassign": return { step: "Assigned again", result: "Done" };
    case "start": return { step: "Work started", result: "Done" };
    case "submit": return { step: "Submitted", result: "Done" };
    case "approve": return { step: APPROVAL[e.fromStage] ?? "Approval", result: "Approved" };
    case "send_to_client": return { step: APPROVAL.approval_3, result: "Approved" };
    case "reject": return { step: APPROVAL[e.fromStage] ?? "Approval", result: "Sent back", bad: true };
    case "client_approve": return { step: "Client approval", result: "Approved" };
    case "client_changes": return { step: "Client approval", result: "Sent back", bad: true };
    case "posted": return { step: "Posted", result: "Done" };
    default: return null; // edits, uploads and the automatic move to 1st approval
  }
}

/** Steps still to come; the first one is what the task waits for now. */
function stepsLeft(task: TaskDetail): string[] {
  const all = ["Assigned", "Submitted", APPROVAL.approval_1, APPROVAL.approval_2, APPROVAL.approval_3, "Client approval", "Posted"];
  const next: Record<string, number> = { created: 0, changes_requested: 0, assigned: 1, working: 1, done: 2, approval_1: 2, approval_2: 3, approval_3: 4, client_approval: task.clientApproved ? 6 : 5, posted: 7 };
  const left = all.slice(next[task.stage] ?? 7);
  return task.stage === "changes_requested" ? ["Assigned again", ...left.slice(1)] : left;
}

/** Who created, submitted and approved this task, step by step. Shown in the Approvals preview. */
export function WorkflowHistory({ task }: { task: TaskDetail }) {
  const { data, error, reload } = useData(() => api.events(task.id), [task.id]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={4} />;
  const rounds = data.some((e) => e.round > 1);
  return (
    <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Workflow history">
      <table className="cc-table cc-table-compact wh-table">
        <thead><tr><th>Step</th><th>Who and when</th><th>Status</th></tr></thead>
        <tbody>
          {data.map((e) => {
            const s = stepOf(e); // sending back is saved with the next round's number, so those rows show one less
            if (!s) return null;
            return (
              <tr key={e.id}>
                <td><b>{s.step}</b>{rounds && <small>Round {s.bad ? e.round - 1 : e.round}</small>}</td>
                <td>{e.actor?.name ?? "System"}{PEOPLE_ACTIONS.includes(e.action) && e.assignees.length > 0 && ` → ${e.assignees.join(", ")}`}<small>{fmtDateTime(e.at)}</small></td>
                <td><span className={s.bad ? "wh-bad" : "wh-ok"}>{s.result}</span>{s.bad && e.note && <small>{e.note}</small>}</td>
              </tr>
            );
          })}
          {stepsLeft(task).map((step, i) => (
            <tr key={step} className="wh-todo">
              <td>{step}</td>
              <td>{i === 0 ? task.waitingOn : "—"}</td>
              <td>{i === 0 ? <span className="wh-wait">Waiting</span> : "Not started"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
