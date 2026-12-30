/*
 * CantSeeGravity Composer Parity Extensions (mentions, connectors, voice/dictation, workspace settings).
 * Grounded in docs/checklist/feature_parity.json (composer-0001..composer-0212).
 * Zero hardcoded projects/conversations, zero idle timers, plain ASCII.
 */

export const COMPOSER_PARITY_ANCHORS = Object.freeze([
  {
    "id": "composer-0001",
    "testid": "",
    "artifact": "parity/dom/controls.json",
    "locator": "index 4 (24x24 at 206,209)",
    "feature": "Captured control: Archive conversation (button)"
  },
  {
    "id": "composer-0002",
    "testid": "",
    "artifact": "parity/dom/controls.json",
    "locator": "index 82 (28x28 at 1402,930)",
    "feature": "Captured control: Send message (button)"
  },
  {
    "id": "composer-0003",
    "testid": "",
    "artifact": "parity/dom/menus/04_new_conversation.json",
    "locator": "overlay",
    "feature": "Overlay surface: New conversation flow"
  },
  {
    "id": "composer-0004",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "id=09_composer_plus_menu",
    "feature": "Captured menu diff: Composer plus menu"
  },
  {
    "id": "composer-0005",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[3]",
    "feature": "Composer plus menu option: Add Context"
  },
  {
    "id": "composer-0006",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[5]",
    "feature": "Composer plus menu option: Files"
  },
  {
    "id": "composer-0007",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[6]",
    "feature": "Composer plus menu option: Folder"
  },
  {
    "id": "composer-0008",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[7]",
    "feature": "Composer plus menu option: Mentions"
  },
  {
    "id": "composer-0009",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[8]",
    "feature": "Composer plus menu option: Actions"
  },
  {
    "id": "composer-0010",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[9]",
    "feature": "Composer plus menu option: Browser"
  },
  {
    "id": "composer-0011",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[10]",
    "feature": "Composer plus menu option: Drive"
  },
  {
    "id": "composer-0012",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/09_composer_plus_menu.json",
    "locator": "diff.added[11]",
    "feature": "Composer plus menu option: Log in"
  },
  {
    "id": "composer-0013",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "id=11_workspace_picker",
    "feature": "Captured menu diff: Workspace picker"
  },
  {
    "id": "composer-0014",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[2]",
    "feature": "Workspace picker option: Search Projects"
  },
  {
    "id": "composer-0015",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[4]",
    "feature": "Workspace picker option: cantseegravity"
  },
  {
    "id": "composer-0016",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[5]",
    "feature": "Workspace picker option: Project Settings"
  },
  {
    "id": "composer-0017",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[6]",
    "feature": "Workspace picker option: vibeos"
  },
  {
    "id": "composer-0018",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[7]",
    "feature": "Workspace picker option: holyWisp"
  },
  {
    "id": "composer-0019",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[8]",
    "feature": "Workspace picker option: KrunkNative"
  },
  {
    "id": "composer-0020",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[9]",
    "feature": "Workspace picker option: powerMouse"
  },
  {
    "id": "composer-0021",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[10]",
    "feature": "Workspace picker option: infra"
  },
  {
    "id": "composer-0022",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[11]",
    "feature": "Workspace picker option: holt"
  },
  {
    "id": "composer-0023",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[12]",
    "feature": "Workspace picker option: fracital"
  },
  {
    "id": "composer-0024",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[13]",
    "feature": "Workspace picker option: kewl"
  },
  {
    "id": "composer-0025",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[14]",
    "feature": "Workspace picker option: poppytroppy"
  },
  {
    "id": "composer-0026",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[15]",
    "feature": "Workspace picker option: estrogen"
  },
  {
    "id": "composer-0027",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[16]",
    "feature": "Workspace picker option: wisp.baby"
  },
  {
    "id": "composer-0028",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[17]",
    "feature": "Workspace picker option: FlyingGorilla"
  },
  {
    "id": "composer-0029",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[18]",
    "feature": "Workspace picker option: abstractv2"
  },
  {
    "id": "composer-0030",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[19]",
    "feature": "Workspace picker option: website2"
  },
  {
    "id": "composer-0031",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[20]",
    "feature": "Workspace picker option: SystemYA"
  },
  {
    "id": "composer-0032",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[21]",
    "feature": "Workspace picker option: home"
  },
  {
    "id": "composer-0033",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[22]",
    "feature": "Workspace picker option: stompV1"
  },
  {
    "id": "composer-0034",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[23]",
    "feature": "Workspace picker option: cloaks-fracital"
  },
  {
    "id": "composer-0035",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[24]",
    "feature": "Workspace picker option: specifications"
  },
  {
    "id": "composer-0036",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[25]",
    "feature": "Workspace picker option: CLI Project"
  },
  {
    "id": "composer-0037",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[28]",
    "feature": "Workspace picker option: New Project"
  },
  {
    "id": "composer-0038",
    "testid": "",
    "artifact": "parity/dom/menus/diffs/11_workspace_picker.json",
    "locator": "diff.added[29]",
    "feature": "Workspace picker option: No Project"
  },
  {
    "id": "composer-0039",
    "testid": "",
    "artifact": "parity/screenshots/04_new_conversation.png",
    "locator": "full viewport PNG",
    "feature": "Visual parity baseline: 04_new_conversation.png"
  },
  {
    "id": "composer-0040",
    "testid": "",
    "artifact": "parity/screenshots/09_composer_plus_menu.png",
    "locator": "full viewport PNG",
    "feature": "Visual parity baseline: 09_composer_plus_menu.png"
  },
  {
    "id": "composer-0041",
    "testid": "",
    "artifact": "parity/screenshots/11_workspace_picker.png",
    "locator": "full viewport PNG",
    "feature": "Visual parity baseline: 11_workspace_picker.png"
  },
  {
    "id": "composer-0042",
    "testid": "attached-context-pill",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20370",
    "feature": "UI anchor: data-testid=\"attached-context-pill\""
  },
  {
    "id": "composer-0043",
    "testid": "attached-context-pill-remove",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20372",
    "feature": "UI anchor: data-testid=\"attached-context-pill-remove\""
  },
  {
    "id": "composer-0044",
    "testid": "chat-automation-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18111",
    "feature": "UI anchor: data-testid=\"chat-automation-card\""
  },
  {
    "id": "composer-0045",
    "testid": "chat-automation-card-enable",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18113",
    "feature": "UI anchor: data-testid=\"chat-automation-card-enable\""
  },
  {
    "id": "composer-0046",
    "testid": "chat-automation-card-enabled",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18114",
    "feature": "UI anchor: data-testid=\"chat-automation-card-enabled\""
  },
  {
    "id": "composer-0047",
    "testid": "chat-automation-card-open",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18112",
    "feature": "UI anchor: data-testid=\"chat-automation-card-open\""
  },
  {
    "id": "composer-0048",
    "testid": "chat-composer-attach-wrapper",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7640",
    "feature": "UI anchor: data-testid=\"chat-composer-attach-wrapper\""
  },
  {
    "id": "composer-0049",
    "testid": "chat-composer-attachment",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7645",
    "feature": "UI anchor: data-testid=\"chat-composer-attachment\""
  },
  {
    "id": "composer-0050",
    "testid": "chat-composer-attachment-preview",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7650",
    "feature": "UI anchor: data-testid=\"chat-composer-attachment-preview\""
  },
  {
    "id": "composer-0051",
    "testid": "chat-composer-attachment-remove",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7652",
    "feature": "UI anchor: data-testid=\"chat-composer-attachment-remove\""
  },
  {
    "id": "composer-0052",
    "testid": "chat-composer-attachment-retry",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7651",
    "feature": "UI anchor: data-testid=\"chat-composer-attachment-retry\""
  },
  {
    "id": "composer-0053",
    "testid": "chat-composer-attachments",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7645",
    "feature": "UI anchor: data-testid=\"chat-composer-attachments\""
  },
  {
    "id": "composer-0054",
    "testid": "chat-composer-attachments-disabled-notice",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7654",
    "feature": "UI anchor: data-testid=\"chat-composer-attachments-disabled-notice\""
  },
  {
    "id": "composer-0055",
    "testid": "chat-composer-context-files",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7642",
    "feature": "UI anchor: data-testid=\"chat-composer-context-files\""
  },
  {
    "id": "composer-0056",
    "testid": "chat-composer-context-folder",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7643",
    "feature": "UI anchor: data-testid=\"chat-composer-context-folder\""
  },
  {
    "id": "composer-0057",
    "testid": "chat-composer-context-mentions",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7643",
    "feature": "UI anchor: data-testid=\"chat-composer-context-mentions\""
  },
  {
    "id": "composer-0058",
    "testid": "chat-composer-dictation-error",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8336",
    "feature": "UI anchor: data-testid=\"chat-composer-dictation-error\""
  },
  {
    "id": "composer-0059",
    "testid": "chat-composer-dictation-error-dismiss",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8337",
    "feature": "UI anchor: data-testid=\"chat-composer-dictation-error-dismiss\""
  },
  {
    "id": "composer-0060",
    "testid": "chat-composer-dictation-finalizing",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7801",
    "feature": "UI anchor: data-testid=\"chat-composer-dictation-finalizing\""
  },
  {
    "id": "composer-0061",
    "testid": "chat-composer-error",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8334",
    "feature": "UI anchor: data-testid=\"chat-composer-error\""
  },
  {
    "id": "composer-0062",
    "testid": "chat-composer-folder-input",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7640",
    "feature": "UI anchor: data-testid=\"chat-composer-folder-input\""
  },
  {
    "id": "composer-0063",
    "testid": "chat-composer-media-error",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8335",
    "feature": "UI anchor: data-testid=\"chat-composer-media-error\""
  },
  {
    "id": "composer-0064",
    "testid": "chat-composer-media-error-dismiss",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8335",
    "feature": "UI anchor: data-testid=\"chat-composer-media-error-dismiss\""
  },
  {
    "id": "composer-0065",
    "testid": "chat-composer-mic",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7801",
    "feature": "UI anchor: data-testid=\"chat-composer-mic\""
  },
  {
    "id": "composer-0066",
    "testid": "chat-composer-queue-message",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7806",
    "feature": "UI anchor: data-testid=\"chat-composer-queue-message\""
  },
  {
    "id": "composer-0067",
    "testid": "chat-composer-retry",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8335",
    "feature": "UI anchor: data-testid=\"chat-composer-retry\""
  },
  {
    "id": "composer-0068",
    "testid": "chat-composer-send-wrapper",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8332",
    "feature": "UI anchor: data-testid=\"chat-composer-send-wrapper\""
  },
  {
    "id": "composer-0069",
    "testid": "chat-composer-split-send",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7804",
    "feature": "UI anchor: data-testid=\"chat-composer-split-send\""
  },
  {
    "id": "composer-0070",
    "testid": "chat-composer-zipping-folder",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7653",
    "feature": "UI anchor: data-testid=\"chat-composer-zipping-folder\""
  },
  {
    "id": "composer-0071",
    "testid": "chat-credential-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18119",
    "feature": "UI anchor: data-testid=\"chat-credential-card\""
  },
  {
    "id": "composer-0072",
    "testid": "chat-credential-card-action",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18121",
    "feature": "UI anchor: data-testid=\"chat-credential-card-action\""
  },
  {
    "id": "composer-0073",
    "testid": "chat-credential-card-hosts",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18120",
    "feature": "UI anchor: data-testid=\"chat-credential-card-hosts\""
  },
  {
    "id": "composer-0074",
    "testid": "chat-credential-card-scope",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L18120",
    "feature": "UI anchor: data-testid=\"chat-credential-card-scope\""
  },
  {
    "id": "composer-0075",
    "testid": "chat-mention-chip",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7821",
    "feature": "UI anchor: data-testid=\"chat-mention-chip\""
  },
  {
    "id": "composer-0076",
    "testid": "chat-mention-menu",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7814",
    "feature": "UI anchor: data-testid=\"chat-mention-menu\""
  },
  {
    "id": "composer-0077",
    "testid": "chat-mention-section-header",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L7815",
    "feature": "UI anchor: data-testid=\"chat-mention-section-header\""
  },
  {
    "id": "composer-0078",
    "testid": "composer-connector-row",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20466",
    "feature": "UI anchor: data-testid=\"composer-connector-row\""
  },
  {
    "id": "composer-0079",
    "testid": "composer-connector-sign-in",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20468",
    "feature": "UI anchor: data-testid=\"composer-connector-sign-in\""
  },
  {
    "id": "composer-0080",
    "testid": "composer-connectors-browse",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20471",
    "feature": "UI anchor: data-testid=\"composer-connectors-browse\""
  },
  {
    "id": "composer-0081",
    "testid": "composer-connectors-manage",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20472",
    "feature": "UI anchor: data-testid=\"composer-connectors-manage\""
  },
  {
    "id": "composer-0082",
    "testid": "composer-connectors-submenu",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20462",
    "feature": "UI anchor: data-testid=\"composer-connectors-submenu\""
  },
  {
    "id": "composer-0083",
    "testid": "conversation-archive-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20194",
    "feature": "UI anchor: data-testid=\"conversation-archive-button\""
  },
  {
    "id": "composer-0084",
    "testid": "conversation-battle-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19934",
    "feature": "UI anchor: data-testid=\"conversation-battle-icon\""
  },
  {
    "id": "composer-0085",
    "testid": "conversation-cloud-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20185",
    "feature": "UI anchor: data-testid=\"conversation-cloud-icon\""
  },
  {
    "id": "composer-0086",
    "testid": "conversation-delete-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20193",
    "feature": "UI anchor: data-testid=\"conversation-delete-button\""
  },
  {
    "id": "composer-0087",
    "testid": "conversation-hover-card-kind",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20155",
    "feature": "UI anchor: data-testid=\"conversation-hover-card-kind\""
  },
  {
    "id": "composer-0088",
    "testid": "conversation-hover-card-machine",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20154",
    "feature": "UI anchor: data-testid=\"conversation-hover-card-machine\""
  },
  {
    "id": "composer-0089",
    "testid": "conversation-hover-card-machine-name",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20154",
    "feature": "UI anchor: data-testid=\"conversation-hover-card-machine-name\""
  },
  {
    "id": "composer-0090",
    "testid": "conversation-hover-card-machine-offline",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20154",
    "feature": "UI anchor: data-testid=\"conversation-hover-card-machine-offline\""
  },
  {
    "id": "composer-0091",
    "testid": "conversation-kebab",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20148",
    "feature": "UI anchor: data-testid=\"conversation-kebab\""
  },
  {
    "id": "composer-0092",
    "testid": "conversation-list-sidebar",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20257",
    "feature": "UI anchor: data-testid=\"conversation-list-sidebar\""
  },
  {
    "id": "composer-0093",
    "testid": "conversation-navigator",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22239",
    "feature": "UI anchor: data-testid=\"conversation-navigator\""
  },
  {
    "id": "composer-0094",
    "testid": "conversation-navigator-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22244",
    "feature": "UI anchor: data-testid=\"conversation-navigator-card\""
  },
  {
    "id": "composer-0095",
    "testid": "conversation-navigator-group",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22239",
    "feature": "UI anchor: data-testid=\"conversation-navigator-group\""
  },
  {
    "id": "composer-0096",
    "testid": "conversation-navigator-group-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22239",
    "feature": "UI anchor: data-testid=\"conversation-navigator-group-card\""
  },
  {
    "id": "composer-0097",
    "testid": "conversation-navigator-group-card-header",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22240",
    "feature": "UI anchor: data-testid=\"conversation-navigator-group-card-header\""
  },
  {
    "id": "composer-0098",
    "testid": "conversation-navigator-turn",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L22249",
    "feature": "UI anchor: data-testid=\"conversation-navigator-turn\""
  },
  {
    "id": "composer-0099",
    "testid": "conversation-open-elsewhere-banner",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20494",
    "feature": "UI anchor: data-testid=\"conversation-open-elsewhere-banner\""
  },
  {
    "id": "composer-0100",
    "testid": "conversation-pin-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20195",
    "feature": "UI anchor: data-testid=\"conversation-pin-button\""
  },
  {
    "id": "composer-0101",
    "testid": "conversation-pinned-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19934",
    "feature": "UI anchor: data-testid=\"conversation-pinned-icon\""
  },
  {
    "id": "composer-0102",
    "testid": "conversation-pinned-indicator",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20198",
    "feature": "UI anchor: data-testid=\"conversation-pinned-indicator\""
  },
  {
    "id": "composer-0103",
    "testid": "conversation-remote-control-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20186",
    "feature": "UI anchor: data-testid=\"conversation-remote-control-icon\""
  },
  {
    "id": "composer-0104",
    "testid": "conversation-resolve-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20196",
    "feature": "UI anchor: data-testid=\"conversation-resolve-button\""
  },
  {
    "id": "composer-0105",
    "testid": "conversation-restore-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20194",
    "feature": "UI anchor: data-testid=\"conversation-restore-button\""
  },
  {
    "id": "composer-0106",
    "testid": "conversation-row-chat-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20190",
    "feature": "UI anchor: data-testid=\"conversation-row-chat-icon\""
  },
  {
    "id": "composer-0107",
    "testid": "conversation-row-draft",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20182",
    "feature": "UI anchor: data-testid=\"conversation-row-draft\""
  },
  {
    "id": "composer-0108",
    "testid": "conversation-scheduled-icon",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19934",
    "feature": "UI anchor: data-testid=\"conversation-scheduled-icon\""
  },
  {
    "id": "composer-0109",
    "testid": "conversation-snooze-badge",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20181",
    "feature": "UI anchor: data-testid=\"conversation-snooze-badge\""
  },
  {
    "id": "composer-0110",
    "testid": "conversation-snooze-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20165",
    "feature": "UI anchor: data-testid=\"conversation-snooze-button\""
  },
  {
    "id": "composer-0111",
    "testid": "conversation-telemetry-icon-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20122",
    "feature": "UI anchor: data-testid=\"conversation-telemetry-icon-button\""
  },
  {
    "id": "composer-0112",
    "testid": "conversation-telemetry-indicator",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20122",
    "feature": "UI anchor: data-testid=\"conversation-telemetry-indicator\""
  },
  {
    "id": "composer-0113",
    "testid": "conversation-telemetry-switch",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20134",
    "feature": "UI anchor: data-testid=\"conversation-telemetry-switch\""
  },
  {
    "id": "composer-0114",
    "testid": "conversation-telemetry-toggle-row",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20134",
    "feature": "UI anchor: data-testid=\"conversation-telemetry-toggle-row\""
  },
  {
    "id": "composer-0115",
    "testid": "conversation-unsnooze-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20196",
    "feature": "UI anchor: data-testid=\"conversation-unsnooze-button\""
  },
  {
    "id": "composer-0116",
    "testid": "conversation-view",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L6353",
    "feature": "UI anchor: data-testid=\"conversation-view\""
  },
  {
    "id": "composer-0117",
    "testid": "conversation-view-drag-tint",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L6353",
    "feature": "UI anchor: data-testid=\"conversation-view-drag-tint\""
  },
  {
    "id": "composer-0118",
    "testid": "conversations-palette-filter-badge",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19985",
    "feature": "UI anchor: data-testid=\"conversations-palette-filter-badge\""
  },
  {
    "id": "composer-0119",
    "testid": "conversations-palette-filter-trigger",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19985",
    "feature": "UI anchor: data-testid=\"conversations-palette-filter-trigger\""
  },
  {
    "id": "composer-0120",
    "testid": "dictation-languages-auto-pill",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14023",
    "feature": "UI anchor: data-testid=\"dictation-languages-auto-pill\""
  },
  {
    "id": "composer-0121",
    "testid": "dictation-languages-done",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14029",
    "feature": "UI anchor: data-testid=\"dictation-languages-done\""
  },
  {
    "id": "composer-0122",
    "testid": "dictation-languages-pills",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14023",
    "feature": "UI anchor: data-testid=\"dictation-languages-pills\""
  },
  {
    "id": "composer-0123",
    "testid": "dictation-languages-popover",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14028",
    "feature": "UI anchor: data-testid=\"dictation-languages-popover\""
  },
  {
    "id": "composer-0124",
    "testid": "dictation-languages-reset",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14281",
    "feature": "UI anchor: data-testid=\"dictation-languages-reset\""
  },
  {
    "id": "composer-0125",
    "testid": "dictation-languages-search-input",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14025",
    "feature": "UI anchor: data-testid=\"dictation-languages-search-input\""
  },
  {
    "id": "composer-0126",
    "testid": "dictation-languages-toggle",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14027",
    "feature": "UI anchor: data-testid=\"dictation-languages-toggle\""
  },
  {
    "id": "composer-0127",
    "testid": "dictation-native-audio-prompt",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20886",
    "feature": "UI anchor: data-testid=\"dictation-native-audio-prompt\""
  },
  {
    "id": "composer-0128",
    "testid": "dictation-native-audio-prompt-dismiss",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20886",
    "feature": "UI anchor: data-testid=\"dictation-native-audio-prompt-dismiss\""
  },
  {
    "id": "composer-0129",
    "testid": "dictation-native-audio-prompt-switch",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20887",
    "feature": "UI anchor: data-testid=\"dictation-native-audio-prompt-switch\""
  },
  {
    "id": "composer-0130",
    "testid": "dictation-settings-native-audio",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14283",
    "feature": "UI anchor: data-testid=\"dictation-settings-native-audio\""
  },
  {
    "id": "composer-0131",
    "testid": "input-box-bottom-toolbar",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L21095",
    "feature": "UI anchor: data-testid=\"input-box-bottom-toolbar\""
  },
  {
    "id": "composer-0132",
    "testid": "input-box-notification-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L19599",
    "feature": "UI anchor: data-testid=\"input-box-notification-card\""
  },
  {
    "id": "composer-0133",
    "testid": "input-box-notification-card-badge",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20503",
    "feature": "UI anchor: data-testid=\"input-box-notification-card-badge\""
  },
  {
    "id": "composer-0134",
    "testid": "input-box-notification-card-refresh",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20499",
    "feature": "UI anchor: data-testid=\"input-box-notification-card-refresh\""
  },
  {
    "id": "composer-0135",
    "testid": "mention-menu-footer",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8179",
    "feature": "UI anchor: data-testid=\"mention-menu-footer\""
  },
  {
    "id": "composer-0136",
    "testid": "mention-menu-searching-row",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L8179",
    "feature": "UI anchor: data-testid=\"mention-menu-searching-row\""
  },
  {
    "id": "composer-0137",
    "testid": "send-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L6348",
    "feature": "UI anchor: data-testid=\"send-button\""
  },
  {
    "id": "composer-0138",
    "testid": "send-button-loading",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20863",
    "feature": "UI anchor: data-testid=\"send-button-loading\""
  },
  {
    "id": "composer-0139",
    "testid": "send-button-pending",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20864",
    "feature": "UI anchor: data-testid=\"send-button-pending\""
  },
  {
    "id": "composer-0140",
    "testid": "voice-agent-message",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20987",
    "feature": "UI anchor: data-testid=\"voice-agent-message\""
  },
  {
    "id": "composer-0141",
    "testid": "voice-call-agent-mute",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20847",
    "feature": "UI anchor: data-testid=\"voice-call-agent-mute\""
  },
  {
    "id": "composer-0142",
    "testid": "voice-call-collapse",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20854",
    "feature": "UI anchor: data-testid=\"voice-call-collapse\""
  },
  {
    "id": "composer-0143",
    "testid": "voice-call-controls",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20853",
    "feature": "UI anchor: data-testid=\"voice-call-controls\""
  },
  {
    "id": "composer-0144",
    "testid": "voice-call-end",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20855",
    "feature": "UI anchor: data-testid=\"voice-call-end\""
  },
  {
    "id": "composer-0145",
    "testid": "voice-call-feedback",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17511",
    "feature": "UI anchor: data-testid=\"voice-call-feedback\""
  },
  {
    "id": "composer-0146",
    "testid": "voice-call-feedback-details",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17514",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-details\""
  },
  {
    "id": "composer-0147",
    "testid": "voice-call-feedback-down",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17514",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-down\""
  },
  {
    "id": "composer-0148",
    "testid": "voice-call-feedback-skip",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17517",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-skip\""
  },
  {
    "id": "composer-0149",
    "testid": "voice-call-feedback-submit",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17517",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-submit\""
  },
  {
    "id": "composer-0150",
    "testid": "voice-call-feedback-text",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17516",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-text\""
  },
  {
    "id": "composer-0151",
    "testid": "voice-call-feedback-thanks",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17511",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-thanks\""
  },
  {
    "id": "composer-0152",
    "testid": "voice-call-feedback-up",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17513",
    "feature": "UI anchor: data-testid=\"voice-call-feedback-up\""
  },
  {
    "id": "composer-0153",
    "testid": "voice-call-speed",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20850",
    "feature": "UI anchor: data-testid=\"voice-call-speed\""
  },
  {
    "id": "composer-0154",
    "testid": "voice-call-speed-gauge",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20851",
    "feature": "UI anchor: data-testid=\"voice-call-speed-gauge\""
  },
  {
    "id": "composer-0155",
    "testid": "voice-chat-marker",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17546",
    "feature": "UI anchor: data-testid=\"voice-chat-marker\""
  },
  {
    "id": "composer-0156",
    "testid": "voice-delete-recordings-cancel",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14290",
    "feature": "UI anchor: data-testid=\"voice-delete-recordings-cancel\""
  },
  {
    "id": "composer-0157",
    "testid": "voice-delete-recordings-confirm",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14291",
    "feature": "UI anchor: data-testid=\"voice-delete-recordings-confirm\""
  },
  {
    "id": "composer-0158",
    "testid": "voice-delete-recordings-modal",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14290",
    "feature": "UI anchor: data-testid=\"voice-delete-recordings-modal\""
  },
  {
    "id": "composer-0159",
    "testid": "voice-dock",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23477",
    "feature": "UI anchor: data-testid=\"voice-dock\""
  },
  {
    "id": "composer-0160",
    "testid": "voice-dock-compose",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23481",
    "feature": "UI anchor: data-testid=\"voice-dock-compose\""
  },
  {
    "id": "composer-0161",
    "testid": "voice-dock-composer",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23481",
    "feature": "UI anchor: data-testid=\"voice-dock-composer\""
  },
  {
    "id": "composer-0162",
    "testid": "voice-dock-end",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23491",
    "feature": "UI anchor: data-testid=\"voice-dock-end\""
  },
  {
    "id": "composer-0163",
    "testid": "voice-dock-input",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23484",
    "feature": "UI anchor: data-testid=\"voice-dock-input\""
  },
  {
    "id": "composer-0164",
    "testid": "voice-dock-mute",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23491",
    "feature": "UI anchor: data-testid=\"voice-dock-mute\""
  },
  {
    "id": "composer-0165",
    "testid": "voice-dock-open",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23489",
    "feature": "UI anchor: data-testid=\"voice-dock-open\""
  },
  {
    "id": "composer-0166",
    "testid": "voice-dock-send",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L23485",
    "feature": "UI anchor: data-testid=\"voice-dock-send\""
  },
  {
    "id": "composer-0167",
    "testid": "voice-end-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20822",
    "feature": "UI anchor: data-testid=\"voice-end-button\""
  },
  {
    "id": "composer-0168",
    "testid": "voice-error-tip",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20826",
    "feature": "UI anchor: data-testid=\"voice-error-tip\""
  },
  {
    "id": "composer-0169",
    "testid": "voice-link-status",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20788",
    "feature": "UI anchor: data-testid=\"voice-link-status\""
  },
  {
    "id": "composer-0170",
    "testid": "voice-live-pill",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20821",
    "feature": "UI anchor: data-testid=\"voice-live-pill\""
  },
  {
    "id": "composer-0171",
    "testid": "voice-mic-switched",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20804",
    "feature": "UI anchor: data-testid=\"voice-mic-switched\""
  },
  {
    "id": "composer-0172",
    "testid": "voice-mic-warning",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20800",
    "feature": "UI anchor: data-testid=\"voice-mic-warning\""
  },
  {
    "id": "composer-0173",
    "testid": "voice-mic-warning-dismiss",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20803",
    "feature": "UI anchor: data-testid=\"voice-mic-warning-dismiss\""
  },
  {
    "id": "composer-0174",
    "testid": "voice-mic-warning-reconnect",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20802",
    "feature": "UI anchor: data-testid=\"voice-mic-warning-reconnect\""
  },
  {
    "id": "composer-0175",
    "testid": "voice-mic-warning-switch",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20800",
    "feature": "UI anchor: data-testid=\"voice-mic-warning-switch\""
  },
  {
    "id": "composer-0176",
    "testid": "voice-mute-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20833",
    "feature": "UI anchor: data-testid=\"voice-mute-button\""
  },
  {
    "id": "composer-0177",
    "testid": "voice-open-settings",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20826",
    "feature": "UI anchor: data-testid=\"voice-open-settings\""
  },
  {
    "id": "composer-0178",
    "testid": "voice-picker",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14240",
    "feature": "UI anchor: data-testid=\"voice-picker\""
  },
  {
    "id": "composer-0179",
    "testid": "voice-picker-close",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14250",
    "feature": "UI anchor: data-testid=\"voice-picker-close\""
  },
  {
    "id": "composer-0180",
    "testid": "voice-picker-name",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14252",
    "feature": "UI anchor: data-testid=\"voice-picker-name\""
  },
  {
    "id": "composer-0181",
    "testid": "voice-picker-settings-link",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14248",
    "feature": "UI anchor: data-testid=\"voice-picker-settings-link\""
  },
  {
    "id": "composer-0182",
    "testid": "voice-picker-use",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14254",
    "feature": "UI anchor: data-testid=\"voice-picker-use\""
  },
  {
    "id": "composer-0183",
    "testid": "voice-reload",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20827",
    "feature": "UI anchor: data-testid=\"voice-reload\""
  },
  {
    "id": "composer-0184",
    "testid": "voice-settings-change",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14276",
    "feature": "UI anchor: data-testid=\"voice-settings-change\""
  },
  {
    "id": "composer-0185",
    "testid": "voice-settings-delete-recordings",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14289",
    "feature": "UI anchor: data-testid=\"voice-settings-delete-recordings\""
  },
  {
    "id": "composer-0186",
    "testid": "voice-settings-dictation-languages",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14280",
    "feature": "UI anchor: data-testid=\"voice-settings-dictation-languages\""
  },
  {
    "id": "composer-0187",
    "testid": "voice-settings-mic",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14278",
    "feature": "UI anchor: data-testid=\"voice-settings-mic\""
  },
  {
    "id": "composer-0188",
    "testid": "voice-settings-name",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14276",
    "feature": "UI anchor: data-testid=\"voice-settings-name\""
  },
  {
    "id": "composer-0189",
    "testid": "voice-settings-record-audio",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14285",
    "feature": "UI anchor: data-testid=\"voice-settings-record-audio\""
  },
  {
    "id": "composer-0190",
    "testid": "voice-settings-recordings",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L14289",
    "feature": "UI anchor: data-testid=\"voice-settings-recordings\""
  },
  {
    "id": "composer-0191",
    "testid": "voice-speaking-glow",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20993",
    "feature": "UI anchor: data-testid=\"voice-speaking-glow\""
  },
  {
    "id": "composer-0192",
    "testid": "voice-speed-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20840",
    "feature": "UI anchor: data-testid=\"voice-speed-button\""
  },
  {
    "id": "composer-0193",
    "testid": "voice-speed-dot",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20836",
    "feature": "UI anchor: data-testid=\"voice-speed-dot\""
  },
  {
    "id": "composer-0194",
    "testid": "voice-speed-fill",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20836",
    "feature": "UI anchor: data-testid=\"voice-speed-fill\""
  },
  {
    "id": "composer-0195",
    "testid": "voice-speed-gauge",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20842",
    "feature": "UI anchor: data-testid=\"voice-speed-gauge\""
  },
  {
    "id": "composer-0196",
    "testid": "voice-speed-panel",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20835",
    "feature": "UI anchor: data-testid=\"voice-speed-panel\""
  },
  {
    "id": "composer-0197",
    "testid": "voice-speed-readout",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20838",
    "feature": "UI anchor: data-testid=\"voice-speed-readout\""
  },
  {
    "id": "composer-0198",
    "testid": "voice-speed-reveal",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20821",
    "feature": "UI anchor: data-testid=\"voice-speed-reveal\""
  },
  {
    "id": "composer-0199",
    "testid": "voice-speed-slider",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20837",
    "feature": "UI anchor: data-testid=\"voice-speed-slider\""
  },
  {
    "id": "composer-0200",
    "testid": "voice-speed-thumb",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20837",
    "feature": "UI anchor: data-testid=\"voice-speed-thumb\""
  },
  {
    "id": "composer-0201",
    "testid": "voice-speed-track",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20835",
    "feature": "UI anchor: data-testid=\"voice-speed-track\""
  },
  {
    "id": "composer-0202",
    "testid": "voice-speed-value",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20842",
    "feature": "UI anchor: data-testid=\"voice-speed-value\""
  },
  {
    "id": "composer-0203",
    "testid": "voice-start-button",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20823",
    "feature": "UI anchor: data-testid=\"voice-start-button\""
  },
  {
    "id": "composer-0204",
    "testid": "voice-status-slot",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20845",
    "feature": "UI anchor: data-testid=\"voice-status-slot\""
  },
  {
    "id": "composer-0205",
    "testid": "voice-teleprompter-slot",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L21018",
    "feature": "UI anchor: data-testid=\"voice-teleprompter-slot\""
  },
  {
    "id": "composer-0206",
    "testid": "voice-transcript-card",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17549",
    "feature": "UI anchor: data-testid=\"voice-transcript-card\""
  },
  {
    "id": "composer-0207",
    "testid": "voice-transcript-summary",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17551",
    "feature": "UI anchor: data-testid=\"voice-transcript-summary\""
  },
  {
    "id": "composer-0208",
    "testid": "voice-transcript-summary-lead",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17551",
    "feature": "UI anchor: data-testid=\"voice-transcript-summary-lead\""
  },
  {
    "id": "composer-0209",
    "testid": "voice-transcript-summary-pending",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17552",
    "feature": "UI anchor: data-testid=\"voice-transcript-summary-pending\""
  },
  {
    "id": "composer-0210",
    "testid": "voice-transcript-summary-point",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L17552",
    "feature": "UI anchor: data-testid=\"voice-transcript-summary-point\""
  },
  {
    "id": "composer-0211",
    "testid": "voice-try-again",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20828",
    "feature": "UI anchor: data-testid=\"voice-try-again\""
  },
  {
    "id": "composer-0212",
    "testid": "voice-user-message",
    "artifact": "parity/reverse/bundles/main.js",
    "locator": "L20987",
    "feature": "UI anchor: data-testid=\"voice-user-message\""
  }
]);

