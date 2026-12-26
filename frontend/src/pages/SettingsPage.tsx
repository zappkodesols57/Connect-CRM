import { useState } from "react";
import { toast } from "../components/Toast";
import { Header } from "../layout/AppShell";

const PREFS_KEY = "zconnect.user_prefs";
function readPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as {
      emailNotifs?: boolean;
      taskReminders?: boolean;
      approvalAlerts?: boolean;
    };
  } catch {
    return {};
  }
}

export default function SettingsPage() {
  const initial = readPrefs();
  const [emailNotifs, setEmailNotifs] = useState(initial.emailNotifs ?? true);
  const [taskReminders, setTaskReminders] = useState(initial.taskReminders ?? true);
  const [approvalAlerts, setApprovalAlerts] = useState(initial.approvalAlerts ?? true);

  const savePrefs = (next: { emailNotifs: boolean; taskReminders: boolean; approvalAlerts: boolean }) => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    toast("Settings saved");
  };

  return (
    <>
      <Header crumb="Account" title="Settings" />
      <div className="cc-content" style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 18 }}>
        <section className="cc-card" style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 14px" }}>Notifications &amp; Reminders</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="tm-person" style={{ justifyContent: "space-between", width: "100%" }}>
              <span>Email notifications for assigned tasks &amp; mentions</span>
              <input
                type="checkbox"
                checked={emailNotifs}
                onChange={(e) => {
                  const v = e.target.checked;
                  setEmailNotifs(v);
                  savePrefs({ emailNotifs: v, taskReminders, approvalAlerts });
                }}
              />
            </label>
            <label className="tm-person" style={{ justifyContent: "space-between", width: "100%" }}>
              <span>Due-date &amp; overdue task reminders</span>
              <input
                type="checkbox"
                checked={taskReminders}
                onChange={(e) => {
                  const v = e.target.checked;
                  setTaskReminders(v);
                  savePrefs({ emailNotifs, taskReminders: v, approvalAlerts });
                }}
              />
            </label>
            <label className="tm-person" style={{ justifyContent: "space-between", width: "100%" }}>
              <span>Approval &amp; rejection alerts</span>
              <input
                type="checkbox"
                checked={approvalAlerts}
                onChange={(e) => {
                  const v = e.target.checked;
                  setApprovalAlerts(v);
                  savePrefs({ emailNotifs, taskReminders, approvalAlerts: v });
                }}
              />
            </label>
          </div>
        </section>
      </div>
    </>
  );
}
