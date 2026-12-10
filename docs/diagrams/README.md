# Diagrams

The part lifecycle was checked against `43fe7e3`. The optimizer pipeline, project comparison, sheet buying loop and worked example were checked against `4dd80de`. The remaining diagrams were drawn from `099d0f1`. Mermaid diagrams have `.mmd` source; re-render with `mmd2svg <name>.mmd`. The sheet example is a hand-drawn SVG physical layout.

- [Board request](board-request.svg): every field of a board problem, with types and defaults.
- [Board result](board-result.svg): plans, cuts, warnings and verification returned for boards.
- [Sheet request](sheet-request.svg): every field of a sheet problem, with types and defaults.
- [Sheet result](sheet-result.svg): sheet plans, placements and the recursive cut tree.
- [Project request and result](project-model.svg): how materials wrap board and sheet problems, and how shared stock pools are reported.
- [Library map](library-map.svg): the public functions, which call which, and the usual caller sequence.
- Optimizer pipeline: [overview](optimizer-pipeline.svg), [boards](optimizer-boards.svg), and [sheets](optimizer-sheets.svg), from validation to verification.
- [Project optimizer](optimizer-project.svg): how complete legacy and improved project runs are compared.
- [Shared stock pools](shared-pools.svg): how `optimizeProject` draws pools down in material order, then verifies them.
- Part lifecycle: [intake](part-lifecycle.svg) and [placement and verification](part-lifecycle-outcomes.svg), with outcomes and codes.
- [Sheet buying loop](sheet-buying-loop.svg): how the area-based pass picks each next sheet and when it stops; the sheets pipeline shows the legacy comparison.
- [Worked example](sheet-example.svg): scaled parts, kept offcuts and scrap for `vectors/sheet/basic-guillotine.json`; request and result are tabulated below.

| Sheet example request | Value |
|---|---|
| Parts | 2 sides 30 × 18 in; 2 shelves 24 × 18 in; 1 top 24 × 12 in |
| Sheet | 96 × 48 in; price 6500; owned 0 |
| Settings | Kerf 1/8 in; trim 1/2 in; minimum offcut 6 × 12 in; cheapest; grain locked |

| Result | Value |
|---|---|
| Plans | 1 sheet, 5 parts, no rotations |
| Cost | 6500 |
| Area | Used 2232 sq in; waste 2376 sq in |
| Offcuts | 3 kept |
| Verification | Valid, no warnings |
