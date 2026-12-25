# Frosted Glass Surface Hard Gate (https://cantseegravity.int.eli.gift/)

Summary: total=6 pass=5 fail=1

| Surface | Seat | Status | Detail | Ref |
|---|---|---|---|---|
| frosted_chat_bar_composer_card | @ui-composer @ui-assets @ui-shell | PASS | backdrop=blur(10px) bgAlpha=0.72 bdW=1px bdAlpha=0.08 rad=20px shadow=true | parity/css/stylesheets/live.css:2273-2285 |
| sidebar_frosted_glass | @ui-sidebar @ui-assets @ui-shell | PASS | backdrop=blur(18px) saturate(1.3) bgAlpha=0.48 bdW=0px bdAlpha=1 rad=0px shadow=false | parity/css/stylesheets/live.css:2252-2257 |
| tabstrip_frosted_glass | @tabstrip-port @ui-assets | PASS | backdrop=blur(22px) saturate(1.45) bgAlpha=0.82 bdW=0px bdAlpha=0.16 rad=0px shadow=false | parity/css/stylesheets/live.css:4680-4681 |
| account_menu_popover_glass | @ui-accounts @ui-menus | PASS | backdrop=blur(20px) saturate(1.6) bgAlpha=0.84 bdW=1px bdAlpha=0.14 rad=12px shadow=true | parity/css/stylesheets/live.css:245-261 |
| composer_model_picker_glass | @ui-menus @ui-modelpop | PASS | backdrop=blur(18px) saturate(1.35) bgAlpha=0.88 bdW=1px bdAlpha=0.14 rad=12px shadow=true | parity/css/stylesheets/live.css:245-261 |
| remote_trust_dialog_glass | @ui-shell @Main Worker | FAIL | selector not found: #csg-remote-hub-dialog, [data-testid="remote-trust-dialog"] | parity/dom/menus/07_search_modal.json + live.css:2273-2285 |
