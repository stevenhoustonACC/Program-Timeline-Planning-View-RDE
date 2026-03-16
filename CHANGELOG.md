# Changelog

All notable changes to this project are documented here.

---

## [1.0.0] — 2026-03-16

### Initial Release

**Workstream Gantt**
- Drag-to-move and drag-to-resize workstream bars
- Left and right edge handles for independent start/end adjustment
- Workstream dependency engine with BFS cascade — moving an upstream workstream automatically pushes dependents forward
- Uncovered week highlighting on workstream bars (hatched pattern where no resource is assigned)
- Add, remove, and reorder workstreams in edit mode
- Inline rename and type editing per workstream

**Resource Staffing Plan**
- Multi-segment resource bars — each resource can span multiple workstreams with separate colored segments
- Drag whole engagement bar or individual segments independently
- Segment reassignment via click-to-open workstream picker
- Add segments with the + button; remove via the picker
- GAP indicator for bench time between segments (excluded from budget calculation)
- ⚠ warning flag on any resource with unassigned time between workstreams
- Group resources by role, team, or workstream

**Budget Reconciliation**
- Live update during drags — scheduled days recalculate before you commit
- Bench gaps excluded from scheduled day count automatically
- Inline editable budgeted days per role
- Margin and utilization per role with green/amber/red status badges
- Total row across all roles

**Scenario Planning**
- Save named planning snapshots at any time
- Load any saved scenario — replaces current state completely
- Rename and delete scenarios
- Active scenario shown in page header with inline rename
- Auto-save to localStorage 1.5 seconds after any change

**Timeline**
- Weekly view (40px column width) and monthly view (dynamic column width)
- Synchronized horizontal scrolling across both Gantt panels
- Today line — exact fractional position within current week
- Dynamic grid — extends automatically as workstreams are pushed further out
- Monthly header with alternating shading; weekly sub-header with date labels

**Deployment**
- Vite build tooling
- GitHub Pages hosting
