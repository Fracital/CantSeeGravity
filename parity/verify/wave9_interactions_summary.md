# Wave-9 Interaction & Box-Model Audit (https://cantseegravity.int.eli.gift/)

Clicks: total=10 pass=10 fail=0
Box Model: total=13 pass=13 fail=0

## Click Audit
| Trigger | Seat | Status | Reason | Details |
| --- | --- | --- | --- | --- |
| create_new_project | @ui-sidebar @ui-shell | PASS | OK | popups=[menu] exp=null->true sbW=256->256 auxW=0->0 domDelta=463 exc=0 |
| composer_add_context | @ui-composer @ui-menus @ui-shell | PASS | OK | popups=[menu] exp=null->true sbW=256->256 auxW=0->0 domDelta=1266 exc=0 |
| composer_model_picker | @ui-menus @ui-modelpop @ui-shell | PASS | OK | popups=[menu] exp=null->true sbW=256->256 auxW=0->0 domDelta=2955 exc=0 |
| composer_mode_turbo | @ui-menus @ui-composer @ui-shell | PASS | OK | popups=[menu] exp=null->true sbW=256->256 auxW=0->0 domDelta=3675 exc=0 |
| app_logo_menu | @ui-menus @ctx-app @ui-shell | PASS | OK | popups=[menu] exp=null->true sbW=256->256 auxW=0->0 domDelta=3073 exc=0 |
| titlebar_more_actions | @ui-menus @ui-header @ui-shell | PASS | OK | popups=[menu] exp=false->true sbW=256->256 auxW=0->0 domDelta=798 exc=0 |
| sidebar_search | @ui-shortcuts @ui-shell | PASS | OK | popups=[csg-search-dialog] exp=null->null sbW=256->256 auxW=0->0 domDelta=1347 exc=0 |
| sidebar_toggle | @ui-sidebar @ui-shell | PASS | OK | popups=[] exp=true->false sbW=256->256 auxW=0->0 domDelta=2265 exc=0 |
| aux_panel_toggle | @ui-grid @ui-shell | PASS | OK | popups=[] exp=false->true sbW=256->256 auxW=0->1 domDelta=-1 exc=0 |
| pfp_account_dropdown | @ui-accounts @ui-sidebar | PASS | OK | popups=[agy-account-menu] exp=false->true sbW=256->256 auxW=0->0 domDelta=5277 exc=0 |

## Box-Model Audit
| Element | Seat | Ref | Status | Diffs |
| --- | --- | --- | --- | --- |
| nav_new_conversation | @ui-sidebar @ui-shell | computed_styles[14] | PASS | 0 |
| nav_automations | @ui-sidebar @ui-shell | computed_styles[20] | PASS | 0 |
| nav_plugins | @ui-sidebar @ui-shell | computed_styles[27] | PASS | 0 |
| sidebar_account_footer | @ui-accounts @ui-shell | live.css:3962-4090 | PASS | 0 |
| composer_card | @ui-composer @ui-shell | computed_styles[847] + live.css:2273-2285 | PASS | 0 |
| composer_input | @ui-composer @ui-shell | computed_styles[854] | PASS | 0 |
| composer_add_context | @ui-composer @ui-shell | computed_styles[858] + live.css:2321 | PASS | 0 |
| composer_model_btn | @ui-composer @ui-shell | computed_styles[865] | PASS | 0 |
| composer_turbo_btn | @ui-composer @ui-shell | computed_styles[871] | PASS | 0 |
| composer_send_btn | @ui-composer @ui-motion | computed_styles[879] + live.css:2319-2360 | PASS | 0 |
| sidebar_glass | @ui-assets @ui-shell | live.css:2252-2257 | PASS | 0 |
| tabstrip_glass | @ui-assets @tabstrip-port | live.css:4680-4681 | PASS | 0 |
| active_tab_underline_border | @tabstrip-port @ui-header | live.css:5331-5336 | PASS | 0 |
