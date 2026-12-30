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
        _ = csg_mobile_set_safe_area(&app, top, right, bottom, left)
        pushSnapshot()
    }

    public func handleBack() -> Bool {
        let handled = csg_mobile_handle_back(&app)
        if handled {
            pushSnapshot()
        }
        return handled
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

    private static func jsStringLiteral(_ raw: String) -> String {
        var out = "\""
        out.reserveCapacity(raw.count + 16)
        for scalar in raw.unicodeScalars {
            switch scalar.value {
            case 0x22: out += "\\\""
            case 0x5C: out += "\\\\"
            case 0x0A: out += "\\n"
            case 0x0D: out += "\\r"
            case 0x09: out += "\\t"
            case 0x2028: out += "\\u2028"
            case 0x2029: out += "\\u2029"
            case 0x3C: out += "\\u003c"
            case 0x3E: out += "\\u003e"
            default: out.unicodeScalars.append(scalar)
            }
        }
        out += "\""
        return out
    }

    private func pushSnapshot() {
        var buf = [CChar](repeating: 0, count: 8192)
        let n = csg_mobile_snapshot_json(&app, &buf, buf.count)
        guard n > 0 else { return }
        let json = String(cString: buf)
        let escaped = Self.jsStringLiteral(json)
        let script = "window.__csgApplySnapshot && window.__csgApplySnapshot(JSON.parse(\(escaped)));"
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(script)
        }
    }
}

public struct MobileWebView: UIViewRepresentable {
    public static let appName = "Darkmatter"
    public static let defaultURL = URL(string: "https://kali.best/")!
    public static let apiBaseURL = "https://api.kali.best"

    @ObservedObject var controller: MobileCoreController
    let htmlURL: URL

    public init(controller: MobileCoreController, htmlURL: URL = MobileWebView.defaultURL) {
        self.controller = controller
        self.htmlURL = htmlURL
    }

    public func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.applicationNameForUserAgent = Self.appName
        cfg.userContentController.add(controller, name: "csgMobile")
        let apiScript = WKUserScript(
            source: "window.__CSG_API_BASE__ = '\(Self.apiBaseURL)';",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        cfg.userContentController.addUserScript(apiScript)
        let view = WKWebView(frame: .zero, configuration: cfg)
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 0.067, green: 0.067, blue: 0.078, alpha: 1.0)
        controller.attach(view)
        if htmlURL.isFileURL {
            view.loadFileURL(htmlURL, allowingReadAccessTo: htmlURL.deletingLastPathComponent())
        } else {
            view.load(URLRequest(url: htmlURL))
        }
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