export class CsgComposerVoiceDock {
  constructor(hostEl) {
    this.hostEl = hostEl;
    this.state = { callOpen: false, muted: false, agentMuted: false, speed: 1.0, dictationOpen: false, language: 'auto', connectors: [] };
    this._nemotronPill = null;
  }
  setVoiceState(patch = {}) {
    Object.assign(this.state, patch);
    if (this.hostEl) {
      const muteBtn = typeof this.hostEl.querySelector === 'function'
        ? this.hostEl.querySelector('[data-testid="voice-mute-button"], [data-testid="voice-dock-mute"]')
        : null;
      if (muteBtn && typeof muteBtn.setAttribute === 'function') {
        muteBtn.setAttribute('aria-pressed', String(Boolean(this.state.muted)));
      }
      const speedBtn = typeof this.hostEl.querySelector === 'function'
        ? this.hostEl.querySelector('[data-testid="voice-speed-button"]')
        : null;
      if (speedBtn && typeof speedBtn.setAttribute === 'function') {
        speedBtn.setAttribute('aria-label', 'Playback speed ' + String(this.state.speed) + 'x');
      }
      const dock = typeof this.hostEl.querySelector === 'function'
        ? this.hostEl.querySelector('[data-testid="voice-dock"]')
        : null;
      if (dock) {
        dock.hidden = !this.state.callOpen;
      }
    }
    return this.state;
  }
  toggleCall() { return this.setVoiceState({ callOpen: !this.state.callOpen }); }
  toggleMute() { return this.setVoiceState({ muted: !this.state.muted }); }
  setSpeed(v) { return this.setVoiceState({ speed: Number(v) || 1.0 }); }
  setConnectors(list = []) {
    this.state.connectors = Array.isArray(list) ? list.slice() : [];
    return this.state.connectors;
  }
  attachNemotronVoice(agentOrOpts = {}) {
    this.detachNemotronVoice();
    this._nemotronPill = mountNemotronVoicePill(this.hostEl, agentOrOpts);
    return this._nemotronPill;
  }
  detachNemotronVoice() {
    if (this._nemotronPill && typeof this._nemotronPill.destroy === 'function') {
      this._nemotronPill.destroy();
    }
    this._nemotronPill = null;
  }
}

