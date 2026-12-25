# QR Sync Enrollment & Scanner Modal Audit

Summary: total=5 pass=5 fail=0

| Check | Seat | Status | Detail |
|---|---|---|---|
| qr_modal_dead_center_560px | @ui-dialogs | PASS | dlgRect=[634.5,161.5,560,660] center=(915,492) viewportCenter=(914.5,491.5) |
| qr_svg_square_and_quiet_zone | @ui-dialogs @ui-assets @orchestrator | PASS | qrRect=[1430,428,240,240] hasSvg=true qz=4 badge=true wasm={"size":73,"version":14,"mask":2,"hole_size":7,"has_center_hole":true} |
| qr_25_words_order_and_grid | @ui-dialogs @sync | PASS | wordCount=25 exactOrder=true |
| qr_7_states_and_copy_transition | @ui-dialogs @ui-motion | PASS | definedStates=7 seen=["ready","copied"] |
| qr_payload_contract_and_roundtrip | @sync @orchestrator @ui-dialogs | PASS | payloadValid=true encodedMatches=true exceptions=0 |
