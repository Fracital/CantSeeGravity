/*
 * Real Swarm UI panel wired to live GET /api/swarm?id=<cid>&board_limit=50.
 *
 * Exposes window.csgRenderSwarmPanel(hostEl, conversationId, options) for
 * #aux-side-panel and sidecar://swarm/swarm_board/ ("Open the Swarm UI").
 *
 * Non-destructive polling: preserves active tab, Board search input DOM node/focus/selection,
 * scrollTop, guards overlapping fetches with AbortController + epoch, auto-tears down when
 * unmounted (hostEl.isConnected === false), and preserves valid state on malformed/non-200 replies.
 *
 * Plain ASCII only, zero npm packages, zero unmodeled static id/data-testid literals.
 */

const SVG_CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>';
const SWARM_BOARD_ICON_URI = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MDAiIGhlaWdodD0iNjAwIiB2aWV3Qm94PSI0IDMuNSAyMCAyMCIgc2hhcGUtcmVuZGVyaW5nPSJjcmlzcEVkZ2VzIj48dGl0bGU+c3dhcm08L3RpdGxlPjxyZWN0IHg9IjkiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTAiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxNiIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjciIHk9IjExIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iOCIgeT0iMTEiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEwIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjExIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEyIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjEzIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjE0IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjE1IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE4IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iNyIgeT0iMTIiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI4IiB5PSIxMiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZmVmNWNkIi8+PHJlY3QgeD0iMTAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTciIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTgiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSI3IiB5PSIxMyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjgiIHk9IjEzIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRkZGRkZGIi8+PHJlY3QgeD0iOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxOCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjciIHk9IjE0IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOCIgeT0iMTQiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSI5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjExIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEzIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE0IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE4IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDI1NSwxMjgsMTUwLDAuMzUpIi8+PHJlY3QgeD0iNyIgeT0iMTUiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMjU1LDEyOCwxNTAsMC41NSkiLz48cmVjdCB4PSI4IiB5PSIxNSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTEiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTIiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTMiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTQiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTciIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTgiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjgiIHk9IjE2IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxMyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjgiIHk9IjE3IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iOSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI5IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEwIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjExIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEyIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEzIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE0IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE1IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE2IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjkiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNFNDU2NkEiLz48cmVjdCB4PSIxMCIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0Y3Q0U1QiIvPjxyZWN0IHg9IjExIiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjQzk4QTJCIi8+PHJlY3QgeD0iMTIiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxMyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTUiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNiIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iNyIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI4IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE3IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSI2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMjAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIyMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iMjAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIyMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI2IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE5IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjE4IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNyIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI5IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEwIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjExIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEyIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEzIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE1IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE2IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIxIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNDOThBMkIiLz48cmVjdCB4PSI4IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRjdDRTVCIi8+PHJlY3QgeD0iNyIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxMSIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxNyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjE5IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxOSIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjIwIiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PC9zdmc+Cg==";
const SVG_SWARM = `<span class="flex" style="width:16px;height:16px;"><img src="${SWARM_BOARD_ICON_URI}" alt="" class="w-full h-full rounded-sm object-contain" /></span>`;

const SWARM_TAB_ORDER = ["overview", "board", "members", "graph"];
const SWARM_PANEL_AB_KEY = "swarm-panel";
export const SWARM_PANEL_SURFACE_ID = 32;

export function shouldUseCustomSwarmPanel() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(
      applier &&
      typeof applier.shouldUseCustom === "function" &&
      applier.shouldUseCustom(SWARM_PANEL_AB_KEY)
    );
  } catch {
    return false;
  }
}

export function resolveSwarmPanelMode() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (applier && typeof applier.getMode === "function") {
      const m = applier.getMode(SWARM_PANEL_AB_KEY);
      if (m === "custom" || m === "js") return m;
    }
  } catch {}
  return shouldUseCustomSwarmPanel() ? "custom" : "js";
}

function resolveSwarmSurfaceId(options = {}) {
  if (options && Number.isInteger(Number(options.surfaceId)) && Number(options.surfaceId) > 0) {
    return Number(options.surfaceId);
  }
  if (typeof window !== "undefined") {
    const applier = window.CSGVdomApplier;
    const fromApplier = applier && applier.SURFACE_IDS
      ? (applier.SURFACE_IDS.swarmPanel ?? applier.SURFACE_IDS["swarm-panel"] ?? applier.SURFACE_IDS.swarm_panel)
      : undefined;
    if (fromApplier != null && Number.isInteger(Number(fromApplier)) && Number(fromApplier) > 0) {
      return Number(fromApplier);
    }
    const fromWin = window.CSG_SWARM_PANEL_SURFACE_ID;
    if (fromWin != null && Number.isInteger(Number(fromWin)) && Number(fromWin) > 0) {
      return Number(fromWin);
    }
  }
  return SWARM_PANEL_SURFACE_ID;
}

