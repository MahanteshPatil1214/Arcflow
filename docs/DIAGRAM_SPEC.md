# Arcflow Diagram DSL Specification

Version 0.1 — Arcflow Phase 5.

This document specifies the text format accepted by the Arcflow diagram DSL
(`docs/DIAGRAM_SPEC.md` is normative for the parser in
`frontend/src/dsl/parser.ts` and the auto-layout engine in
`frontend/src/dsl/layout.ts`).

The DSL is a line-oriented language: each non-empty, non-comment line is a
**statement**. A statement is a node declaration, an edge, a group, or a style
assignment. Parsing is deterministic, whitespace-tolerant, and any error is
reported with the 1-based line number that caused it.

---

## 1. Lexical rules

- **Encoding:** UTF-8.
- **Statements:** one per line. Blank lines and lines whose first
  non-whitespace characters are `//` are ignored.
- **Identifiers:** `[A-Za-z_][A-Za-z0-9_-]*` — a node id, group id, or style
  name. Ids are case-sensitive and unique within a document.
- **Strings:** double-quoted, with `\"` for a literal quote and `\\` for a
  literal backslash: `"He said \"hi\""`.
- **Numbers:** decimal, optional leading `-`, optional fraction:
  `42`, `-3.5`, `0.5`.
- **Colors:** `#RGB`, `#RRGGBB`, or `#RRGGBBAA` (e.g. `#f00`,
  `#3b82f6`, `#3b82f699`).
- **Case:** keywords are lower-case (`node`, `edge`, `in`, `style`); they are
  not matched case-insensitively.
- **Unknown tokens** on a statement are a parse error — the parser never
  silently drops input.

## 2. Nodes

```
node id [label] [key: value ...]
```

Declares a node. `id` is required and must be unique; re-declaring an id is an
error. The optional unquoted first word after the id is shorthand for
`label:`, so `node api API Gateway` equals `node api label: "API Gateway"`.

```
node api       API Gateway
node db        label: "PostgreSQL"  shape: cylinder
node cache     shape: ellipse  fill: "#fef3c7"
```

| Key      | Type                                           | Default       | Notes                               |
| -------- | ---------------------------------------------- | ------------- | ----------------------------------- |
| `label`  | string                                         | the id        | text drawn inside the node          |
| `shape`  | `rect` \| `ellipse` \| `diamond` \| `cylinder` | `rect`        | maps to a canvas element type       |
| `fill`   | color                                          | theme default | background color                    |
| `stroke` | color                                          | theme default | border color                        |
| `width`  | number                                         | auto (label)  | fixed width in scene units          |
| `height` | number                                         | auto (label)  | fixed height in scene units         |
| `group`  | group id                                       | —             | shorthand for `in <group>` (see §4) |
| `style`  | style name                                     | —             | apply a named style (see §5)        |

A node with no `width`/`height` is sized from its label using the same
measurement the canvas uses (`measureText`), with a minimum of
`120 × 48` scene units.

## 3. Edges

```
edge from -> to [label] [key: value ...]
edge from <- to [label] [key: value ...]
```

Declares a directed edge between two declared node ids. Both endpoints must
exist — an edge to an unknown id is an error (there is no implicit node
creation). `to` and `from` may appear in either order; `a -> b` and
`b <- a` are the same edge.

```
edge api -> db     queries
edge api -> cache  reads  style: dashed
edge db -> api     label: "rows"  stroke: "#94a3b8"
```

| Key             | Type                            | Default | Notes                          |
| --------------- | ------------------------------- | ------- | ------------------------------ |
| `label`         | string                          | —       | drawn at the edge midpoint     |
| `style`         | `solid` \| `dashed` \| `dotted` | `solid` | line pattern                   |
| `stroke`        | color                           | theme   | line color                     |
| `bidirectional` | `true` \| `false`               | `false` | draw an arrowhead at both ends |

An edge whose endpoints are the same node (`self -> self`) is valid and is
routed as a loop.

## 4. Groups

```
group id [label] [key: value ...]
```

Declares a group (a labelled container). Nodes are placed in a group with the
`in` statement or the node's `group:` key:

```
group backend  label: "Backend"  fill: "#eef2ff"
group frontend label: "Frontend"

node api   group: backend
node ui    group: frontend
in db      backend
```

