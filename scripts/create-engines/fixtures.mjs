/**
 * fixtures.mjs — five synthetic application descriptions, one per domain the demonstration covers.
 *
 * Each fixture is a brief plus the named requirements someone asking for that application would
 * actually say out loud. The requirement lists are deliberately MIXED: every fixture names things
 * this repository can build and at least one it cannot, because a demonstration where everything
 * is supported never exercises the diagnostic that matters. `expect.domain` is asserted, so a brief
 * that stops resolving to its own domain fails a test rather than quietly producing the wrong app.
 *
 * Nothing here invents an identifier. Every supported name is a real component or block id, and
 * every unsupported one is either a measured Pro capability row (`PivotTable`, `GanttChart`) or
 * plainly not a thing (`PatientTelepathyFeed`) — which keeps the two diagnostics distinguishable.
 */
export const FIXTURES = [
  {
    id: "healthcare-appointments",
    label: "Healthcare appointment application",
    description: "A healthcare clinic application for booking a patient appointment, with a sign in screen, an appointment form and a schedule overview",
    requirements: ["sign-in", "Calendar", "Button", "PatientTelepathyFeed"],
    expect: { domain: "domain:healthcare", unsupportedRequirements: 1, unverifiedPro: 0 },
  },
  {
    id: "commerce-storefront",
    label: "E-commerce storefront",
    description: "An e-commerce commerce storefront with a product shop page, an order summary, a receipt and a pricing tier panel for checkout",
    requirements: ["order-summary", "receipt", "pricing-tier", "Button"],
    expect: { domain: "domain:commerce", unsupportedRequirements: 0, unverifiedPro: 0 },
  },
  {
    id: "education-dashboard",
    label: "Education learning dashboard",
    description: "An education learning dashboard for a school course, showing a student progress stat cards panel, dashboard tabs and a comment box for teacher feedback",
    requirements: ["stat-cards", "dashboard-tabs", "comment-box", "GanttChart"],
    expect: { domain: "domain:education", unsupportedRequirements: 0, unverifiedPro: 1 },
  },
  {
    id: "agriculture-monitoring",
    label: "Agriculture monitoring dashboard",
    description: "An agriculture farm field monitoring dashboard with a crop sensor stat cards panel, an alert stack for irrigation warnings and a filter panel",
    requirements: ["stat-cards", "alert-stack", "filter-panel", "GeofenceEditor"],
    expect: { domain: "domain:agriculture", unsupportedRequirements: 0, unverifiedPro: 1 },
  },
  {
    id: "enterprise-admin",
    label: "Enterprise administration workspace",
    description: "A saas admin enterprise administration workspace for tenant settings, with a team members list, a settings list, account security and a table toolbar",
    requirements: ["team-members", "settings-list", "account-security", "table-toolbar", "PivotTable"],
    expect: { domain: "domain:saas-admin", unsupportedRequirements: 0, unverifiedPro: 1 },
  },
];

export const fixture = (id) => FIXTURES.find((f) => f.id === id) ?? null;