const J2W_SWARM_NODE = Object.freeze({
  filter: 741,
  refresh: 742,
  memberSelect: 743
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_INPUT = 1 << 2;

function dispatchSwarmJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function resolveApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase =
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    "";
  return winBase ? winBase.replace(/\/+$/, "") : "";
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function isValidSwarmPayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (typeof data.ok === "boolean" && !data.ok) return false;
  if (data.active === false) return true;
  if (data.members !== undefined && typeof data.members !== "object") return false;
  if (data.board !== undefined && !Array.isArray(data.board)) return false;
  return Boolean(data.active === true || data.members || data.plan || Array.isArray(data.board));
}

function normalizeMemberState(m) {
  const wake = String(m?.wake_mode || m?.state || m?.status || "").toLowerCase();
  const phase = String(m?.phase || m?.desired_state || "").toLowerCase();
  if (phase === "killed" || wake === "killed") return "killed";
  if (phase === "stopped" || wake === "stopped") return "stopped";
  if (wake === "working" || wake === "running" || phase === "working" || m?.running === true) return "working";
  if (wake === "waiting" || wake === "parked" || phase === "running") return "waiting";
  return "waiting";
}

function extractMembersArray(data) {
  let raw = [];
  if (Array.isArray(data?.members)) {
    raw = data.members;
  } else if (Array.isArray(data?.members?.members)) {
    raw = data.members.members;
  } else if (data?.members?.members && typeof data.members.members === "object") {
    raw = data.members.members;
  } else if (Array.isArray(data?.members?.roster)) {
    raw = data.members.roster;
  } else if (data?.members?.roster && typeof data.members.roster === "object") {
    raw = data.members.roster;
  } else if (data?.members && typeof data.members === "object") {
    raw = data.members;
  } else if (Array.isArray(data?.swarm?.members)) {
    raw = data.swarm.members;
  } else if (data?.swarm?.members && typeof data.swarm.members === "object") {
    raw = data.swarm.members;
  }
  const mapEntry = (name, m) => ({
    name: String(name || m?.name || m?.id || "worker"),
    state: normalizeMemberState(m),
    model: String(m?.applied_model || m?.desired_model || m?.model || ""),
    role: String(m?.role || "worker"),
    conversationId: String(m?.conversation_id || m?.conversationId || ""),
    lastPostSeq: m?.last_post_seq ?? m?.lastPostSeq ?? null
  });
  const result = Array.isArray(raw)
    ? raw
        .filter((m) => m && typeof m === "object")
        .map((m) => mapEntry(m.name || m.id || "worker", m))
    : Object.entries(raw)
        .filter(([, m]) => m && typeof m === "object" && !Array.isArray(m))
        .map(([name, m]) => mapEntry(name, m));

  if (result.length > 0) return result;

  /* Fallback if backend members.json exceeded buffer cap: derive roster from overview subagents, plan.tasks, or board */
  const subItems = Array.isArray(data?.subagents)
    ? data.subagents
    : (Array.isArray(data?.subagents?.items) ? data.subagents.items : []);
  if (subItems.length > 0) {
    return subItems
      .filter((s) => s && typeof s === "object")
      .map((s) => mapEntry(s.role || s.name || s.id || "worker", {
        ...s,
        conversation_id: s.id || s.conversation_id || "",
        state: s.state || s.status || "waiting"
      }));
  }

  const seen = new Map();
  const tasksMap = data?.plan?.tasks && typeof data.plan.tasks === "object" ? data.plan.tasks : null;
  if (tasksMap) {
    for (const key of Object.keys(tasksMap)) {
      if (!key || key === "coordinator") continue;
      seen.set(key, mapEntry(key, { role: "worker", state: "waiting" }));
    }
  }
  const boardArr = Array.isArray(data?.board) ? data.board : [];
  for (const msg of boardArr) {
    const ag = msg && typeof msg.agent === "string" ? msg.agent.trim() : "";
    if (!ag || ag === "coordinator") continue;
    const prev = seen.get(ag);
    const seq = msg.seq ?? null;
    if (prev) {
      if (seq !== null) prev.lastPostSeq = seq;
    } else {
      seen.set(ag, mapEntry(ag, { role: "worker", state: "waiting", last_post_seq: seq }));
    }
  }
  return Array.from(seen.values());
}

function resolveRunningCount(data, members) {
  const workingLen = members.filter((m) => m.state === "working").length;
  const rawCount = data?.running_count;
  if (rawCount !== undefined && rawCount !== null && rawCount !== "") {
    const n = Number(rawCount);
    if (Number.isFinite(n) && n >= 0) return Math.max(workingLen, Math.floor(n));
  }
  return workingLen;
}

function resolveMembersCount(data, members) {
  const rawCount = data?.members_count;
  if (rawCount !== undefined && rawCount !== null && rawCount !== "") {
    const n = Number(rawCount);
    if (Number.isFinite(n) && n >= 0) return Math.max(members.length, Math.floor(n));
  }
  return members.length;
}

function latestBoardByAgent(board) {
  const map = new Map();
  for (const msg of board) {
    if (!msg || !msg.agent) continue;
    const prev = map.get(msg.agent);
    if (!prev || Number(msg.seq || 0) >= Number(prev.seq || 0)) {
      map.set(msg.agent, msg);
    }
  }
  return map;
}

function renderMiniSpinner() {
  return (
    '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width:16px;height:16px;grid-template-columns:repeat(2,4px);gap:2px;">' +
    '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out 0s infinite agentStateDot;"></span>' +
    '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -1.05s infinite agentStateDot;"></span>' +
    '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -0.35s infinite agentStateDot;"></span>' +
    '<span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -0.7s infinite agentStateDot;"></span>' +
    "</span>"
  );
}

function renderOverviewTab({ data, members, board, showAllRunning }) {
  const plan = data?.plan || {};
  const goalTitle = plan?.goal?.title || data?.members?.title || "Active Swarm";
  const goalLine = plan?.goal?.line || "";
  const tasksMap = plan?.tasks && typeof plan.tasks === "object" ? plan.tasks : {};
  const latestMap = latestBoardByAgent(board);

  const running = members.filter((m) => m.state === "working");
  const waiting = members.filter((m) => m.state === "waiting");
  const runningCount = resolveRunningCount(data, members);
  const visibleRunning = showAllRunning ? running : running.slice(0, 5);
  const moreCount = Math.max(0, running.length - visibleRunning.length);

  const totalTasks = Math.max(Object.keys(tasksMap).length, members.length, runningCount);
  const doneCount = members.filter((m) => {
    const last = latestMap.get(m.name);
    return m.state === "killed" || (last && String(last.text || "").includes("[done]"));
  }).length;
  const inReviewCount = running.filter((m) => {
    const last = latestMap.get(m.name);
    return last && /review|verify|audit/i.test(String(last.text || ""));
  }).length;
  const pct = totalTasks > 0 ? Math.min(100, Math.round((doneCount / totalTasks) * 100)) : 0;

  const runningRows = visibleRunning.length
    ? visibleRunning
        .map((m) => {
          const taskTitle = tasksMap[m.name] || `${m.name} (${m.role})`;
          const last = latestMap.get(m.name);
          const snippet = last ? String(last.text || "").replace(/\s+/g, " ").slice(0, 110) : "Working...";
          const isReview = last && /review|verify|audit/i.test(String(last.text || ""));
          const badge = isReview ? "In review" : "Running";
          return (
            `<button type="button" data-swarm-member-cid="${escapeHtml(m.conversationId)}" data-swarm-member-name="${escapeHtml(m.name)}" class="w-full text-left flex flex-col gap-1 rounded-lg border border-border bg-card/60 hover:bg-secondary/60 px-2.5 py-2 cursor-pointer transition-colors">` +
            '<div class="flex items-center gap-1.5 min-w-0">' +
            '<span class="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span>' +
            renderMiniSpinner() +
            `<span class="text-xs font-medium text-foreground truncate flex-1">${escapeHtml(taskTitle)}</span>` +
            `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground shrink-0">${badge}</span>` +
            "</div>" +
            '<div class="flex items-center gap-1.5 min-w-0">' +
            `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">@${escapeHtml(m.name)}</span>` +
            `<span class="text-[11px] text-muted-foreground truncate flex-1">${escapeHtml(snippet)}</span>` +
            "</div></button>"
          );
        })
        .join("")
    : '<div class="px-2 py-2 text-xs text-muted-foreground">Nothing is running right now</div>';

  const moreBtn = running.length > 5
    ? `<button type="button" data-swarm-running-more="true" class="text-xs text-muted-foreground hover:text-foreground cursor-pointer px-2 py-1 text-left">${showAllRunning ? "Show less" : `+${moreCount} more`}</button>`
    : "";

  const panelId = "swarm-tabpanel-overview";
  const labelId = "swarm-tab-overview";
  return (
    `<div id="${panelId}" class="flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0" role="tabpanel" aria-labelledby="${labelId}" data-swarm-tab-panel="overview">` +
    '<div class="rounded-lg border border-border bg-card/60 p-2.5 flex flex-col gap-1" data-swarm-goal="true">' +
    '<span class="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">GOAL</span>' +
    `<div class="text-sm font-medium text-foreground">${escapeHtml(goalTitle)}</div>` +
    (goalLine ? `<div class="text-xs text-muted-foreground">${escapeHtml(goalLine)}</div>` : "") +
    "</div>" +
    '<div class="flex flex-col gap-1.5">' +
    `<div class="flex items-center justify-between px-0.5"><span class="text-xs font-medium text-secondary-foreground">Running ${runningCount}</span><span class="text-[11px] text-muted-foreground">${waiting.length} waiting</span></div>` +
    `<div class="flex flex-col gap-1.5">${runningRows}</div>` +
    moreBtn +
    "</div>" +
    '<button type="button" data-swarm-summary-open="members" class="w-full text-left rounded-lg border border-border bg-card/40 hover:bg-secondary/60 px-2.5 py-2 flex items-center justify-between gap-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer transition-colors">' +
    `<span class="truncate">${doneCount} of ${totalTasks} tasks done - ${inReviewCount} in review - ${runningCount + waiting.length} threads open</span>` +
    SVG_CHEVRON +
    "</button>" +
    '<div class="flex flex-col gap-1.5 pt-1" data-swarm-progress="true">' +
    '<div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">' +
    `<span>PROGRESS (${pct}%)</span>` +
    '<button type="button" data-swarm-compare="true" class="text-[11px] normal-case tracking-normal text-secondary-foreground hover:text-foreground cursor-pointer bg-transparent border-0 p-0">Compare with now</button>' +
    "</div>" +
    `<div class="h-1.5 w-full rounded-full bg-border overflow-hidden"><div class="h-full bg-primary rounded-full transition-all" style="width:${pct}%;"></div></div>` +
    "</div></div>"
  );
}

function renderBoardRowsHtml({ board, filter }) {
  const valid = (Array.isArray(board) ? board : []).filter((m) => m && typeof m === "object");
  const q = String(filter || "").trim().toLowerCase();
  const filtered = q
    ? valid.filter((m) =>
        String(m.agent || "").toLowerCase().includes(q) ||
        String(m.text || "").toLowerCase().includes(q) ||
        String(m.seq || "").includes(q)
      )
    : valid;

  return filtered.length
    ? [...filtered]
        .reverse()
        .map((m) => (
          `<div class="rounded-lg border border-border/60 bg-card/40 p-2 flex flex-col gap-1" data-swarm-board-seq="` + escapeHtml(m.seq) + '">' +
          '<div class="flex items-center gap-1.5 text-[11px]">' +
          `<span class="font-mono text-muted-foreground">#${escapeHtml(m.seq)}</span>` +
          `<span class="font-mono font-medium text-foreground">@${escapeHtml(m.agent)}</span>` +
          `<span class="ml-auto text-muted-foreground font-mono text-[10px]">${escapeHtml(m.time || "")}</span>` +
          "</div>" +
          `<div class="text-xs text-secondary-foreground whitespace-pre-wrap break-words">${escapeHtml(String(m.text || "").slice(0, 600))}</div>` +
          "</div>"
        ))
        .join("")
    : '<div class="px-2 py-4 text-xs text-muted-foreground text-center">No matching board messages</div>';
}

function renderBoardTab({ board, filter }) {
  const panelId = "swarm-tabpanel-board";
  const labelId = "swarm-tab-board";
  return (
    `<div id="${panelId}" class="flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0" role="tabpanel" aria-labelledby="${labelId}" data-swarm-tab-panel="board">` +
    `<input type="search" aria-label="Filter board messages" data-swarm-board-filter="true" value="${escapeHtml(filter)}" placeholder="Filter board messages..." class="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-white/20" />` +
    `<div class="flex flex-col gap-1.5" data-swarm-board-list="true">${renderBoardRowsHtml({ board, filter })}</div>` +
    "</div>"
  );
}

function renderMembersTab({ members, board }) {
  const latestMap = latestBoardByAgent(board);
  const groups = ["working", "waiting", "stopped", "killed"];
  const labels = { working: "Working", waiting: "Waiting", stopped: "Stopped", killed: "Killed" };
  const dots = { working: "bg-green-500", waiting: "bg-primary", stopped: "bg-muted-foreground", killed: "bg-red-500" };

  const sections = groups
    .map((g) => {
      const list = members.filter((m) => m.state === g);
      if (!list.length) return "";
      const items = list
        .map((m) => {
          const seq = m.lastPostSeq ?? latestMap.get(m.name)?.seq ?? "";
          return (
            `<button type="button" data-swarm-member-cid="${escapeHtml(m.conversationId)}" data-swarm-member-name="${escapeHtml(m.name)}" class="w-full text-left flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/70 cursor-pointer bg-transparent border-0 transition-colors">` +
            `<span class="w-2 h-2 rounded-full shrink-0 ${dots[g]}"></span>` +
            `<span class="text-xs font-mono text-foreground truncate flex-1">@${escapeHtml(m.name)}</span>` +
            (m.model ? `<span class="text-[10px] text-muted-foreground truncate max-w-[110px]">${escapeHtml(m.model)}</span>` : "") +
            (seq !== "" ? `<span class="text-[10px] font-mono text-muted-foreground shrink-0">#${escapeHtml(seq)}</span>` : "") +
            "</button>"
          );
        })
        .join("");
      return (
        '<div class="flex flex-col gap-1">' +
        `<div class="px-1 text-[11px] font-medium text-muted-foreground">${labels[g]} (${list.length})</div>` +
        `<div class="flex flex-col gap-0.5">${items}</div>` +
        "</div>"
      );
    })
    .filter(Boolean)
    .join("");

  const panelId = "swarm-tabpanel-members";
  const labelId = "swarm-tab-members";
  return (
    `<div id="${panelId}" class="flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0" role="tabpanel" aria-labelledby="${labelId}" data-swarm-tab-panel="members">` +
    (sections || '<div class="px-2 py-4 text-xs text-muted-foreground text-center">No swarm members</div>') +
    "</div>"
  );
}

function renderGraphTab({ members }) {
  const allActive = members.filter(
    (m) =>
      (m.state === "working" || m.state === "waiting") &&
      String(m.name || "").trim().toLowerCase() !== "coordinator"
  );
  const active = allActive.slice(0, 14);
  const overflow = Math.max(0, allActive.length - active.length);
  const cx = 180;
  const cy = 130;
  const rx = 128;
  const ry = 92;
  const edges = [];
  const nodes = [];

  active.forEach((m, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(1, active.length) - Math.PI / 2;
    const x = Math.round(cx + rx * Math.cos(angle));
    const y = Math.round(cy + ry * Math.sin(angle));
    const fill = m.state === "working" ? "var(--success, #4cbd9f)" : "var(--primary, #3884f4)";
    const tooltip = `${m.name} (${m.state}${m.model ? ", " + m.model : ""})`;
    const clickable = Boolean(m.conversationId);
    edges.push(`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.2" />`);
    nodes.push(
      `<g data-swarm-graph-node="${escapeHtml(m.name)}" data-swarm-member-cid="${escapeHtml(m.conversationId)}" data-swarm-member-name="${escapeHtml(m.name)}"${clickable ? ' role="button" tabindex="0" class="cursor-pointer"' : ""}>` +
      `<title>${escapeHtml(tooltip)}</title>` +
      `<circle cx="${x}" cy="${y}" r="6" fill="${fill}" />` +
      `<text x="${x}" y="${y + 15}" text-anchor="middle" fill="currentColor" font-size="9" opacity="0.85">${escapeHtml(m.name.slice(0, 12))}</text>` +
      "</g>"
    );
  });

  const overflowNote = overflow > 0 ? ` (+${overflow} more not shown)` : "";
  const panelId = "swarm-tabpanel-graph";
  const labelId = "swarm-tab-graph";
  return (
    `<div id="${panelId}" class="flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0 items-center" role="tabpanel" aria-labelledby="${labelId}" data-swarm-tab-panel="graph">` +
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260" class="w-full max-w-[360px] h-auto text-foreground">' +
    edges.join("") +
    `<circle cx="${cx}" cy="${cy}" r="11" fill="var(--error, #e23a3a)" />` +
    `<text x="${cx}" y="${cy + 22}" text-anchor="middle" fill="currentColor" font-size="10" font-weight="600">coordinator</text>` +
    nodes.join("") +
    "</svg>" +
    `<div class="text-[11px] text-muted-foreground">${allActive.length} active/waiting workers connected to coordinator${overflowNote}</div>` +
    "</div>"
  );
}

export function renderSwarmPanelHtml({
  loading = false,
  data = null,
  activeTab = "overview",
  boardFilter = "",
  showAllRunning = false
} = {}) {
  if (loading) {
    return (
      '<div class="flex flex-col h-full w-full items-center justify-center p-4 text-xs text-muted-foreground" data-swarm-panel="true">' +
      "<span>Loading swarm...</span></div>"
    );
  }
  if (!data || data.active === false) {
    return (
      '<div class="flex flex-col h-full w-full items-center justify-center p-4 gap-1 text-center" data-swarm-panel="true">' +
      '<div class="text-sm font-medium text-foreground">No active swarm</div>' +
      '<div class="text-xs text-muted-foreground">Start a swarm in this conversation to view live workers and board activity.</div>' +
      "</div>"
    );
  }

  const members = extractMembersArray(data);
  const membersCount = resolveMembersCount(data, members);
  const board = Array.isArray(data.board) ? data.board : [];
  const boardTotal = Number(data.board_total ?? board.length);
  const title = data?.members?.title || data?.plan?.goal?.title || "Swarm";

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "board", label: `Board ${boardTotal}` },
    { id: "members", label: `Members ${membersCount}` },
    { id: "graph", label: "Graph" }
  ];

  const tabBtns = tabs
    .map((t) => {
      const on = activeTab === t.id;
      const tabId = `swarm-tab-${t.id}`;
      const panelId = `swarm-tabpanel-${t.id}`;
      return `<button id="${tabId}" type="button" role="tab" data-swarm-tab="${t.id}" aria-selected="${on ? "true" : "false"}" aria-controls="${panelId}" tabindex="${on ? "0" : "-1"}" class="px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer bg-transparent ${on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}">${escapeHtml(t.label)}</button>`;
    })
    .join("");

  let body = "";
  if (activeTab === "board") body = renderBoardTab({ board, filter: boardFilter });
  else if (activeTab === "members") body = renderMembersTab({ members, board });
  else if (activeTab === "graph") body = renderGraphTab({ members });
  else body = renderOverviewTab({ data, members, board, showAllRunning });

  return (
    '<div class="flex flex-col h-full w-full min-h-0 bg-background text-foreground overflow-hidden" data-swarm-panel="true">' +
    '<div class="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0" data-swarm-header="true">' +
    SVG_SWARM +
    `<span class="text-sm font-medium text-foreground truncate flex-1" data-swarm-title="true" title="${escapeHtml(title)}">${escapeHtml(title)}</span>` +
    "</div>" +
    `<div class="flex items-center gap-1 px-2 border-b border-border shrink-0 overflow-x-auto" role="tablist" data-swarm-tablist="true">${tabBtns}</div>` +
    `<div class="flex flex-col flex-1 min-h-0 overflow-hidden" data-swarm-body="true">${body}</div>` +
    "</div>"
  );
}

