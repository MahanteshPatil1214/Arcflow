# Arcflow Diagram DSL Specification

Version 0.2 — Arcflow Phase 5.

This document specifies the text format accepted by the Arcflow diagram DSL.
It is normative for the Lark grammar and parser in `backend/app/parsers/` and
for the auto-layout service in `backend/app/services/layout.py`; the editor
consumes their output through `POST /diagrams/parse` (§9).

The DSL is a line-oriented language: each non-empty, non-comment line is a
**statement**. A statement is a node declaration, an edge, a chain, a group,
or a style assignment. Parsing is deterministic, whitespace-tolerant, and any
error is reported with the 1-based line number that caused it.

---

## 1. Lexical rules

- **Encoding:** UTF-8.
- **Statements:** one per line. Blank lines and lines whose first
  non-whitespace characters are `//` are ignored.
- **Identifiers:** `[A-Za-z_][A-Za-z0-9_/-]*` ending in a letter or digit —
  a node id, group id, style name, or catalog id. Ids are case-sensitive and
  unique within a document; `/` exists so catalog ids work unquoted
  (`icon: flowchart/decision`).
- **Strings:** double-quoted, with `\"` for a literal quote and `\\` for a
  literal backslash: `"He said \"hi\""`.
- **Numbers:** decimal, optional leading `-`, optional fraction:
  `42`, `-3.5`, `0.5`.
- **Colors:** `#RGB`, `#RRGGBB`, or `#RRGGBBAA` (e.g. `#f00`,
  `#3b82f6`, `#3b82f699`).
- **Booleans:** lower-case `true` / `false`.
- **Labels:** either a quoted string or a run of bare words. An unquoted
  label runs until the first `key:` token (or the end of the statement), so
  `node api API Gateway` labels the node "API Gateway".
- **Case:** keywords are lower-case (`node`, `edge`, `in`, `style`); they are
  not matched case-insensitively.
- **Unknown tokens** on a statement are a parse error — the parser never
  silently drops input.

## 2. Nodes

```
node id [label] [key: value ...]
```

Declares a node. `id` is required and must be unique; re-declaring an id is an
error. The optional label after the id is shorthand for `label:`:

```
node api       API Gateway
node db        label: "PostgreSQL"  shape: cylinder
node cache     shape: ellipse  fill: "#fef3c7"
node ddb       icon: aws/database  label: "DynamoDB"
```

| Key      | Type                                           | Default       | Notes                                                                           |
| -------- | ---------------------------------------------- | ------------- | ------------------------------------------------------------------------------- |
| `label`  | string                                         | the id        | text drawn inside the node                                                      |
| `shape`  | `rect` \| `ellipse` \| `diamond` \| `cylinder` | `rect`        | maps to a canvas element type                                                   |
| `icon`   | symbol id                                      | —             | render this catalog symbol instead of a plain shape (e.g. `flowchart/decision`) |
| `fill`   | color                                          | theme default | background color                                                                |
| `stroke` | color                                          | theme default | border color                                                                    |
| `width`  | number                                         | auto (label)  | fixed width in scene units                                                      |
| `height` | number                                         | auto (label)  | fixed height in scene units                                                     |
| `group`  | group id                                       | —             | shorthand for `in <node> <group>` (see §5)                                      |
| `style`  | style name                                     | —             | apply a named style (see §6)                                                    |

A node with no `width`/`height` is sized from its label using the same
measurement the canvas uses, with a minimum of `120 × 48` scene units.

## 3. Chain shorthand

```
a > b > c
```

A chain declares nodes and edges in one statement: every id in the chain is a
node (auto-declared with `label` = id when not declared elsewhere) and each
`>` becomes a directed edge to the next id. `<` reads the same chain in the
other direction: `c < b < a` is identical to `a > b > c`.

```
client > api > db
ui > api > cache
```

Chains may not be mixed with other keys on the same line — a chain is the
whole statement. Explicit `node` statements anywhere in the document override
the auto-declared label/shape of a chained id.

## 4. Edges

```
edge from -> to [label] [key: value ...]
edge from <- to [label] [key: value ...]
```

Declares a directed edge between two declared node ids. Both endpoints must
exist — an edge to an unknown id is an error (chains are the only form that
auto-creates nodes, §3). `to` and `from` may appear in either order;
`a -> b` and `b <- a` are the same edge.

```
edge api -> db     queries
edge api -> cache  reads  pattern: dashed
edge db -> api     label: "rows"  stroke: "#94a3b8"
```

| Key             | Type                            | Default | Notes                          |
| --------------- | ------------------------------- | ------- | ------------------------------ |
| `label`         | string                          | —       | drawn at the edge midpoint     |
| `pattern`       | `solid` \| `dashed` \| `dotted` | `solid` | line pattern                   |
| `stroke`        | color                           | theme   | line color                     |
| `bidirectional` | `true` \| `false`               | `false` | draw an arrowhead at both ends |
| `style`         | style name                      | —       | apply a named style (see §6)   |

An edge whose endpoints are the same node (`self -> self`) is valid and is
routed as a loop.

## 5. Groups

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
node db    label: "PostgreSQL"
in db      backend
```

| Key       | Type       | Default     | Notes                             |
| --------- | ---------- | ----------- | --------------------------------- |
| `label`   | string     | the id      | caption drawn on the group border |
| `fill`    | color      | `#f8fafc55` | background tint                   |
| `stroke`  | color      | theme       | border color                      |
| `padding` | number     | `24`        | inner padding in scene units      |
| `style`   | style name | —           | apply a named style (see §6)      |

