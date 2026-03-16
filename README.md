# Program Timeline & Resource Staffing Planner

An interactive, browser-based planning tool for managing complex multi-site program deployments. Built entirely through AI-assisted development using Claude, this tool replaces static spreadsheets and PowerPoint Gantt charts with a dynamic, drag-and-drop planning environment that updates budget reconciliation in real time.

---

## The Problem

Managing resource staffing across multiple concurrent workstreams in a large consulting engagement is inherently complex — timelines shift, people move between sites, budgets need to stay balanced, and stakeholders need to see different planning scenarios without overwriting the baseline. Spreadsheets break down fast.

## The Solution

A fully client-side React application that gives program managers a live, interactive view of both the project schedule and the people behind it — with no backend, no login friction, and no data leaving the browser.

---

## Key Features

### Workstream Gantt
- Drag bars to move or resize any workstream on the timeline
- Resize from either edge to adjust start or end independently
- Workstream dependency management — set prerequisites and the schedule cascades automatically when an upstream workstream moves
- Uncovered weeks highlighted directly on the bar so staffing gaps are immediately visible

### Resource Staffing Plan
- Each resource has one or more colored segments mapped to specific workstreams
- Drag individual segments or the whole engagement bar to reschedule
- Gap detection flags bench time between assignments with a visible warning
- View resources grouped by role, team, or workstream

### Budget Reconciliation
- Scheduled days calculated from actual segment weeks only — bench gaps are excluded automatically
- Updates live as you drag bars, before you even commit the change
- Budgeted days are editable inline so you can model different budget scenarios
- Margin and utilization displayed per role with color-coded status

### Scenario Planning
- Save named snapshots of any planning state
- Load, rename, or delete scenarios at any time
- Auto-saves to localStorage so nothing is lost on refresh
- Active scenario displayed in the header with inline rename

### Timeline Controls
- Weekly and monthly view modes
- Both Gantt panels scroll in sync
- Today line shows current date as a live reference point
- Dynamic grid expands automatically as workstreams are extended

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI Framework | React 19 with hooks |
| Build Tool | Vite |
| Hosting | GitHub Pages |
| Storage | Browser localStorage (no backend) |

---

## Live Demo

**[https://stevenhoustonACC.github.io/Program-Timeline-Planning-View-RDE](https://stevenhoustonACC.github.io/Program-Timeline-Planning-View-RDE)**

---

## Getting Started

### Prerequisites
- Node.js 18+
- npm 9+

### Run locally

```bash
git clone https://github.com/stevenhoustonACC/Program-Timeline-Planning-View-RDE.git
cd Program-Timeline-Planning-View-RDE
npm install
npm run dev
```

Opens at `http://localhost:5173`

### Build for production

```bash
npm run build
# Output in /dist
```

### Deploy to GitHub Pages

```bash
npm run deploy
```

---

## How It Was Built

This project was built entirely through conversational AI-assisted development using Claude. The architecture, data model, drag interaction system, dependency engine, and deployment configuration were all developed iteratively through prompting — with no boilerplate templates or starter kits.

---

## License

MIT — see [LICENSE](LICENSE)
