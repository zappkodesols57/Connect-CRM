import { Link } from "react-router";

function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: "#F9FAFB", padding: "32px 20px", fontFamily: "Inter, system-ui, sans-serif", color: "#101828" }}>
      <title>{`${title} · Zconnect`}</title>
      <div style={{ maxWidth: 760, margin: "0 auto", background: "#fff", border: "1px solid #EAECF0", borderRadius: 20, padding: "32px 36px", boxShadow: "0 4px 20px -8px rgba(16,24,40,.08)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, marginBottom: 24, paddingBottom: 18, borderBottom: "1px solid #EAECF0" }}>
          <img src="/logo.png" alt="Zconnect" style={{ width: 160, height: "auto" }} />
          <Link to="/login" style={{ fontSize: 14, fontWeight: 600, color: "#4F46E5", textDecoration: "none" }}>← Back to sign in</Link>
        </div>
        <h1 style={{ margin: "0 0 6px", font: "700 28px/1.2 'Space Grotesk', system-ui, sans-serif", letterSpacing: "-0.02em" }}>{title}</h1>
        <p style={{ margin: "0 0 24px", fontSize: 13, color: "#667085" }}>{updated}</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, fontSize: 15, lineHeight: 1.65, color: "#344054" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy" updated="Last updated: December 2026">
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>1. Information we collect</h2>
        <p style={{ margin: 0 }}>Zconnect collects account details (name, email, username, role) and workspace content (calendars, tasks, creatives, comments, and activity logs) provided by your agency or organization.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>2. How we use your data</h2>
        <p style={{ margin: 0 }}>Your data is used strictly to operate the Zconnect workspace, manage content approvals, send workflow notifications, and maintain audit history for your team and clients.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>3. Security &amp; access</h2>
        <p style={{ margin: 0 }}>Access is role-based and protected by authenticated sessions. We do not sell or share your workspace data with third-party advertisers.</p>
      </section>
    </LegalShell>
  );
}

export function TermsPage() {
  return (
    <LegalShell title="Terms of Service" updated="Last updated: December 2026">
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>1. Workspace usage</h2>
        <p style={{ margin: 0 }}>Zconnect is provided for authorized agency team members and invited clients to plan, review, approve, and track social media content.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>2. Accounts &amp; responsibilities</h2>
        <p style={{ margin: 0 }}>Users are responsible for keeping their login credentials confidential and for all actions performed under their account.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>3. Content ownership</h2>
        <p style={{ margin: 0 }}>All uploaded creatives, captions, calendars, and client assets remain the property of their respective owners.</p>
      </section>
    </LegalShell>
  );
}

export function HelpPage() {
  return (
    <LegalShell title="Help & Support" updated="Zconnect · A product of Zappkode">
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>Signing in</h2>
        <p style={{ margin: 0 }}>Use the username or email and password provided by your agency administrator. If you forgot your password, contact your admin or email <a href="mailto:admin@connectcrm.in" style={{ color: "#4F46E5", fontWeight: 600 }}>admin@connectcrm.in</a>.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>For agency clients</h2>
        <p style={{ margin: 0 }}>Once signed in, you can review scheduled posts, leave feedback, and approve deliverables directly from your client portal.</p>
      </section>
      <section>
        <h2 style={{ fontSize: 17, fontWeight: 600, color: "#101828", margin: "0 0 6px" }}>Need more help?</h2>
        <p style={{ margin: 0 }}>Reach out to our support team at <a href="mailto:admin@connectcrm.in" style={{ color: "#4F46E5", fontWeight: 600 }}>admin@connectcrm.in</a>.</p>
      </section>
    </LegalShell>
  );
}
