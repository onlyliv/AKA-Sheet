import UIKit
import WebKit

/// Retain one instance in the native reader controller for its WKWebView.
@available(iOS 12.1, *)
@MainActor final class PencilTapBridge: NSObject, UIPencilInteractionDelegate {
    private weak var reader: WKWebView?

    init(reader: WKWebView) {
        self.reader = reader
        super.init()
        let pencil = UIPencilInteraction()
        pencil.delegate = self
        reader.addInteraction(pencil)
    }

    func pencilInteractionDidTap(_ interaction: UIPencilInteraction) {
        guard let reader, reader.url?.scheme == "https",
              reader.url?.host == "aka-sheet.g-flow.chatgpt.site",
              UIPencilInteraction.preferredTapAction != .ignore else { return }
        reader.evaluateJavaScript("window.dispatchEvent(new Event('aka:pen-body-double-tap'))")
    }
}