| Key       | Type   | Default     | Notes                             |
| --------- | ------ | ----------- | --------------------------------- |
| `label`   | string | the id      | caption drawn on the group border |
| `fill`    | color  | `#f8fafc55` | background tint                   |
| `stroke`  | color  | theme       | border color                      |
| `padding` | number | `24`        | inner padding in scene units      |

Groups nest to any depth; a group without a parent is top-level. A group
containing no nodes is legal and renders as an empty box. Cycles
(`group a in b` + `group b in a`) are a parse error.

## 5. Styles

```
style name  key: value [key: value ...]
```

Declares a reusable style. Styles are applied by name with `style:` on a node,
edge, or group; explicit keys on the statement override the named style.

```
style service  fill: "#dbeafe"  stroke: "#2563eb"  shape: rect
style warning  stroke: "#d97706"  fill: "#fef3c7"

node legacy  label: "Old Billing"  style: service
node risky   label: "Risky Path"   style: warning  stroke: "#dc2626"
```

| Key      | Type         | Applies to        |
| -------- | ------------ | ----------------- |
| `shape`  | shape        | node              |
| `fill`   | color        | node, group       |
| `stroke` | color        | node, edge, group |
| `width`  | number       | node              |
| `height` | number       | node              |
| `style`  | edge pattern | edge              |

Style names must be unique; redefinition is an error. Styles are applied
**before** layout, so a `width` from a style participates in sizing.
Undefined style references are an error.

## 6. Statement summary

```
// comment
node  <id>  [label]  [key: value ...]
edge  <from>  ->  <to>  [label]  [key: value ...]
group <id>  [label]  [key: value ...]
in    <node-id>  <group-id>
style <name>  [key: value ...]
```

`in` is the only way to move a node into a group after declaring it (other
than the node's own `group:` key). `in` before both ids exist is an error.

## 7. Semantics

1. **Order independence.** Statements may appear in any order; nodes, groups
   and styles are collected first, then edges are resolved. The only ordering
   requirement is textual for `//` comments.
2. **Ids are document-scoped.** A node id and a group id share one namespace —
   `node x` and `group x` together are an error.
3. **Auto-layout.** The DSL never carries coordinates. Positions are produced
   by the layered layout engine (§8) so the same source always yields the same
   picture.
4. **Idempotence.** Parsing a document and re-emitting it with the canonical
   formatter (`frontend/src/dsl/format.ts`) preserves meaning, not formatting.

## 8. Layout (normative output)

The parser produces a `DiagramModel` (nodes, edges, groups) with no
coordinates. `layoutDiagram` assigns `x/y/w/h`:

1. **Group nesting** forms a forest; each group's bounding box is the union of
   its children plus `padding`.
2. **Layering** — nodes with no incoming edges are layer 0; each node sits one
   layer below its sources (longest-path). Cycles are broken deterministically
   at the lowest id.
3. **Ordering** — within a layer, nodes keep declaration order, except that a
   node is placed next to its parent group's other members.
4. **Coordinates** — layers flow left-to-right with `NODE_GAP = 80` between
   layers and `ROW_GAP = 40` between rows in a layer; groups are laid out
   after their contents and then shifted to contain them.

The result is stable: equal input models produce equal coordinates.

## 9. Errors

Every diagnostic carries a line number and a stable code:

| Code        | Meaning                                         |
| ----------- | ----------------------------------------------- |
| `E_SYNTAX`  | unexpected token or missing required field      |
| `E_DUP_ID`  | node/group/style id declared twice              |
| `E_UNKNOWN` | edge endpoint, group, or style not declared     |
| `E_CYCLE`   | group containment cycle                         |
| `E_TYPE`    | value has the wrong type (e.g. `width: "tall"`) |

Example:

```
node api API Gateway
edge api -> db            // E_UNKNOWN: db is not declared
```

reports `E_UNKNOWN` on line 2. The editor shows diagnostics inline and keeps
the last valid rendering on screen while the source is invalid.

## 10. Non-goals (v0.1)

- Coordinates or absolute positioning (see §7.3).
- Subgraphs as first-class layout units beyond nested groups.
- Conditional or templated definitions (`for` loops, includes).
- Runtime evaluation — the DSL is data, never code.
