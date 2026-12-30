// LAMP's own AI on a Mac: the language model that comes with macOS 26 and later (Apple Intelligence), on this computer only. Nothing to download, no key.
// Started when it is first needed and stopped by localllm.js. "status" says only whether the model can be used: {"available":true} or {"available":false,"why":"off|old|getting"}
// Reads one JSON object a line: {"id":1,"system":"...","text":"...","shape":{...},"max":300}, writes one: {"id":1,"out":"..."} or {"id":1,"error":"unsafe|language|long|failed"}
// shape: the answer must have this form: {"props":[{"name":"x", ...}]}, {"items":{...},"max":6}, {"enum":["a","b"]} or {} for any words
import Foundation
import FoundationModels

func put(_ o: [String: Any]) { if let d = try? JSONSerialization.data(withJSONObject: o) { FileHandle.standardOutput.write(d + Data([10])) } }
func shape(_ s: [String: Any], _ name: String) -> DynamicGenerationSchema {
  if let e = s["enum"] as? [String] { return DynamicGenerationSchema(name: name, anyOf: e) }
  if let i = s["items"] as? [String: Any] { return DynamicGenerationSchema(arrayOf: shape(i, name + "_one"), maximumElements: s["max"] as? Int) }
  if let p = s["props"] as? [[String: Any]] { return DynamicGenerationSchema(name: name, properties: p.map { let n = $0["name"] as? String ?? "x"; return .init(name: n, schema: shape($0, n)) }) }
  return DynamicGenerationSchema(type: String.self)
}

@main struct AI {
  static func main() async {
    var why = ""
    if case .unavailable(let r) = SystemLanguageModel.default.availability { switch r { case .appleIntelligenceNotEnabled: why = "off"; case .modelNotReady: why = "getting"; default: why = "old" } }
    if CommandLine.arguments.contains("status") { put(why.isEmpty ? ["available": true] : ["available": false, "why": why]); return }
    // words that are already there (a song, a request) are only rewritten, so Apple's looser filter is right for them; it works for plain answers, not for ones with a shape
    let loose = SystemLanguageModel(guardrails: .permissiveContentTransformations)
    while let l = readLine() {   // LAMP goes: the input closes, and this ends
      guard let q = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? [String: Any], let text = q["text"] as? String else { continue }
      let s = LanguageModelSession(model: q["shape"] == nil ? loose : .default, instructions: q["system"] as? String ?? ""), o = GenerationOptions(sampling: .greedy, maximumResponseTokens: q["max"] as? Int ?? 1500), id = q["id"] ?? 0
      do {
        if let f = q["shape"] as? [String: Any] { put(["id": id, "out": try await s.respond(to: text, schema: GenerationSchema(root: shape(f, "Answer"), dependencies: []), options: o).content.jsonString]) }
        else { put(["id": id, "out": try await s.respond(to: text, options: o).content]) }
      } catch let e as LanguageModelSession.GenerationError {
        switch e { case .guardrailViolation, .refusal: put(["id": id, "error": "unsafe"]); case .unsupportedLanguageOrLocale: put(["id": id, "error": "language"]); case .exceededContextWindowSize: put(["id": id, "error": "long"]); default: put(["id": id, "error": "failed"]) }
      } catch { put(["id": id, "error": "failed"]) }
    }
  }
}