function ensureSwarmMotionStyle() {
  if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") return;
  if (document.getElementById("csg-swarm-motion-style")) return;
  const st = document.createElement("style");
  st.id = "csg-swarm-motion-style";
  st.textContent =
    "@media (prefers-reduced-motion: reduce) { " +
    "[data-swarm-panel] [data-agent-state-dot], [data-testid=\"status-loading-spinner\"] [data-agent-state-dot] { animation: none !important; } " +
    "[data-swarm-panel] [data-swarm-tab], [data-swarm-panel] button, [data-swarm-panel] .transition-all { transition: none !important; } " +
    "}";
  document.head.appendChild(st);
}

const hostHandles = new WeakMap();

export function renderSwarmPanel(hostEl, conversationId = "", options = {}) {
  if (!hostEl) return null;
  ensureSwarmMotionStyle();
  const prev = hostHandles.get(hostEl);
  if (prev && typeof prev.destroy === "function") prev.destroy();

  const remoteBase = resolveApiBase(options.remoteBase);
  const boardLimit = Number(options.boardLimit || 50);
  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? fetch : null);
  const state = {
    loading: !options.initialData,
    data: options.initialData || null,
    activeTab: options.activeTab || "overview",
    boardFilter: "",
    showAllRunning: false,
    renderedMode: "",
    renderedTab: ""
  };

  let timer = null;
  let destroyed = false;
  let fetchEpoch = 0;
  let activeAbort = null;
  let customMountPending = false;
  let customSurfaceMounted = false;
  let customFallbackToJs = false;

  const isDetached = () => hostEl.isConnected === false;

  const setAbAttrs = (modeName, fallbackName = "") => {
    if (typeof hostEl.setAttribute !== "function") return;
    hostEl.setAttribute("data-ab-component", SWARM_PANEL_AB_KEY);
    hostEl.setAttribute("data-ab-mode", modeName);
    if (fallbackName) {
      hostEl.setAttribute("data-ab-fallback", fallbackName);
    } else if (typeof hostEl.removeAttribute === "function") {
      hostEl.removeAttribute("data-ab-fallback");
    }
  };

  const destroy = () => {
    destroyed = true;
    fetchEpoch++;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const bindBodyActions = (scopeEl) => {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== "function") return;
    const moreBtn = scopeEl.querySelector('[data-swarm-running-more="true"]');
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        state.showAllRunning = !state.showAllRunning;
        paint();
      });
    }
    const summaryBtn = scopeEl.querySelector('[data-swarm-summary-open]');
    if (summaryBtn) {
      summaryBtn.addEventListener("click", () => {
        state.activeTab = summaryBtn.getAttribute("data-swarm-summary-open") || "members";
        paint();
      });
    }
    const compareBtn = scopeEl.querySelector('[data-swarm-compare="true"]');
    if (compareBtn) {
      compareBtn.addEventListener("click", () => {
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-review-diff", {
            detail: { conversation_id: conversationId, remoteBase }
          }));
        }
      });
    }
    for (const row of scopeEl.querySelectorAll("[data-swarm-member-cid]")) {
      const openMember = () => {
        const cid = row.getAttribute("data-swarm-member-cid") || "";
        const name = row.getAttribute("data-swarm-member-name") || "";
        if (!cid) return;
        dispatchSwarmJs2Wasm(J2W_SWARM_NODE.memberSelect, J2W_EV_CLICK, {
          action: "member_click",
          member: name,
          conversation_id: cid,
          tab: state.activeTab
        });
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-conversation", {
            detail: { id: cid, conversation_id: cid, conversationId: cid, title: `Swarm Worker (${name})` }
          }));
        }
      };
      row.addEventListener("click", openMember);
      if (row.getAttribute("role") === "button") {
        row.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openMember();
          }
        });
      }
    }
  };

  const bindShellControls = () => {
    if (typeof hostEl.querySelectorAll !== "function") return;
    const tabBtns = Array.from(hostEl.querySelectorAll("[data-swarm-tab]"));
    for (const btn of tabBtns) {
      btn.addEventListener("click", () => {
        state.activeTab = btn.getAttribute("data-swarm-tab") || "overview";
        paint();
      });
      btn.addEventListener("keydown", (ev) => {
        const curId = btn.getAttribute("data-swarm-tab") || "overview";
        const idx = SWARM_TAB_ORDER.indexOf(curId);
        if (idx < 0) return;
        let nextIdx = -1;
        if (ev.key === "ArrowRight") nextIdx = (idx + 1) % SWARM_TAB_ORDER.length;
        else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + SWARM_TAB_ORDER.length) % SWARM_TAB_ORDER.length;
        else if (ev.key === "Home") nextIdx = 0;
        else if (ev.key === "End") nextIdx = SWARM_TAB_ORDER.length - 1;
        else return;
        ev.preventDefault();
        const nextId = SWARM_TAB_ORDER[nextIdx];
        state.activeTab = nextId;
        paint();
        const target = hostEl.querySelector?.(`[data-swarm-tab="${nextId}"]`);
        if (target && typeof target.focus === "function") target.focus();
      });
    }
  };

  const bindBoardFilter = (filterInput) => {
    if (!filterInput || filterInput.__csgBound) return;
    filterInput.__csgBound = true;
    filterInput.addEventListener("input", () => {
      state.boardFilter = filterInput.value || "";
      dispatchSwarmJs2Wasm(J2W_SWARM_NODE.filter, J2W_EV_INPUT, {
        action: "board_filter",
        filter: state.boardFilter.slice(0, 128),
        tab: state.activeTab
      });
      const boardList = hostEl.querySelector?.('[data-swarm-board-list="true"]');
      if (boardList && state.data) {
        const board = Array.isArray(state.data.board) ? state.data.board : [];
        boardList.innerHTML = renderBoardRowsHtml({ board, filter: state.boardFilter });
      }
    });
  };

  const hydrateCustomSkeletonAttrs = () => {
    if (typeof hostEl.querySelector !== "function") return;
    const byCsgId = (id) => hostEl.querySelector(`[data-csg-id="${id}"]`);
    const rootEl = byCsgId(1);
    if (rootEl && typeof rootEl.setAttribute === "function") {
      rootEl.setAttribute("data-swarm-panel", "true");
    }
    const hdrEl = byCsgId(2);
    if (hdrEl && typeof hdrEl.setAttribute === "function") {
      hdrEl.setAttribute("data-swarm-header", "true");
    }
    const iconWrapEl = byCsgId(3);
    if (iconWrapEl && iconWrapEl.style && typeof iconWrapEl.style.setProperty === "function") {
      iconWrapEl.style.setProperty("width", "16px");
      iconWrapEl.style.setProperty("height", "16px");
    }
    const iconImgEl = byCsgId(4);
    if (iconImgEl && typeof iconImgEl.setAttribute === "function") {
      iconImgEl.setAttribute("src", SWARM_BOARD_ICON_URI);
      iconImgEl.setAttribute("alt", "");
    }
    const titleEl = byCsgId(5);
    if (titleEl && typeof titleEl.setAttribute === "function") {
      titleEl.setAttribute("data-swarm-title", "true");
    }
    const tablistEl = byCsgId(6);
    if (tablistEl && typeof tablistEl.setAttribute === "function") {
      tablistEl.setAttribute("role", "tablist");
      tablistEl.setAttribute("data-swarm-tablist", "true");
    }
    const tabMap = [
      [7, "overview"],
      [8, "board"],
      [9, "members"],
      [10, "graph"]
    ];
    for (const [cid, name] of tabMap) {
      const btn = byCsgId(cid);
      if (btn && typeof btn.setAttribute === "function") {
        btn.setAttribute("type", "button");
        btn.setAttribute("role", "tab");
        btn.setAttribute("data-swarm-tab", name);
        btn.setAttribute("aria-controls", `swarm-tabpanel-${name}`);
        btn.setAttribute("aria-selected", state.activeTab === name ? "true" : "false");
        btn.setAttribute("tabindex", state.activeTab === name ? "0" : "-1");
      }
    }
    const bodyEl = byCsgId(11);
    if (bodyEl && typeof bodyEl.setAttribute === "function") {
      bodyEl.setAttribute("data-swarm-body", "true");
    }
  };

  const tryMountCustomSurface = () => {
    if (!shouldUseCustomSwarmPanel() || customFallbackToJs) return false;
    setAbAttrs("custom");
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    const surfaceId = resolveSwarmSurfaceId(options);
    if (!applier || typeof applier.mountSurface !== "function" || surfaceId <= 0) {
      customFallbackToJs = true;
      setAbAttrs("custom", "js");
      return false;
    }
    if (customSurfaceMounted) return false;
    if (customMountPending) return true;
    customMountPending = true;
    Promise.resolve(
      applier.mountSurface(surfaceId, hostEl, {
        bindEvents: options.bindEvents !== false,
        instance: options.instance,
        wasmUrl: options.wasmUrl
      })
    )
      .then((res) => {
        customMountPending = false;
        if (destroyed || isDetached()) {
          if (isDetached()) destroy();
          return;
        }
        if (!res || !res.patchLen) {
          customFallbackToJs = true;
          setAbAttrs("custom", "js");
          paintJs();
          return;
        }
        customSurfaceMounted = true;
        setAbAttrs("custom");
        hydrateCustomSkeletonAttrs();
        state.renderedMode = "active";
        state.renderedTab = "";
        bindShellControls();
        bindBodyActions(hostEl);
        if (state.data && state.data.active !== false) {
          paintJs();
        }
      })
      .catch(() => {
        customMountPending = false;
        if (destroyed || isDetached()) {
          if (isDetached()) destroy();
          return;
        }
        customFallbackToJs = true;
        setAbAttrs("custom", "js");
        paintJs();
      });
    return true;
  };

  const paintJs = () => {
    if (destroyed) return;
    if (isDetached()) {
      destroy();
      return;
    }

    const mode = state.loading ? "loading" : (!state.data || state.data.active === false ? "empty" : "active");
    if (mode !== "active") {
      hostEl.innerHTML = renderSwarmPanelHtml(state);
      state.renderedMode = mode;
      state.renderedTab = "";
      return;
    }

    const members = extractMembersArray(state.data);
    const membersCount = resolveMembersCount(state.data, members);
    const board = Array.isArray(state.data.board) ? state.data.board : [];
    const boardTotal = Number(state.data.board_total ?? board.length);
    const title = state.data?.members?.title || state.data?.plan?.goal?.title || "Swarm";

    /* First active mount: build stable shell once */
    const bodyHost = typeof hostEl.querySelector === "function"
      ? hostEl.querySelector('[data-swarm-body="true"]')
      : null;
    if (state.renderedMode !== "active" || !bodyHost) {
      hostEl.innerHTML = renderSwarmPanelHtml(state);
      state.renderedMode = "active";
      state.renderedTab = state.activeTab;
      bindShellControls();
      bindBodyActions(hostEl);
      if (state.activeTab === "board") {
        bindBoardFilter(hostEl.querySelector?.('[data-swarm-board-filter="true"]'));
      }
      return;
    }

    /* Non-destructive in-place header & tablist update */
    const titleEl = hostEl.querySelector('[data-swarm-title="true"]');
    if (titleEl) {
      titleEl.textContent = title;
      if (typeof titleEl.setAttribute === "function") titleEl.setAttribute("title", title);
    }
    const labels = {
      overview: "Overview",
      board: `Board ${boardTotal}`,
      members: `Members ${membersCount}`,
      graph: "Graph"
    };
    for (const btn of hostEl.querySelectorAll("[data-swarm-tab]")) {
      const id = btn.getAttribute("data-swarm-tab") || "";
      const on = state.activeTab === id;
      if (labels[id]) btn.textContent = labels[id];
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.setAttribute("tabindex", on ? "0" : "-1");
      btn.className = `px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer bg-transparent ${on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`;
    }

    /* Preserve scrollTop across updates */
    const prevPanel = bodyHost.querySelector?.("[data-swarm-tab-panel]");
    const prevScrollTop = prevPanel ? Number(prevPanel.scrollTop || 0) : 0;

    /* On Board tab: keep input DOM node, focus, and cursor selection completely untouched */
    if (state.activeTab === "board" && state.renderedTab === "board") {
      const boardList = bodyHost.querySelector?.('[data-swarm-board-list="true"]');
      const filterInput = bodyHost.querySelector?.('[data-swarm-board-filter="true"]');
      if (boardList && filterInput) {
        bindBoardFilter(filterInput);
        boardList.innerHTML = renderBoardRowsHtml({ board, filter: state.boardFilter });
        if (prevPanel) prevPanel.scrollTop = prevScrollTop;
        return;
      }
    }

    /* Render current tab into bodyHost only (header + tablist stay intact) */
    if (state.activeTab === "board") {
      bodyHost.innerHTML = renderBoardTab({ board, filter: state.boardFilter });
      bindBoardFilter(bodyHost.querySelector?.('[data-swarm-board-filter="true"]'));
    } else if (state.activeTab === "members") {
      bodyHost.innerHTML = renderMembersTab({ members, board });
      bindBodyActions(bodyHost);
    } else if (state.activeTab === "graph") {
      bodyHost.innerHTML = renderGraphTab({ members });
      bindBodyActions(bodyHost);
    } else {
      bodyHost.innerHTML = renderOverviewTab({ data: state.data, members, board, showAllRunning: state.showAllRunning });
      bindBodyActions(bodyHost);
    }
    state.renderedTab = state.activeTab;

    const nextPanel = bodyHost.querySelector?.("[data-swarm-tab-panel]");
    if (nextPanel && prevScrollTop > 0) nextPanel.scrollTop = prevScrollTop;
  };

  const paint = () => {
    if (destroyed) return;
    if (isDetached()) {
      destroy();
      return;
    }
    if (shouldUseCustomSwarmPanel() && !customSurfaceMounted && !customFallbackToJs) {
      if (tryMountCustomSurface()) return;
    } else if (shouldUseCustomSwarmPanel()) {
      setAbAttrs("custom", customFallbackToJs ? "js" : "");
    } else if (resolveSwarmPanelMode() === "js") {
      setAbAttrs("js");
    }
    paintJs();
  };

  const applyValidPayload = (data) => {
    state.loading = false;
    state.data = data;
    paint();
    return true;
  };

  const fetchSwarm = () => {
    if (destroyed || options.fetchLive === false || !fetchImpl) return Promise.resolve(false);
    if (isDetached()) {
      destroy();
      return Promise.resolve(false);
    }
    if (typeof document !== "undefined" && document.hidden) return Promise.resolve(false);

    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = controller;
    const myEpoch = ++fetchEpoch;

    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    qs.set("board_limit", String(boardLimit));
    const fetchOpts = controller
      ? { credentials: "include", signal: controller.signal }
      : { credentials: "include" };

    const isStaleReq = () =>
      destroyed || myEpoch !== fetchEpoch || isDetached() || Boolean(controller?.signal?.aborted);

    return fetchImpl(`${remoteBase}/api/swarm?${qs.toString()}`, fetchOpts)
      .then((r) => {
        if (!r || !r.ok) return null;
        return typeof r.json === "function" ? r.json().catch(() => null) : null;
      })
      .then((data) => {
        if (isStaleReq()) {
          if (isDetached()) destroy();
          return false;
        }
        if (!isValidSwarmPayload(data)) {
          if (activeAbort === controller) activeAbort = null;
          /* Preserve existing valid state on transient non-200 or malformed response */
          if (!state.data) {
            state.loading = false;
            state.data = { ok: false, active: false };
            paint();
          }
          return false;
        }
        const rawMembersEmpty =
          (!Array.isArray(data.members) &&
            (!data.members || typeof data.members !== "object" ||
              (Object.keys(data.members).length === 0 && !data.members.members)));
        if (data.active !== false && rawMembersEmpty && conversationId) {
          return fetchImpl(`${remoteBase}/api/conversations/${encodeURIComponent(conversationId)}/overview`, fetchOpts)
            .then((or) => {
              if (isStaleReq()) return null;
              return or && or.ok && typeof or.json === "function" ? or.json().catch(() => null) : null;
            })
            .then((ov) => {
              if (isStaleReq()) {
                if (isDetached()) destroy();
                return false;
              }
              if (activeAbort === controller) activeAbort = null;
              if (ov && typeof ov === "object") {
                const enriched = {
                  ...data,
                  subagents: ov.subagents || data.subagents,
                  members_count: typeof ov.subagents_total === "number" ? ov.subagents_total : data.members_count,
                  running_count: typeof ov.running_subagents_count === "number" ? ov.running_subagents_count : data.running_count
                };
                return applyValidPayload(enriched);
              }
              return applyValidPayload(data);
            })
            .catch(() => {
              if (isStaleReq()) {
                if (isDetached()) destroy();
                return false;
              }
              if (activeAbort === controller) activeAbort = null;
              return applyValidPayload(data);
            });
        }
        if (activeAbort === controller) activeAbort = null;
        return applyValidPayload(data);
      })
      .catch(() => {
        if (isStaleReq()) {
          if (isDetached()) destroy();
          return false;
        }
        if (activeAbort === controller) activeAbort = null;
        if (!state.data) {
          state.loading = false;
          state.data = { ok: false, active: false };
          paint();
        }
        return false;
      });
  };

  paint();
  fetchSwarm();
  if (options.fetchLive !== false) {
    timer = setInterval(fetchSwarm, options.pollMs || 5000);
  }

  const refreshSwarm = () => {
    dispatchSwarmJs2Wasm(J2W_SWARM_NODE.refresh, J2W_EV_CLICK, {
      action: "refresh",
      conversation_id: conversationId,
      tab: state.activeTab
    });
    return fetchSwarm();
  };

  const handle = {
    refresh: refreshSwarm,
    setTab: (tab) => { state.activeTab = tab; paint(); },
    getState: () => ({
      activeTab: state.activeTab,
      boardFilter: state.boardFilter,
      loading: state.loading,
      hasData: Boolean(state.data && state.data.active !== false),
      renderMode: resolveSwarmPanelMode(),
      customSurfaceMounted,
      destroyed
    }),
    destroy
  };
  hostHandles.set(hostEl, handle);
  return handle;
}

if (typeof window !== "undefined") {
  window.csgRenderSwarmPanel = renderSwarmPanel;
  window.CSGSwarmPanel = Object.freeze({
    abComponentKey: SWARM_PANEL_AB_KEY,
    surfaceId: SWARM_PANEL_SURFACE_ID,
    shouldUseCustomSwarmPanel,
    resolveSwarmPanelMode,
    renderSwarmPanelHtml,
    renderSwarmPanel
  });
}
