# Diagrams

Drawn from the code at `099d0f1`. Each SVG has a `.mmd` source beside it; after editing one, re-render it with `mmd2svg <name>.mmd`.

- [Board request](board-request.svg): every field of a board problem, with types and defaults.
- [Board result](board-result.svg): plans, cuts, warnings and verification returned for boards.
- [Sheet request](sheet-request.svg): every field of a sheet problem, with types and defaults.
- [Sheet result](sheet-result.svg): sheet plans, placements and the recursive cut tree.
- [Project request and result](project-model.svg): how materials wrap board and sheet problems, and how shared stock pools are reported.
- [Library map](library-map.svg): the public functions, which call which, and the usual caller sequence.
- [Optimizer pipeline](optimizer-pipeline.svg): from validation to a self-verified result, and where boards and sheets differ.
- [Shared stock pools](shared-pools.svg): how `optimizeProject` draws pools down in material order, then verifies them.
- [Part lifecycle](part-lifecycle.svg): how a part ends up dropped, skipped, placed or unplaced, and the codes each produces.
- [Sheet buying loop](sheet-buying-loop.svg): how the sheet optimizer picks each next sheet and when it stops.
- [Worked example](sheet-example.svg): request, cut tree and plan for `vectors/sheet/basic-guillotine.json`.
