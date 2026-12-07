# Icon licenses

Arcflow's symbol library contains both original artwork and references to
third-party icon packs. This file records, for every set, where the
artwork comes from and under what terms it may be used. The implementation
plan requires each vendor's license to be checked *before* a cloud set
ships (subtask 3.5), and the answers are recorded here.

**Last checked: 2026-12-07.**

## Sets drawn by Arcflow (original artwork)

These sets are written by hand as SVG markup in this repository. The
artwork is original, licensed under the repository's MIT license, and may
be modified freely.

| Set | Source file |
|---|---|
| Basics | `frontend/src/symbols/catalog.ts` |
| Flowchart | `frontend/src/symbols/flowchart.ts` |
| UML | `frontend/src/symbols/uml.ts` |
| ER | `frontend/src/symbols/er.ts` |
| AWS / Azure / Google Cloud / Kubernetes / Docker | `frontend/src/symbols/aws.ts`, `azure.ts`, `gcp.ts`, `kubernetes.ts`, `docker.ts` |

The cloud and architecture sets are **original glyphs drawn for Arcflow** —
no vendor icon file is copied, embedded or redistributed. The glyphs depict
generic architecture concepts (compute, storage, database, network,
containers, pods) and use brand-adjacent colours only so the section is
recognisable at a glance. Product names appear in labels and search tags as
nominative references ("works with X"), never as reproduced logos, and
nothing here implies endorsement by the vendors below.

## Why the cloud sets are original artwork

Each vendor publishes an official icon pack whose terms allow *diagram*
use but which is **not open content**: redistribution, modification and
embedding into other software are restricted. Baking those files into this
repository would give us distribution rights we do not have, so Arcflow
draws its own equivalents instead. (Subtask 3.6 additionally integrates
Iconify/Lucide, which ship with explicit open licenses recorded below.)

## Per-vendor terms checked for this phase

| Vendor | Official pack | Terms (summary) | Arcflow's position |
|---|---|---|---|
| Amazon Web Services | <https://aws.amazon.com/architecture/icons/> | The AWS Architecture Icons may be used by customers and partners to create architecture diagrams and related materials; the artwork itself stays Amazon's, must not be altered, and no other rights are granted. | Original glyphs; no AWS artwork in the repository. |
| Microsoft (Azure) | <https://learn.microsoft.com/en-us/azure/architecture/icons> | Microsoft permits using the Azure icons in architectural diagrams, training materials and documentation; other uses need explicit permission, and icons must not be cropped, rotated or recoloured. | Original glyphs; no Microsoft artwork in the repository. |
| Google Cloud | <https://cloud.google.com/icons> | Google publishes product icons for diagrams and technical documentation under Google's brand guidelines; trademark and brand rights remain with Google. | Original glyphs; no Google artwork in the repository. |
| CNCF (Kubernetes) | <https://github.com/cncf/artwork>, <https://cncf.io/brand-guidelines> | Kubernetes/CNCF logos are trademarks usable for project-related materials under the Linux Foundation trademark-usage policy; modification of the artwork is restricted. | Original glyphs; no CNCF artwork in the repository. |
| Docker | <https://docker.com/legal/brand-guidelines>, <https://docker.com/legal/trademark-guidelines> | Docker's marks and logo kit may only be used as permitted by Docker's trademark guidelines (referential use, no modification, no implied affiliation). | Original glyphs; no Docker artwork in the repository. |

If a future version decides to embed a vendor's official pack instead,
update this table with the exact pack version, the permission relied on,
and any attribution the vendor requires — do not ship a cloud set without
an entry here.

## Third-party sets (Phase 3.6)

| Set | Source | License | Status |
|---|---|---|---|
| Lucide | <https://lucide.dev> (npm `lucide`) | ISC License | Integrated in Phase 3.6: the icon data is loaded as a lazy chunk on first search and every icon becomes a `lucide/*` catalog symbol. `lucide` is listed in `frontend/package.json`; its ISC license text ships in `node_modules/lucide/LICENSE` and the package header. |
| Iconify | <https://iconify.design> (aggregates community sets; each set carries its own license, exposed by the API in `license` fields) | Varies per set | Not integrated — Lucide was the chosen provider for Phase 3.6 |

## Trademark notes

- "UML" is a trademark of the Object Management Group; Arcflow uses the
  term generically for the industry-standard diagram notation.
- All vendor names are trademarks of their respective owners; their use
  here is nominative (identifying which technology a symbol depicts).