Groups nest to any depth; a group without a parent is top-level. A group
containing no nodes is legal and renders as an empty box. Cycles
(`in a b` + `in b a` for groups `a` and `b`) are a parse error. If a node's
`group:` key and an `in` statement both target it, **`in` wins** — the result
never depends on statement order. Two `in` statements for the same subject
are an error.

## 6. Styles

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

| Key       | Type         | Applies to        |
| --------- | ------------ | ----------------- |
| `shape`   | shape        | node              |
| `icon`    | symbol id    | node              |
| `fill`    | color        | node, group       |
| `stroke`  | color        | node, edge, group |
| `width`   | number       | node              |
| `height`  | number       | node              |
| `pattern` | edge pattern | edge              |

Style names must be unique; redefinition is an error. Styles are applied
**before** layout, so a `width` from a style participates in sizing.
Undefined style references are an error.

## 7. Statement summary

```
// comment
node    <id>  [label]  [key: value ...]
<a> > <b> > <c>                # chain (also `<`)
edge    <from>  ->  <to>  [label]  [key: value ...]
group   <id>  [label]  [key: value ...]
in      <node-id>  <group-id>
style   <name>  [key: value ...]
```

`in` is the only way to move a node into a group after declaring it (other
than the node's own `group:` key). `in` before both ids exist is an error.

## 8. Semantics

1. **Order independence.** Statements may appear in any order; nodes, groups
   and styles are collected first, then edges are resolved. The only ordering
   requirement is textual for `//` comments.
2. **Ids are document-scoped.** A node id and a group id share one namespace —
   `node x` and `group x` together are an error. Style names live in their
   own namespace.
3. **Auto-layout.** The DSL never carries coordinates. Positions are produced
   by the layout service (§9) so the same source always yields the same
   picture.
4. **No round trip.** Re-emitting source text from the parsed model is out of
   scope for v0.1; the model is the interchange format.

## 9. Layout and the parse endpoint

The parser produces a `DiagramAst` (nodes, edges, groups, styles) with no
coordinates. The layout service assigns `x/y/w/h`:

1. **Group nesting** forms a forest; each group's bounding box is the union of
   its children plus `padding`.
2. **Layering** — nodes with no incoming edges are layer 0; each node sits one
   layer below its sources (longest-path). Cycles are broken deterministically
   at the lowest id.
3. **Ordering** — within a layer, nodes keep declaration order, except that a
   node is placed next to its parent group's other members.
4. **Coordinates** — layers flow left-to-right with an 80-unit gap between
   layers and a 40-unit gap between rows in a layer; groups are laid out
   after their contents and then shifted to contain them.

The result is stable: equal inputs produce equal coordinates.

`POST /diagrams/parse` takes `{ "source": "..." }` (up to 100 000 characters)
and returns `{ "elements": [...] }` — the positioned diagram, ready to drop
onto the canvas — or, with **HTTP 422**,
`{ "errors": [{ "line": n, "code": "...", "message": "..." }] }`. The route
requires a session: the editor is authenticated, and parsing is real work.

### Element output

Elements come back in render order: group backgrounds first, then nodes,
then edges and their labels. Each carries a full canvas style object
(`stroke`, `fill`, `strokeWidth`, `opacity`, `fontFamily`, `fontSize`,
`textAlign`); named styles are merged first and explicit keys win (§6).

- **Groups** — `kind: "group"`, `type: "rectangle"`, the bounding box of
  every member plus `padding`, `text` = label, `groupId` = the group's own id.
- **Nodes** — `kind: "node"`, `type` from `shape` (`cylinder` renders as
  `rectangle`; the canvas has no cylinder shape) or `symbol` when `icon` is
  set, with `symbolId` and the catalog's `svg`, `text` = label, and `groupId`
  when the node belongs to a group.
- **Edges** — `kind: "edge"`, `type: "arrow"`, with `from`/`to` points and
  `fromId`/`toId` bindings to the endpoint nodes. A `bidirectional` edge is
  emitted as two opposed arrows, and `pattern` rides along as metadata — the
  v0.1 canvas draws solid lines only.
- **Edge labels** — `kind: "edge-label"`, a text element at the edge
  midpoint (canvas arrows do not draw text themselves).

Sizing mirrors the canvas measurement: `w = max(120, textWidth + 40)` and
`h = max(48, textHeight + 24)`, with glyph width `0.55 × fontSize`,
line height `1.4 × fontSize` and a default `fontSize` of 16.

## 10. Errors

Every diagnostic carries a line number and a stable code:

| Code        | Meaning                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------- |
| `E_SYNTAX`  | unexpected token, missing required field, or unknown key                                  |
| `E_DUP_ID`  | node/group/style id declared twice, a repeated key, or a second `in` for the same subject |
| `E_UNKNOWN` | edge endpoint, group, style, or icon not declared                                         |
| `E_CYCLE`   | group containment cycle                                                                   |
| `E_TYPE`    | value has the wrong type (e.g. `width: "tall"`, bad color, bad enum)                      |

Example:

```
node api API Gateway
edge api -> db            // E_UNKNOWN: db is not declared
```

reports `E_UNKNOWN` on line 2. The editor shows diagnostics inline and keeps
the last valid rendering on screen while the source is invalid.

## 11. Non-goals (v0.1)

- Coordinates or absolute positioning (see §8.3).
- Subgraphs as first-class layout units beyond nested groups.
- Conditional or templated definitions (`for` loops, includes).
- Runtime evaluation — the DSL is data, never code.
