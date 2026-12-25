#if canImport(SwiftUI) && canImport(WebKit)
import CCsgMobile
import SwiftUI
import WebKit

public final class MobileCoreController: NSObject, ObservableObject, WKScriptMessageHandler {
    private var app = csg_mobile_app_t()
    private weak var webView: WKWebView?

    public override init() {
        super.init()
        _ = csg_mobile_init(&app, 393.0, 852.0)
    }

    deinit {
        csg_mobile_destroy(&app)
    }

    public func attach(_ webView: WKWebView) {
        self.webView = webView
        pushSnapshot()
    }

    public func setLifecycle(_ state: csg_lifecycle_state_t) {
        var ev = csg_input_event_t()
        ev.kind = CSG_INPUT_LIFECYCLE
        ev.lifecycle = state
        _ = csg_mobile_on_input(&app, &ev)
    }

    public func setSafeArea(top: Float, right: Float, bottom: Float, left: Float) {
        var ev = csg_input_event_t()
        ev.kind = CSG_INPUT_SAFE_AREA
        ev.safe_area = csg_safe_area_t(top: top, right: right, bottom: bottom, left: left)
        _ = csg_mobile_on_input(&app, &ev)
    }

    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let dict = message.body as? [String: String],
              let action = dict["action"] else {
            return
        }
        let arg = dict["arg"] ?? ""
        action.withCString { cAction in
            arg.withCString { cArg in
                _ = csg_mobile_dispatch_ui_action(&app, cAction, cArg)
            }
        }
        pushSnapshot()
    }

    private func pushSnapshot() {
        var buf = [CChar](repeating: 0, count: 1024)
        let n = csg_mobile_snapshot_json(&app, &buf, buf.count)
        guard n > 0 else { return }
        let json = String(cString: buf)
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript("window.__csgApplySnapshot && window.__csgApplySnapshot(\(json));")
        }
    }
}

public struct MobileWebView: UIViewRepresentable {
    @ObservedObject var controller: MobileCoreController
    let htmlURL: URL

    public init(controller: MobileCoreController, htmlURL: URL) {
        self.controller = controller
        self.htmlURL = htmlURL
    }

    public func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(controller, name: "csgMobile")
        let view = WKWebView(frame: .zero, configuration: cfg)
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.067, green: 0.067, blue: 0.078, alpha: 1.0)
        controller.attach(view)
        view.loadFileURL(htmlURL, allowingReadAccessTo: htmlURL.deletingLastPathComponent())
        return view
    }

    public func updateUIView(_ uiView: WKWebView, context: Context) {
        let insets = uiView.safeAreaInsets
        controller.setSafeArea(
            top: Float(insets.top),
            right: Float(insets.right),
            bottom: Float(insets.bottom),
            left: Float(insets.left)
        )
    }
}
#endif