export function formatVoicePillText(snapshot) {
  const snap = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const cfg = snap.config && typeof snap.config === 'object' ? snap.config : {};
  const wakePhrase = typeof cfg.wakePhrase === 'string' && cfg.wakePhrase.trim() ? cfg.wakePhrase.trim() : 'hey agent';
  const stopPhrase = typeof cfg.stopPhrase === 'string' && cfg.stopPhrase.trim() ? cfg.stopPhrase.trim() : 'green apple';
  const st = String(snap.state || 'idle');
  if (st === 'capturing_command') {
    const preview = typeof snap.interimTranscript === 'string' ? snap.interimTranscript.trim() : '';
    if (preview) {
      const clipped = preview.length > 36 ? preview.slice(0, 33) + '...' : preview;
      return 'Capturing: "' + clipped + '" (say ' + stopPhrase + ')';
    }
    return 'Capturing... say ' + stopPhrase;
  }
  if (st === 'listening_wake') {
    return 'Listening: ' + wakePhrase;
  }
  if (cfg.enabled === false) {
    return 'Voice off';
  }
  return 'Voice: ' + wakePhrase;
}

export function mountNemotronVoicePill(hostEl, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const agent = typeof opts.subscribe === 'function'
    ? opts
    : opts.agent || (typeof window !== 'undefined' && window.CSGNemotronVoice ? window.CSGNemotronVoice : null);
  const doc = opts.document || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!hostEl || !doc || typeof doc.createElement !== 'function') {
    return { element: null, update() {}, destroy() {} };
  }

  if (doc.head && typeof doc.querySelector === 'function' && !doc.querySelector('style[data-csg-role="voice-pill-style"]')) {
    const st = doc.createElement('style');
    if (st.dataset) st.dataset.csgRole = 'voice-pill-style';
    else if (typeof st.setAttribute === 'function') st.setAttribute('data-csg-role', 'voice-pill-style');
    st.textContent =
      '@keyframes csgVoicePillPulse{0%,100%{opacity:1;transform:scale(1);}50%{opacity:0.45;transform:scale(0.82);}}' +
      '.csg-voice-live-pill[data-voice-state="listening_wake"] .csg-voice-pill-dot{animation:csgVoicePillPulse 1.8s ease-in-out infinite;}' +
      '.csg-voice-live-pill[data-voice-state="capturing_command"] .csg-voice-pill-dot{animation:csgVoicePillPulse 0.9s ease-in-out infinite;}' +
      '@media (prefers-reduced-motion:reduce){.csg-voice-live-pill .csg-voice-pill-dot,.csg-voice-live-pill .csg-voice-rms-fill{animation:none !important;transition:none !important;}}';
    if (typeof doc.head.appendChild === 'function') doc.head.appendChild(st);
  }

  let pill = typeof hostEl.querySelector === 'function'
    ? hostEl.querySelector('[data-testid="voice-live-pill"]')
    : null;
  let created = false;
  if (!pill) {
    pill = doc.createElement('button');
    pill.type = 'button';
    pill.className = 'csg-voice-live-pill';
    pill.setAttribute('data-testid', 'voice-live-pill');
    pill.setAttribute('aria-label', 'Toggle Nemotron voice listening');
    pill.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;font-size:11px;line-height:18px;border:1px solid rgba(128,128,128,0.28);background:transparent;color:inherit;cursor:pointer;';
    created = true;
  }

  const dot = doc.createElement('span');
  dot.className = 'csg-voice-pill-dot';
  dot.setAttribute('data-voice-pill-dot', '1');
  dot.style.cssText = 'width:6px;height:6px;border-radius:999px;background:#6b7280;flex-shrink:0;';

  const label = doc.createElement('span');
  label.className = 'csg-voice-pill-label';
  label.setAttribute('data-voice-pill-label', '1');

  const rmsTrack = doc.createElement('span');
  rmsTrack.className = 'csg-voice-rms-bar';
  rmsTrack.setAttribute('data-voice-rms-bar', '1');
  rmsTrack.style.cssText = 'display:inline-block;width:28px;height:4px;border-radius:999px;background:rgba(128,128,128,0.25);overflow:hidden;flex-shrink:0;';

  const rmsFill = doc.createElement('span');
  rmsFill.className = 'csg-voice-rms-fill';
  rmsFill.setAttribute('data-voice-rms-fill', '1');
  rmsFill.style.cssText = 'display:block;height:100%;width:0%;background:#22c55e;transition:width 80ms linear;';
  rmsTrack.appendChild(rmsFill);

  if (typeof pill.replaceChildren === 'function') {
    pill.replaceChildren(dot, label, rmsTrack);
  } else {
    if (Array.isArray(pill.children)) pill.children.length = 0;
    pill.appendChild(dot);
    pill.appendChild(label);
    pill.appendChild(rmsTrack);
  }

  if (created && typeof hostEl.appendChild === 'function') {
    hostEl.appendChild(pill);
  }

  const onToggleClick = () => {
    if (agent && typeof agent.toggle === 'function') {
      void agent.toggle();
    }
  };
  if (typeof pill.addEventListener === 'function') {
    pill.addEventListener('click', onToggleClick);
  }

  function update(snapshot) {
    const snap = snapshot && typeof snapshot === 'object' ? snapshot : {};
    const st = String(snap.state || 'idle');
    const rms = Math.max(0, Math.min(100, Math.round(Number(snap.rmsLevel) || 0)));
    label.textContent = formatVoicePillText(snap);
    if (typeof pill.setAttribute === 'function') {
      pill.setAttribute('data-voice-state', st);
      pill.setAttribute('aria-pressed', String(st === 'listening_wake' || st === 'capturing_command'));
    }
    if (dot.style) {
      dot.style.background = st === 'capturing_command'
        ? '#ef4444'
        : st === 'listening_wake'
          ? '#22c55e'
          : '#6b7280';
    }
    if (rmsFill.style) {
      rmsFill.style.width = String(rms) + '%';
    }
  }

  let unsubscribe = null;
  if (agent && typeof agent.subscribe === 'function') {
    unsubscribe = agent.subscribe(update);
  } else {
    update(agent && typeof agent.getState === 'function' ? agent.getState() : { state: 'idle' });
  }

  return {
    element: pill,
    update,
    destroy() {
      if (typeof unsubscribe === 'function') unsubscribe();
      if (typeof pill.removeEventListener === 'function') {
        pill.removeEventListener('click', onToggleClick);
      }
      if (created && typeof pill.remove === 'function') {
        pill.remove();
      }
    }
  };
}

export function findParityAnchor(rowIdOrTestid) {
  return COMPOSER_PARITY_ANCHORS.find((a) => a.id === rowIdOrTestid || (a.testid && a.testid === rowIdOrTestid)) || null;
}
